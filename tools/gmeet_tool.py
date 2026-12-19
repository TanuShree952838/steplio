"""Google Meet. A real Meet link needs a signed-in Google account, so this is an honest, clearly labelled stub:
no link is made. It offers a calendar invite to edit and the session details to copy."""
from __future__ import annotations

from tools import ics
from tools.base import BaseToolAdapter, ToolError

DEMO_NOTE = "[Demo Meet — add your own link]"
_MEET = {
    "type": "object",
    "properties": {
        "title": {"type": "string", "minLength": 1, "maxLength": 120},
        "start_iso": {"type": "string", "minLength": 16, "maxLength": 40},
        "duration_minutes": {"type": "integer", "minimum": 5, "maximum": 240},
    },
    "required": ["title", "start_iso", "duration_minutes"],
    "additionalProperties": False,
}


class GoogleMeetTool(BaseToolAdapter):
    name = "google_meet"
    description = "Set up a study-group session. Demo only until Google sign-in exists: no Meet link is created."
    actions = {"create_meet_session": _MEET}
    label_ready = "Demo / Not Connected"
    label_pending = "Coming Soon (OAuth/MCP)"

    def manifest(self) -> dict:
        m = super().manifest()
        m["status"] = self.label_pending if self.mode == "mock" else "Connected"
        m["demo_label"] = "Demo / Not Connected" if self.mode == "mock" else ""
        return m

    def run(self, action: str, params: dict):
        title = ics.clean_line(params["title"], 120)
        if not title:
            raise ToolError("title cannot be empty")
        start, end = ics.window(params["start_iso"], params["duration_minutes"])
        details = f"{DEMO_NOTE}\nPaste your Meet, Zoom or other link here before you share this invite.\n\nPlanned with stepcheck."
        details_text = f"{title}\nStarts: {ics.stamp(start)}\nLength: {params['duration_minutes']} minutes\nLink: (add your own)"
        return {
            "status": "Demo / Not Connected",
            "meet_url": None,
            "calendar_url": ics.calendar_url(f"{title} {DEMO_NOTE}", start, end, details),
            "details_text": details_text,
            "note": "No Meet link was created. Open the calendar invite, add your own link, then share it yourself.",
        }
