"""Cost circuit breaker, part 2: reacting to Cloud Billing budget alerts.

A Cloud Billing budget publishes to Pub/Sub; a push subscription calls POST /internal/budget-alert with a
Google-signed OIDC token. Budgets only notify, they never stop spending, so when the reported cost
reaches BUDGET_TRIP_RATIO of the budget we trip a flag that makes the app refuse further AI calls until
the next month (or until limits/tripped is deleted by hand).
"""
from __future__ import annotations

import asyncio
import base64
import binascii
import json
import logging
from typing import Any, Awaitable, Callable, Optional

log = logging.getLogger("stepcheck.budget")

VerifyToken = Callable[[str, str, str], Awaitable[bool]]     # token, audience, expected e-mail -> ok


def parse_notification(envelope: Any) -> Optional[tuple[float, float]]:
    """Return (cost, budget) from a Pub/Sub push envelope, or None if it is not a usable budget message."""
    try:
        data = envelope["message"]["data"]
        body = json.loads(base64.b64decode(data, validate=True))
        cost, budget = float(body["costAmount"]), float(body["budgetAmount"])
    except (KeyError, TypeError, ValueError, binascii.Error):
        return None
    if not (0 <= cost < 1e9 and 0 < budget < 1e9):
        return None
    return cost, budget


def _verify_sync(token: str, audience: str, email: str) -> bool:
    from google.auth.transport import requests as g_requests
    from google.oauth2 import id_token
    claims = id_token.verify_oauth2_token(token, g_requests.Request(), audience=audience)
    return bool(claims.get("email_verified")) and str(claims.get("email", "")).lower() == email.lower()


async def verify_push_token(token: str, audience: str, email: str) -> bool:
    """Checks signature, expiry, audience and the calling service account. Any problem means "no"."""
    try:
        return await asyncio.wait_for(asyncio.to_thread(_verify_sync, token, audience, email), timeout=10)
    except Exception:
        return False
