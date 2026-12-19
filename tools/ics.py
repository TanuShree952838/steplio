"""Helpers that turn user-visible text into safe calendar data. Titles and notes can come from a learner or
from model output, so they are treated as hostile: control characters are removed (no header injection into the
.ics, no line breaks in a URL), text is escaped per RFC 5545, long lines are folded, and lengths are capped."""
from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

from tools.base import ToolError

# C0/C1 controls, line/paragraph separators and bidirectional overrides/isolates
_BAD = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]")
CAL_URL = "https://calendar.google.com/calendar/render"


def clean_line(text: str, limit: int) -> str:
    text = _BAD.sub("", str(text)).replace("\r", " ").replace("\n", " ").replace("\t", " ")
    return " ".join(text.split())[:limit]


def clean_notes(text: str, limit: int) -> str:
    text = str(text).replace("\r\n", "\n").replace("\r", "\n")
    text = _BAD.sub("", text.replace("\t", " "))
    return text.strip()[:limit]


def parse_start(value: str) -> datetime:
    """ISO 8601. 'Z' or an offset gives a fixed moment (kept in UTC); no offset means floating local time."""
    v = value.strip()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})?", v):
        raise ToolError("start_iso must be an ISO 8601 date and time, e.g. 2026-12-20T18:00:00+05:30")
    try:
        dt = datetime.fromisoformat(v.replace("Z", "+00:00"))
    except ValueError:
        raise ToolError("start_iso is not a real date and time") from None
    if dt.year < 2000 or dt.year > 2100:
        raise ToolError("start_iso is out of range")
    return dt.astimezone(timezone.utc) if dt.tzinfo else dt


def stamp(dt: datetime) -> str:
    """YYYYMMDDTHHMMSS, with a trailing Z only for fixed (UTC) moments."""
    return dt.strftime("%Y%m%dT%H%M%S") + ("Z" if dt.tzinfo else "")


def calendar_url(title: str, start: datetime, end: datetime, details: str) -> str:
    q = {"action": "TEMPLATE", "text": title, "dates": f"{stamp(start)}/{stamp(end)}", "details": details}
    return CAL_URL + "?" + "&".join(f"{k}={quote(v, safe='')}" for k, v in q.items())


def _esc(text: str) -> str:
    return text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def _fold(line: str) -> str:
    """RFC 5545: lines are at most 75 octets; continuation lines start with one space. Never split a character."""
    out, cur, size = [], "", 0
    for ch in line:
        n = len(ch.encode("utf-8"))
        if size + n > (75 if not out else 74):
            out.append(cur)
            cur, size = "", 0
        cur += ch
        size += n
    out.append(cur)
    return "\r\n ".join(out)


def build_ics(title: str, start: datetime, end: datetime, description: str, alarm_minutes: int = 10, now: datetime | None = None) -> str:
    now = now or datetime.now(timezone.utc)
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//stepcheck//study session//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        f"UID:{uuid.uuid4()}@stepcheck.invalid",
        f"DTSTAMP:{now.strftime('%Y%m%dT%H%M%SZ')}",
        f"DTSTART:{stamp(start)}",
        f"DTEND:{stamp(end)}",
        f"SUMMARY:{_esc(title)}",
        f"DESCRIPTION:{_esc(description)}",
        "BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{_esc(title)}", f"TRIGGER:-PT{int(alarm_minutes)}M", "END:VALARM",
        "END:VEVENT", "END:VCALENDAR",
    ]
    return "\r\n".join(_fold(l) for l in lines) + "\r\n"


def file_slug(title: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:40]
    return slug or "study-session"


def window(start_iso: str, minutes: int) -> tuple[datetime, datetime]:
    start = parse_start(start_iso)
    return start, start + timedelta(minutes=int(minutes))
