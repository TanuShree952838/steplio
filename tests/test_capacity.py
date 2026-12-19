import asyncio
import base64
import json
import logging

import pytest
from fastapi.testclient import TestClient
from google.genai import errors as genai_errors

import main
from conftest import ANALYZE_REPLY, GROUNDED_DOMAINS, PROMPT_LAB_REPLY, RESOURCES_REPLY, GroundedReply, make_client, make_settings
from services.gemini_client import GeminiClient, UpstreamError
from services.store import MemoryStore


def run(coro):
    return asyncio.run(coro)


def gen(client, **kw):
    return run(client.generate(system="s", user="u", parse=lambda d: d, **kw))


# ---------------------------------------------------------------- shared (L2) cache
def test_shared_reply_is_reused_by_a_second_instance_without_calling_gemini():
    store = MemoryStore()
    _, sdk1, c1 = make_client([{"v": 1}], store=store)
    assert gen(c1, cache_key="k", shared=True) == {"v": 1}
    _, sdk2, c2 = make_client([{"v": 2}], store=store)                  # a different instance: empty L1
    assert gen(c2, cache_key="k", shared=True) == {"v": 1} and sdk2.calls == []


def test_unshared_replies_never_reach_the_shared_store():
    store = MemoryStore()
    _, _, c1 = make_client([{"v": 1}], store=store)
    gen(c1, cache_key="k", shared=False)
    assert run(store.cache_get("k")) is None


def test_stale_shared_entry_is_treated_as_a_miss():
    store = MemoryStore()
    run(store.cache_set("k", {"raw": {"old": "shape"}}, 60))
    _, sdk, c = make_client([{"v": 3}], store=store)

    def parse(d):
        if "v" not in d:
            raise ValueError("stale")
        return d
    assert run(c.generate(system="s", user="u", parse=parse, cache_key="k", shared=True)) == {"v": 3} and len(sdk.calls) == 1


def test_grounded_shared_cache_keeps_the_sources_that_prove_the_links():
    store = MemoryStore()
    reply = GroundedReply({"resources": []}, domains=("youtube.com",), queries=("q",), html="<b>x</b>")
    _, _, c1 = make_client([reply], store=store)
    seen = {}
    run(c1.generate_grounded(system="s", user="u", parse=lambda d, g: seen.setdefault("a", g), cache_key="k", shared=True))
    _, sdk2, c2 = make_client([reply], store=store)
    run(c2.generate_grounded(system="s", user="u", parse=lambda d, g: seen.setdefault("b", g), cache_key="k", shared=True))
    assert sdk2.calls == [] and seen["b"].domains == {"youtube.com"} and seen["b"].suggestions_html == "<b>x</b>"


# ---------------------------------------------------------------- daily cap and trip
def test_global_daily_cap_counts_every_billed_attempt_and_stops_calls():
    _, sdk, c = make_client(["garbage"], gemini_daily_limit=3, gemini_max_retries=5)
    with pytest.raises(UpstreamError) as e:
        gen(c)
    assert e.value.kind == "capacity" and len(sdk.calls) == 3          # retries count: they cost money


def test_cached_answers_do_not_consume_the_daily_cap():
    _, sdk, c = make_client([{"v": 1}], gemini_daily_limit=1)
    assert gen(c, cache_key="k") == {"v": 1} and gen(c, cache_key="k") == {"v": 1} and len(sdk.calls) == 1


def test_tripped_budget_blocks_calls_even_with_capacity_left():
    store = MemoryStore(); run(store.trip({"cost": 5}))
    _, sdk, c = make_client([{"v": 1}], store=store)
    with pytest.raises(UpstreamError) as e:
        gen(c)
    assert e.value.kind == "capacity" and sdk.calls == []


def test_api_reports_capacity_as_a_clear_503_with_retry_after(api):
    c, sdk = api([ANALYZE_REPLY], gemini_daily_limit=0)
    r = c.post("/api/analyze", json={"text": "Spot a UPI scam"})
    assert r.status_code == 503 and "limit" in r.json()["detail"] and r.headers["Retry-After"] == "3600" and sdk.calls == []
    assert c.get("/api/capacity").json() == {"available": False}


def test_capacity_endpoint_tracks_usage_and_trip(api):
    store = MemoryStore()
    c, _ = api([PROMPT_LAB_REPLY], store=store, gemini_daily_limit=2)
    assert c.get("/api/capacity").json() == {"available": True}
    c.post("/api/prompt-lab", json={"idea": "one"}); c.post("/api/prompt-lab", json={"idea": "two"})
    assert c.get("/api/capacity").json() == {"available": False}
    c2, _ = api([], store=MemoryStore())
    run(c2.app.state.store.trip({})); assert c2.get("/api/capacity").json() == {"available": False}


