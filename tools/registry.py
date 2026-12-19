"""Registry: lists tools as MCP-style manifests and routes execution requests safely."""
from __future__ import annotations

import logging

from tools import schema
from tools.base import BaseToolAdapter

log = logging.getLogger("stepcheck.tools")


class ToolRegistry:
    def __init__(self) -> None:
        self._tools: dict[str, BaseToolAdapter] = {}

    def register(self, adapter: BaseToolAdapter) -> None:
        if not adapter.name or adapter.name in self._tools:
            raise ValueError("tool names must be unique and non-empty")
        self._tools[adapter.name] = adapter

    def manifests(self) -> list[dict]:
        return [t.manifest() for t in self._tools.values()]

    def get(self, name: str) -> BaseToolAdapter | None:
        return self._tools.get(name)

    def execute(self, name: str, action: object, params: object) -> tuple[int, dict]:
        """Returns (http_status, standard result). Unknown tool 404, bad input 400, otherwise 200."""
        def fail(status: int, msg: str, mode: str = "mock") -> tuple[int, dict]:
            return status, {"ok": False, "data": None, "mode": mode, "error": msg}

        tool = self._tools.get(name) if isinstance(name, str) else None
        if tool is None:
            return fail(404, "Unknown tool")
        if not isinstance(action, str) or action not in tool.actions:
            return fail(400, "Unknown action", tool.mode)
        if params is None:
            params = {}
        err = schema.validate(params, tool.actions[action])
        if err:
            return fail(400, err, tool.mode)
        try:
            result = tool.execute(action, params)
        except Exception:                       # an adapter bug must not leak details
            log.exception("tool_failed tool=%s action=%s", name, action)
            return fail(500, "The tool could not complete this request", tool.mode)
        return (200 if result["ok"] else 400), result


def build_registry(settings) -> ToolRegistry:
    """Raises ToolError at startup if a flag asks for a live adapter that does not exist."""
    from tools.calendar_tool import GoogleCalendarTool
    from tools.gmeet_tool import GoogleMeetTool
    reg = ToolRegistry()
    reg.register(GoogleCalendarTool(enabled=settings.mcp_calendar_enabled))
    reg.register(GoogleMeetTool(enabled=settings.mcp_gmeet_enabled))
    return reg
