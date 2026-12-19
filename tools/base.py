"""Base class for tool adapters. The shape follows MCP tool metadata (name, description, input schema)."""
from __future__ import annotations

from typing import Any


class ToolError(Exception):
    """A problem the caller can be told about. The message must never contain secrets or raw user input."""


class BaseToolAdapter:
    name: str = ""
    description: str = ""
    # action name -> JSON Schema (draft 2020-12 subset) for that action's params
    actions: dict[str, dict] = {}
    label_ready = "Ready"
    label_pending = "Coming Soon"

    def __init__(self, enabled: bool = False):
        self.enabled = enabled
        if enabled and not self.has_live_adapter():
            # No silent fallback: "enabled" must never be shown as connected when it is not.
            raise ToolError(f"{self.name}: enabled by configuration, but no live adapter exists yet. Unset the flag to use the "
                            "no-sign-in version.")

    # -- what a subclass provides --------------------------------------------
    def has_live_adapter(self) -> bool:
        return False

    def is_configured(self) -> bool:
        """True only when a live connection (OAuth or an MCP server) is ready to use."""
        return self.enabled and self.has_live_adapter()

    def run(self, action: str, params: dict) -> Any:
        raise NotImplementedError

    # -- shared --------------------------------------------------------------
    @property
    def mode(self) -> str:
        return "live" if self.is_configured() else "mock"

    @property
    def input_schema(self) -> dict:
        return {
            "type": "object",
            "properties": {"action": {"type": "string", "enum": sorted(self.actions)}, "params": {"type": "object"}},
            "required": ["action"],
            "additionalProperties": False,
        }

    def manifest(self) -> dict:
        return {
            "name": self.name,
            "description": self.description,
            "inputSchema": self.input_schema,
            "actions": {a: s for a, s in self.actions.items()},
            "enabled": self.enabled,
            "configured": self.is_configured(),
            "mode": self.mode,
            "status": self.label_ready if self.mode == "mock" and self.actions else self.label_pending,
        }

    def execute(self, action: str, params: dict) -> dict:
        """Returns {ok, data, mode, error}. Never raises for expected problems."""
        try:
            return {"ok": True, "data": self.run(action, params), "mode": self.mode, "error": None}
        except ToolError as exc:
            return {"ok": False, "data": None, "mode": self.mode, "error": str(exc)}