def test_resources_have_their_own_daily_budget_before_the_global_one(api):
    c, sdk = api([GroundedReply(RESOURCES_REPLY, domains=GROUNDED_DOMAINS)], resources_daily_limit=1, gemini_daily_limit=50)
    assert c.post("/api/resources", json={"topic": "UPI"}).status_code == 200
    r = c.post("/api/resources", json={"topic": "other topic"})
    assert r.status_code == 503 and "Resource suggestions" in r.json()["detail"] and len(sdk.calls) == 1


# ---------------------------------------------------------------- privacy of the shared cache (through the API)
def test_api_shares_only_generic_text_topics(api):
    store = MemoryStore()
    c, _ = api([ANALYZE_REPLY], store=store)
    assert c.post("/api/analyze", json={"text": "Spot a UPI scam"}).status_code == 200
    assert len(store._cache) == 1
    c.post("/api/analyze", json={"text": "my phone is 9876543210, is this a scam"})
    c.post("/api/analyze", json={"text": "Spot a UPI scam", "clarification": "calls only"})
    png = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * 32).decode()
    c.post("/api/analyze", json={"text": "Spot a UPI scam", "image_b64": png})
    assert len(store._cache) == 1                                   # nothing personal or image-based was shared


def test_simple_calls_turn_off_hidden_reasoning_but_lessons_do_not(api):
    c, sdk = api([ANALYZE_REPLY, {"hint": "Think about who pays whom."}, PROMPT_LAB_REPLY])
    c.post("/api/analyze", json={"text": "Spot a UPI scam"})
    c.post("/api/check-step", json={"topic": "UPI", "milestone_id": 1, "milestone_title": "Hook", "milestone_goal": "Explain", "request_hint": True})
    c.post("/api/prompt-lab", json={"idea": "check a message"})
    budgets = [getattr(call["config"], "thinking_config", None) for call in sdk.calls]
    assert budgets[0] is None and budgets[1].thinking_budget == 0 and budgets[2].thinking_budget == 0


# ---------------------------------------------------------------- backend selection
def test_vertex_backend_uses_the_service_account_not_an_api_key(monkeypatch):
    import services.gemini_client as gc
    seen = {}
    monkeypatch.setattr(gc.genai, "Client", lambda **kw: seen.update(kw) or object())
    gc.make_sdk_client(make_settings(gemini_backend="vertex", gcp_project="proj", gcp_location="asia-south1", gemini_api_key=""))
    assert seen["vertexai"] is True and seen["project"] == "proj" and seen["location"] == "asia-south1" and "api_key" not in seen
    seen.clear()
    gc.make_sdk_client(make_settings(gemini_backend="aistudio", gemini_api_key="k"))
    assert seen["api_key"] == "k" and "vertexai" not in seen


@pytest.mark.parametrize("env,ok,fragment", [
    ({"GEMINI_API_KEY": "k"}, True, ""),
    ({"GOOGLE_CLOUD_PROJECT": "p"}, True, ""),
    ({}, False, "GEMINI_API_KEY"),
    ({"GEMINI_BACKEND": "vertex"}, False, "GOOGLE_CLOUD_PROJECT"),
    ({"GEMINI_BACKEND": "aistudio", "GOOGLE_CLOUD_PROJECT": "p"}, False, "GEMINI_API_KEY"),
    ({"GEMINI_BACKEND": "other", "GEMINI_API_KEY": "k"}, False, "GEMINI_API_KEY"),
    ({"GEMINI_API_KEY": "k", "STATE_BACKEND": "redis"}, False, "STATE_BACKEND"),
    ({"GEMINI_API_KEY": "k", "BUDGET_TRIP_RATIO": "2"}, False, "BUDGET_TRIP_RATIO"),
])
def test_settings_from_env(monkeypatch, env, ok, fragment):
    from config import Settings
    for k in ("GEMINI_API_KEY", "GOOGLE_CLOUD_PROJECT", "GCP_PROJECT", "GEMINI_BACKEND", "STATE_BACKEND", "BUDGET_TRIP_RATIO", "K_SERVICE", "LOG_JSON"):
        monkeypatch.delenv(k, raising=False)
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    if ok:
        s = Settings.from_env()
        assert s.gemini_backend == ("vertex" if "GOOGLE_CLOUD_PROJECT" in env else "aistudio") and s.gcp_location == "asia-south1"
    else:
        with pytest.raises(RuntimeError) as e:
            Settings.from_env()
        assert fragment in str(e.value)


