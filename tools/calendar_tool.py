"""Google Calendar. Without sign-in it gives the learner an "Add to Google Calendar" link and an .ics file;
nothing is stored and no one is invited. A live (OAuth or MCP) adapter can replace run() later."""
from __future__ import annotations

from tools import ics
from tools.base import BaseToolAdapter

_STUDY = {
    "type": "object",
    "properties": {
        "title": {"type": "string", "minLength": 1, "maxLength": 120},
        "start_iso": {"type": "string", "minLength": 16, "maxLength": 40},
        "duration_minutes": {"type": "integer", "minimum": 5, "maximum": 240},
        "notes": {"type": "string", "maxLength": 500},
    },
    "required": ["title", "start_iso", "duration_minutes"],
    "additionalProperties": False,
}


class GoogleCalendarTool(BaseToolAdapter):
    name = "google_calendar"
    description = "Schedule a study session. No-sign-in version: a Google Calendar link and an .ics file."
    actions = {
        "create_study_event": _STUDY,
        "list_upcoming_events": {"type": "object", "properties": {}, "additionalProperties": False},
    }
    label_ready = "Ready (Link/ICS)"

    def run(self, action: str, params: dict):
        if action == "list_upcoming_events":
            return {"events": [], "note": "Listing your events needs a Google sign-in, which is not available yet."}
        title = ics.clean_line(params["title"], 120)
        if not title:
            from tools.base import ToolError
            raise ToolError("title cannot be empty")
        notes = ics.clean_notes(params.get("notes", ""), 500)
        start, end = ics.window(params["start_iso"], params["duration_minutes"])
        details = (notes + "\n\n" if notes else "") + "Planned with stepcheck."
        return {
            "event": {"title": title, "start": ics.stamp(start), "end": ics.stamp(end), "duration_minutes": params["duration_minutes"], "notes": notes},
            "google_calendar_url": ics.calendar_url(title, start, end, details),
            "ics": ics.build_ics(title, start, end, details),
            "ics_filename": f"{ics.file_slug(title)}.ics",
            "note": "Opens Google Calendar with the details filled in. Nothing is saved until you press Save there.",
        }
