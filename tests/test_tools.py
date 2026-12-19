import re
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlparse

import pytest

from conftest import make_settings
from tools import ics
from tools.base import BaseToolAdapter, ToolError
from tools.calendar_tool import GoogleCalendarTool
from tools.gmeet_tool import DEMO_NOTE, GoogleMeetTool
from tools.registry import ToolRegistry, build_registry

START = "2026-12-20T18:00:00+05:30"


def params(**kw):
    p = {"title": "Study: UPI scams", "start_iso": START, "duration_minutes": 15, "notes": "Redo the quick check."}
    p.update(kw)
    return p


# ---------------------------------------------------------------- calendar tool
def test_calendar_returns_link_ics_and_preview_with_zero_setup():
    r = GoogleCalendarTool().execute("create_study_event", params())
    assert r["ok"] and r["mode"] == "mock" and r["error"] is None
    d = r["data"]
    u = urlparse(d["google_calendar_url"]); q = parse_qs(u.query)
    assert (u.scheme, u.netloc, u.path) == ("https", "calendar.google.com", "/calendar/render")
    assert q["action"] == ["TEMPLATE"] and q["text"] == ["Study: UPI scams"] and q["dates"] == ["20261220T123000Z/20261220T124500Z"]
    assert d["event"]["duration_minutes"] == 15 and d["ics_filename"] == "study-upi-scams.ics"


def test_ics_is_well_formed_with_a_ten_minute_alarm_and_crlf():
    ics_text = GoogleCalendarTool().execute("create_study_event", params())["data"]["ics"]
    assert ics_text.startswith("BEGIN:VCALENDAR\r\n") and ics_text.endswith("END:VCALENDAR\r\n")
    assert "\n" not in ics_text.replace("\r\n", "")
    for needle in ("BEGIN:VALARM", "TRIGGER:-PT10M", "ACTION:DISPLAY", "DTSTART:20261220T123000Z", "DTEND:20261220T124500Z", "SUMMARY:Study: UPI scams"):
        assert needle in ics_text
    assert ics_text.count("BEGIN:VEVENT") == 1


def test_naive_start_is_floating_local_time():
    d = GoogleCalendarTool().execute("create_study_event", params(start_iso="2026-12-21T18:00"))["data"]
    assert "dates=20261221T180000%2F20261221T181500" in d["google_calendar_url"] and "DTSTART:20261221T180000\r\n" in d["ics"]


@pytest.mark.parametrize("bad", ["tomorrow", "2026-13-40T10:00:00", "2026-12-19", "1999-01-01T10:00:00Z", "2026-12-20T18:00:00; DROP", "2026-12-20T25:00:00Z"])
def test_bad_dates_are_rejected_without_echoing_them(bad):
    r = GoogleCalendarTool().execute("create_study_event", params(start_iso=bad))
    assert not r["ok"] and bad not in (r["error"] or "")


def test_hostile_title_and_notes_cannot_inject_ics_lines_or_url_params():
    evil = "Calc\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nATTENDEE:mailto:x@evil.test"
    notes = "line1\r\nBEGIN:VALARM\nACTION:EMAIL\u2028ATTENDEE:mailto:a@b.c;x,y\\z"
    d = GoogleCalendarTool().execute("create_study_event", params(title=evil, notes=notes))["data"]
    lines = d["ics"].split("\r\n")
    unfolded = d["ics"].replace("\r\n ", "").split("\r\n")
    assert unfolded.count("BEGIN:VEVENT") == 1 and unfolded.count("END:VEVENT") == 1 and unfolded.count("BEGIN:VALARM") == 1
    assert not any(l.startswith(("ATTENDEE", "ACTION:EMAIL")) for l in unfolded)          # injected text stays inside one SUMMARY/DESCRIPTION value
    assert all(l.split(":")[0].split(";")[0] in {"BEGIN", "END", "VERSION", "PRODID", "CALSCALE", "METHOD", "UID", "DTSTAMP", "DTSTART", "DTEND",
                                                 "SUMMARY", "DESCRIPTION", "ACTION", "TRIGGER", ""} for l in unfolded)
    assert "\\;" in d["ics"] and "\\," in d["ics"] and "\\\\" in d["ics"] and "\\n" in d["ics"]
    url = d["google_calendar_url"]
    assert "\n" not in url and "\r" not in url and " " not in url and url.count("&") == 3
    q = parse_qs(urlparse(url).query)
    assert set(q) == {"action", "text", "dates", "details"} and "\n" not in q["text"][0]