def test_cloud_run_turns_on_json_logs(monkeypatch):
    from config import Settings
    monkeypatch.setenv("GEMINI_API_KEY", "k"); monkeypatch.setenv("K_SERVICE", "stepcheck")
    assert Settings.from_env().log_json is True


def test_json_logs_carry_only_whitelisted_metadata():
    rec = logging.LogRecord("stepcheck", logging.INFO, "f", 1, "req id=1", None, None)
    rec.fields = {"event": "http", "status": 200, "ms": 12, "learner_text": "x" * 200, "obj": {"a": 1}}
    out = json.loads(main.JsonFormatter().format(rec))
    assert out["severity"] == "INFO" and out["status"] == 200 and "learner_text" not in out and "obj" not in out
    try:
        raise ValueError("secret prompt text")
    except ValueError:
        import sys
        rec2 = logging.LogRecord("stepcheck", logging.ERROR, "f", 1, "boom", None, sys.exc_info())
    assert "secret" not in main.JsonFormatter().format(rec2)


# ---------------------------------------------------------------- budget alert endpoint
def envelope(cost, budget):
    body = json.dumps({"costAmount": cost, "budgetAmount": budget, "budgetDisplayName": "stepcheck-monthly"}).encode()
    return {"message": {"data": base64.b64encode(body).decode(), "messageId": "1"}, "subscription": "s"}


def alert_client(ok=True, **kw):
    store = MemoryStore()
    seen = []

    async def verify(token, audience, email):
        seen.append((token, audience, email))
        return ok and token == "good"

    settings = make_settings(budget_alert_audience="https://stepcheck.example", budget_invoker_email="invoker@p.iam.gserviceaccount.com", **kw)
    _, sdk, ai = make_client([ANALYZE_REPLY], store=store)
    tc = TestClient(main.create_app(settings=settings, gemini=ai, store=store, verify_token=verify))
    tc.__enter__()
    return tc, store, sdk, seen


def test_budget_alert_is_off_unless_configured(api):
    c, _ = api([])
    assert c.post("/internal/budget-alert", json=envelope(1, 5)).status_code == 404


def test_budget_alert_rejects_missing_or_bad_tokens_and_leaks_nothing():
    c, store, _, seen = alert_client()
    assert c.post("/internal/budget-alert", json=envelope(9, 5)).status_code == 401
    r = c.post("/internal/budget-alert", json=envelope(9, 5), headers={"Authorization": "Bearer forged"})
    assert r.status_code == 401 and r.json() == {"detail": "Unauthorized"}
    assert run(store.is_tripped()) is False                      # an unauthenticated caller can never trip the breaker
    assert seen == [("forged", "https://stepcheck.example", "invoker@p.iam.gserviceaccount.com")]
    c.__exit__(None, None, None)


def test_budget_alert_below_threshold_only_logs_and_above_it_stops_ai_calls():
    c, store, sdk, _ = alert_client()
    good = {"Authorization": "Bearer good"}
    assert c.post("/internal/budget-alert", json=envelope(2.5, 5), headers=good).status_code == 204
    assert run(store.is_tripped()) is False
    assert c.post("/api/analyze", json={"text": "Spot a UPI scam"}).status_code == 200
    assert c.post("/internal/budget-alert", json=envelope(4.6, 5), headers=good).status_code == 204
    assert run(store.is_tripped()) is True
    r = c.post("/api/analyze", json={"text": "A different topic"})
    assert r.status_code == 503 and "limit" in r.json()["detail"] and len(sdk.calls) == 1
    assert c.get("/api/capacity").json() == {"available": False}
    c.__exit__(None, None, None)


@pytest.mark.parametrize("body", [None, {}, {"message": {}}, {"message": {"data": "!!!"}},
                                  {"message": {"data": base64.b64encode(b"not json").decode()}},
                                  envelope(-1, 5), envelope(1, 0), envelope("x", 5)])
def test_malformed_budget_messages_are_acknowledged_without_tripping(body):
    c, store, _, _ = alert_client()
    r = c.post("/internal/budget-alert", json=body, headers={"Authorization": "Bearer good"})
    assert r.status_code == 204 and run(store.is_tripped()) is False
    c.__exit__(None, None, None)


def test_real_token_verifier_rejects_garbage():
    from services.budget import verify_push_token
    assert run(verify_push_token("not.a.jwt", "https://stepcheck.example", "x@y.z")) is False
