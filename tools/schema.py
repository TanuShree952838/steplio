"""A tiny JSON Schema checker for the subset the tools use. No dependency, and error messages name the field
and the rule only, never the submitted value."""
from __future__ import annotations

from typing import Any

_TYPES = {"string": str, "integer": int, "number": (int, float), "boolean": bool, "object": dict, "array": list}


def validate(value: Any, schema: dict, path: str = "params") -> str | None:
    """Return None when valid, else a short message."""
    t = schema.get("type")
    if t:
        py = _TYPES[t]
        if not isinstance(value, py) or (t in ("integer", "number") and isinstance(value, bool)):
            return f"{path} must be {t}"
    if "enum" in schema and value not in schema["enum"]:
        return f"{path} is not an allowed value"
    if isinstance(value, str):
        if len(value) < schema.get("minLength", 0):
            return f"{path} is too short"
        if len(value) > schema.get("maxLength", 10**9):
            return f"{path} is too long"
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            return f"{path} is too small"
        if "maximum" in schema and value > schema["maximum"]:
            return f"{path} is too large"
    if isinstance(value, dict):
        props = schema.get("properties", {})
        for req in schema.get("required", []):
            if req not in value:
                return f"{path}.{req} is required"
        if schema.get("additionalProperties") is False:
            extra = sorted(set(value) - set(props))
            if extra:
                return f"{path} has an unknown field"
        for k, sub in props.items():
            if k in value:
                err = validate(value[k], sub, f"{path}.{k}")
                if err:
                    return err
    return None