def test_url_param_smuggling_stays_inside_one_encoded_value():
    d = GoogleCalendarTool().execute("create_study_event", params(title="a&add=evil@x.test&dates=1/2#frag", notes="x&y=z"))["data"]
    q = parse_qs(urlparse(d["google_calendar_url"]).query)
    assert q["text"] == ["a&add=evil@x.test&dates=1/2#frag"] and "add" not in q and q["dates"][0].startswith("2026")


def test_long_lines_fold_at_75_octets_without_splitting_characters():
    d = GoogleCalendarTool().execute("create_study_event", params(title="é" * 100, notes="日本語" * 150))["data"]
    for line in d["ics"].split("\r\n"):
        assert len(line.encode()) <= 75
    unfolded = d["ics"].replace("\r\n ", "")
    assert "é" * 100 in unfolded.replace("\\", "") and "\ufffd" not in unfolded


def test_empty_title_after_cleaning_is_rejected():
    r = GoogleCalendarTool().execute("create_study_event", params(title="\u202e \x00\x07"))
    assert not r["ok"] and "title" in r["error"]


def test_list_upcoming_events_needs_signin_and_returns_nothing():
    r = GoogleCalendarTool().execute("list_upcoming_events", {})
    assert r["ok"] and r["data"]["events"] == [] and "sign-in" in r["data"]["note"] and r["mode"] == "mock"


# ---------------------------------------------------------------- meet tool
def test_meet_is_an_honest_stub():
    r = GoogleMeetTool().execute("create_meet_session", {"title": "Study group: UPI", "start_iso": START, "duration_minutes": 30})
    d = r["data"]
    assert r["ok"] and r["mode"] == "mock" and d["status"] == "Demo / Not Connected" and d["meet_url"] is None
    q = parse_qs(urlparse(d["calendar_url"]).query)
    assert DEMO_NOTE in q["text"][0] and DEMO_NOTE in q["details"][0]
    assert "meet.google.com" not in str(d) and "Link: (add your own)" in d["details_text"]


def test_meet_sanitises_the_title_too():
    d = GoogleMeetTool().execute("create_meet_session", {"title": "x\r\nBAD", "start_iso": START, "duration_minutes": 30})["data"]
    assert "\n" not in d["calendar_url"] and "x BAD" in d["details_text"]


# ---------------------------------------------------------------- live flags fail loudly
def test_enabling_a_tool_without_a_live_adapter_refuses_to_start():
    with pytest.raises(ToolError, match="no live adapter"):
        GoogleCalendarTool(enabled=True)
    with pytest.raises(ToolError, match="no live adapter"):
        build_registry(make_settings(mcp_gmeet_enabled=True))
    with pytest.raises(ToolError):
        build_registry(make_settings(mcp_calendar_enabled=True))
    assert len(build_registry(make_settings()).manifests()) == 2


def test_a_future_live_adapter_reports_live_mode_and_configured():
    class Live(BaseToolAdapter):
        name = "live"; actions = {"go": {"type": "object", "properties": {}}}
        def has_live_adapter(self): return True
        def run(self, action, params): return {"x": 1}
    t = Live(enabled=True)
    assert t.is_configured() and t.execute("go", {})["mode"] == "live" and t.manifest()["configured"] is True


# ---------------------------------------------------------------- registry
def registry():
    r = ToolRegistry(); r.register(GoogleCalendarTool()); r.register(GoogleMeetTool()); return r


def test_manifests_are_mcp_style_and_carry_status():
    by = {m["name"]: m for m in registry().manifests()}
    cal, meet = by["google_calendar"], by["google_meet"]
    assert cal["inputSchema"]["properties"]["action"]["enum"] == ["create_study_event", "list_upcoming_events"]
    assert cal["actions"]["create_study_event"]["required"] == ["title", "start_iso", "duration_minutes"]
    assert (cal["mode"], cal["configured"], cal["status"]) == ("mock", False, "Ready (Link/ICS)")
    assert (meet["mode"], meet["configured"], meet["status"]) == ("mock", False, "Coming Soon (OAuth/MCP)") and meet["demo_label"] == "Demo / Not Connected"
    assert all(m["description"] for m in by.values())


def test_registry_rejects_duplicates_and_nameless_tools():
    r = registry()
    with pytest.raises(ValueError):
        r.register(GoogleCalendarTool())

    class Nameless(BaseToolAdapter): pass
    with pytest.raises(ValueError):
        r.register(Nameless())


