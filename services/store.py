"""Shared state: a second-level cache and the cost circuit breaker.

Two implementations behind one interface:
  MemoryStore     per instance, used for local runs and tests.
  FirestoreStore  shared by every Cloud Run instance (free tier is enough for this app).
ResilientStore wraps the shared one: if Firestore is slow or down the app keeps working on per-instance
state, never blocking learners, and logs only that a fallback happened (no details).

Nothing learner-written is stored here. Cache values are model output for generic, text-only topics
(see ``is_shareable``), keyed by a hash, and expire on their own.
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Optional, Protocol

log = logging.getLogger("stepcheck.store")

MAX_PAYLOAD_BYTES = 200_000          # far below Firestore's 1 MiB document limit
STORE_TIMEOUT_S = 2.0
COOLDOWN_S = 30.0                     # after a failure, skip the shared store for this long

_DIGIT_RUN = re.compile(r"\d{5,}")
_EMAIL_OR_URL = re.compile(r"@|https?://|www\.", re.I)


def is_shareable(text: str, *, has_image: bool, has_clarification: bool) -> bool:
    """Only generic, short, text-only topics may be shared between visitors.

    Anything that could carry personal data (photos, free-form clarifications, long pastes, long digit
    runs such as phone, card or Aadhaar numbers, e-mail addresses, links) stays in this instance's memory.
    """
    if has_image or has_clarification:
        return False
    t = (text or "").strip()
    if not t or len(t) > 200:
        return False
    return not (_DIGIT_RUN.search(t.replace(" ", "").replace("-", "")) or _EMAIL_OR_URL.search(t))


def utc_day(now: Optional[float] = None) -> str:
    return datetime.fromtimestamp(time.time() if now is None else now, tz=timezone.utc).strftime("%Y%m%d")


def utc_month(now: Optional[float] = None) -> str:
    return utc_day(now)[:6]


class Store(Protocol):
    async def cache_get(self, key: str) -> Optional[dict]: ...
    async def cache_set(self, key: str, value: dict, ttl_s: int) -> None: ...
    async def take_daily(self, name: str, limit: int) -> bool: ...
    async def used_today(self, name: str) -> int: ...
    async def is_tripped(self) -> bool: ...
    async def trip(self, info: dict) -> None: ...


class MemoryStore:
    def __init__(self, clock: Callable[[], float] = time.time, max_entries: int = 256):
        self._clock, self._max = clock, max_entries
        self._cache: dict[str, tuple[float, dict]] = {}
        self._counts: dict[str, int] = {}
        self._tripped_month: Optional[str] = None

    async def cache_get(self, key: str) -> Optional[dict]:
        hit = self._cache.get(key)
        if not hit:
            return None
        if hit[0] <= self._clock():
            self._cache.pop(key, None)
            return None
        return json.loads(json.dumps(hit[1]))

    async def cache_set(self, key: str, value: dict, ttl_s: int) -> None:
        if ttl_s <= 0 or len(json.dumps(value)) > MAX_PAYLOAD_BYTES:
            return
        if len(self._cache) >= self._max:
            self._cache.pop(next(iter(self._cache)))
        self._cache[key] = (self._clock() + ttl_s, json.loads(json.dumps(value)))

    async def take_daily(self, name: str, limit: int) -> bool:
        k = f"{utc_day(self._clock())}:{name}"
        self._counts = {c: n for c, n in self._counts.items() if c.startswith(k[:8])}   # drop yesterday
        if self._counts.get(k, 0) >= limit:
            return False
        self._counts[k] = self._counts.get(k, 0) + 1
        return True

    async def used_today(self, name: str) -> int:
        return self._counts.get(f"{utc_day(self._clock())}:{name}", 0)

    async def is_tripped(self) -> bool:
        return self._tripped_month == utc_month(self._clock())

    async def trip(self, info: dict) -> None:
        self._tripped_month = utc_month(self._clock())


class FirestoreStore:
    """Firestore Native mode. Layout:
        cache/{sha256}       payload (JSON string), expires_at (set a TTL policy on this field)
        limits/{day}_{name}  count, expires_at
        limits/tripped       month, cost, budget, at
    """

    def __init__(self, project: str, database: str = "(default)", client: Any = None, increment: Any = None):
        if client is None:
            from google.cloud import firestore    # imported lazily: not needed for memory mode
            client = firestore.AsyncClient(project=project or None, database=database)
            increment = increment or firestore.Increment
        self._db = client
        self._increment = increment

    @staticmethod
    def _now() -> datetime:
        return datetime.now(timezone.utc)

    async def cache_get(self, key: str) -> Optional[dict]:
        snap = await self._db.collection("cache").document(key).get(timeout=STORE_TIMEOUT_S)
        if not snap.exists:
            return None
        d = snap.to_dict() or {}
        exp = d.get("expires_at")
        if exp is not None and exp <= self._now():
            return None                      # TTL deletion can lag by a day; never serve stale data
        try:
            value = json.loads(d.get("payload", ""))
        except (TypeError, ValueError):
            return None
        return value if isinstance(value, dict) else None

    async def cache_set(self, key: str, value: dict, ttl_s: int) -> None:
        payload = json.dumps(value, separators=(",", ":"))
        if ttl_s <= 0 or len(payload.encode()) > MAX_PAYLOAD_BYTES:
            return
        now = self._now()
        await self._db.collection("cache").document(key).set(
            {"payload": payload, "created_at": now, "expires_at": now + timedelta(seconds=ttl_s)}, timeout=STORE_TIMEOUT_S)

    async def take_daily(self, name: str, limit: int) -> bool:
        """Atomic increment, then compare. Concurrent requests may overshoot the cap by a few calls,
        which is harmless for a cost breaker and avoids a read-modify-write transaction."""
        ref = self._db.collection("limits").document(f"{utc_day()}_{name}")
        await ref.set({"count": self._increment(1), "expires_at": self._now() + timedelta(days=3)}, merge=True, timeout=STORE_TIMEOUT_S)
        snap = await ref.get(timeout=STORE_TIMEOUT_S)
        return int((snap.to_dict() or {}).get("count", 0)) <= limit

    async def used_today(self, name: str) -> int:
        snap = await self._db.collection("limits").document(f"{utc_day()}_{name}").get(timeout=STORE_TIMEOUT_S)
        return int((snap.to_dict() or {}).get("count", 0)) if snap.exists else 0

    async def is_tripped(self) -> bool:
        snap = await self._db.collection("limits").document("tripped").get(timeout=STORE_TIMEOUT_S)
        return bool(snap.exists and (snap.to_dict() or {}).get("month") == utc_month())

    async def trip(self, info: dict) -> None:
        safe = {k: v for k, v in info.items() if isinstance(v, (int, float, str)) and len(str(v)) < 40}
        await self._db.collection("limits").document("tripped").set({**safe, "month": utc_month(), "at": self._now()}, timeout=STORE_TIMEOUT_S)


class ResilientStore:
    """Shared store first; per-instance memory if it fails. Fails open on reads, never raises."""

    def __init__(self, primary: Store, fallback: Optional[MemoryStore] = None):
        self._p, self._m = primary, fallback or MemoryStore()
        self._warned_at = 0.0
        self._down_until = 0.0            # circuit breaker: while set, requests do not wait on a dead store

    def _warn(self, op: str) -> None:
        now = time.monotonic()
        if now - self._warned_at > 60:                      # one line a minute, no exception text
            self._warned_at = now
            log.warning("shared_state_unavailable op=%s using_instance_memory", op)

    async def _try(self, op: str, coro_fn, fallback_fn):
        if time.monotonic() < self._down_until:
            return await fallback_fn()
        try:
            return await asyncio.wait_for(coro_fn(), timeout=STORE_TIMEOUT_S + 0.5)
        except Exception:
            self._down_until = time.monotonic() + COOLDOWN_S
            self._warn(op)
            return await fallback_fn()

    async def cache_get(self, key):
        return await self._try("cache_get", lambda: self._p.cache_get(key), lambda: self._m.cache_get(key))

    async def cache_set(self, key, value, ttl_s):
        await self._try("cache_set", lambda: self._p.cache_set(key, value, ttl_s), lambda: self._m.cache_set(key, value, ttl_s))

    async def take_daily(self, name, limit):
        return await self._try("take_daily", lambda: self._p.take_daily(name, limit), lambda: self._m.take_daily(name, limit))

    async def used_today(self, name):
        return await self._try("used_today", lambda: self._p.used_today(name), lambda: self._m.used_today(name))

    async def is_tripped(self):
        return await self._try("is_tripped", lambda: self._p.is_tripped(), lambda: self._m.is_tripped())

    async def trip(self, info):
        await self._m.trip(info)                             # always trip this instance immediately
        try:
            await asyncio.wait_for(self._p.trip(info), timeout=STORE_TIMEOUT_S + 0.5)    # always attempted: it must reach other instances
        except Exception:
            self._warn("trip")


def build_store(settings) -> Store:
    if settings.state_backend == "firestore":
        return ResilientStore(FirestoreStore(settings.gcp_project, settings.firestore_database))
    return MemoryStore()