@pytest.mark.parametrize("name,action,p,status", [
    ("nope", "x", {}, 404), ("google_calendar", "delete_everything", {}, 400), ("google_calendar", None, {}, 400),
    ("google_calendar", "create_study_event", {}, 400), ("google_calendar", "create_study_event", "text", 400),
    ("google_calendar", "create_study_event", params(duration_minutes=0), 400), ("google_calendar", "create_study_event", params(duration_minutes=1000), 400),
    ("google_calendar", "create_study_event", params(duration_minutes="15"), 400), ("google_calendar", "create_study_event", params(duration_minutes=True), 400),
    ("google_calendar", "create_study_event", params(title="x" * 121), 400), ("google_calendar", "create_study_event", params(extra="1"), 400),
    ("google_calendar", "list_upcoming_events", {"x": 1}, 400), ("google_calendar", "create_study_event", params(title=5), 400),
])
def test_registry_validates_before_the_tool_runs(name, action, p, status):
    s, body = registry().execute(name, action, p)
    assert s == status and body["ok"] is False and body["data"] is None and body["error"]


def test_registry_hides_adapter_crashes():
    class Boom(BaseToolAdapter):
        name = "boom"; actions = {"go": {"type": "object", "properties": {}}}
        def run(self, action, params): raise RuntimeError("secret token abc123")
    r = ToolRegistry(); r.register(Boom())
    s, body = r.execute("boom", "go", {})
    assert s == 500 and "abc123" not in str(body)


def test_registry_treats_missing_params_as_empty():
    s, body = registry().execute("google_calendar", "list_upcoming_events", None)
    assert s == 200 and body["ok"]


# ---------------------------------------------------------------- endpoints
def test_get_tools_lists_both_with_schemas_and_no_secrets(api):
    c, _ = api([])
    r = c.get("/api/tools")
    assert r.status_code == 200
    tools = {t["name"]: t for t in r.json()["tools"]}
    assert set(tools) == {"google_calendar", "google_meet"} and tools["google_calendar"]["mode"] == "mock" and tools["google_meet"]["configured"] is False
    assert "key" not in r.text.lower() or "api_key" not in r.text.lower()


def test_execute_endpoint_returns_the_standard_shape(api):
    c, _ = api([])
    r = c.post("/api/tools/google_calendar/execute", json={"action": "create_study_event", "params": params()})
    b = r.json()
    assert r.status_code == 200 and set(b) == {"ok", "data", "mode", "error"} and b["ok"] and b["data"]["google_calendar_url"].startswith("https://calendar.google.com/")
    m = c.post("/api/tools/google_meet/execute", json={"action": "create_meet_session", "params": {k: v for k, v in params().items() if k != "notes"}})
    assert m.status_code == 200 and m.json()["data"]["status"] == "Demo / Not Connected"


@pytest.mark.parametrize("path,body,status", [
    ("/api/tools/unknown/execute", {"action": "x"}, 404),
    ("/api/tools/google_calendar/execute", {"action": "bogus"}, 400),
    ("/api/tools/google_calendar/execute", {"action": "create_study_event", "params": {"title": "t"}}, 400),
    ("/api/tools/google_calendar/execute", ["not", "an", "object"], 400),
    ("/api/tools/..%2Fetc/execute", {"action": "x"}, 404),
])
def test_execute_endpoint_rejects_bad_input_in_the_same_shape(api, path, body, status):
    c, _ = api([])
    r = c.post(path, json=body)
    assert r.status_code == status
    if status != 404 or "unknown" in path:
        assert r.json()["ok"] is False and r.json()["data"] is None


def test_execute_endpoint_rejects_non_json_and_is_rate_limited(api):
    c, _ = api([], rate_limit_max=2)
    assert c.post("/api/tools/google_calendar/execute", content=b"not json", headers={"Content-Type": "application/json"}).status_code == 400
    c.post("/api/tools/google_calendar/execute", json={"action": "list_upcoming_events"})
    assert c.post("/api/tools/google_calendar/execute", json={"action": "list_upcoming_events"}).status_code == 429


def test_the_app_refuses_to_start_when_a_tool_flag_has_no_live_adapter():
    from fastapi.testclient import TestClient
    from main import create_app
    with pytest.raises(ToolError):
        with TestClient(create_app(settings=make_settings(mcp_calendar_enabled=True))):
            pass


def test_mcp_flags_are_read_from_the_environment(monkeypatch):
    from config import Settings
    monkeypatch.setenv("GEMINI_API_KEY", "k"); monkeypatch.setenv("MCP_CALENDAR_ENABLED", "1")
    s = Settings.from_env()
    assert s.mcp_calendar_enabled and not s.mcp_gmeet_enabled


def test_ics_helpers_directly():
    assert ics.clean_line("a\u202eb\x00\nc", 10) == "ab c" and ics.clean_notes("a\r\nb\rc", 10) == "a\nb\nc"
    assert ics.file_slug("!!!") == "study-session"
    assert re.fullmatch(r"\d{8}T\d{6}Z", ics.stamp(datetime(2026, 1, 1, tzinfo=timezone.utc)))
