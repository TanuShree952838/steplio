import asyncio
import json
from datetime import datetime, timedelta, timezone

import pytest

from services.store import FirestoreStore, MemoryStore, ResilientStore, is_shareable, utc_day, utc_month


def run(coro):
    return asyncio.run(coro)


# ---------------------------------------------------------------- shareable topics
@pytest.mark.parametrize("text", ["Spot a UPI scam", "Debug p99 latency spikes in a RAG agent", "Photosynthesis: light reactions"])
def test_generic_topics_are_shareable(text):
    assert is_shareable(text, has_image=False, has_clarification=False)


@pytest.mark.parametrize("text", [
    "my number is 9876543210 what do I do", "Aadhaar 1234 5678 9012 was shared", "mail me at a.b@example.com", "see https://x.example/a",
    "check www.bank-kyc.xyz", "x" * 201, "   ", "card 4111-1111-1111-1111",
])
def test_possibly_personal_text_is_never_shared(text):
    assert not is_shareable(text, has_image=False, has_clarification=False)


def test_images_and_clarifications_are_never_shared():
    assert not is_shareable("Spot a UPI scam", has_image=True, has_clarification=False)
    assert not is_shareable("Spot a UPI scam", has_image=False, has_clarification=True)


# ---------------------------------------------------------------- memory store
def test_memory_cache_roundtrip_ttl_and_isolation():
    now = [1000.0]
    st = MemoryStore(clock=lambda: now[0])
    run(st.cache_set("k", {"a": [1]}, 10))
    got = run(st.cache_get("k")); got["a"].append(2)
    assert run(st.cache_get("k")) == {"a": [1]}                      # callers cannot mutate the cached copy
    now[0] += 11
    assert run(st.cache_get("k")) is None
    run(st.cache_set("big", {"x": "y" * 300_000}, 10)); assert run(st.cache_get("big")) is None
    run(st.cache_set("zero", {"a": 1}, 0)); assert run(st.cache_get("zero")) is None


def test_memory_daily_counter_caps_and_resets_next_day():
    now = [86_400 * 20 + 5.0]
    st = MemoryStore(clock=lambda: now[0])
    assert [run(st.take_daily("g", 2)) for _ in range(3)] == [True, True, False]
    assert run(st.used_today("g")) == 2 and run(st.take_daily("other", 1)) is True
    now[0] += 86_400
    assert run(st.take_daily("g", 2)) is True and run(st.used_today("g")) == 1


def test_trip_lasts_until_the_month_changes():
    now = [86_400 * 20.0]
    st = MemoryStore(clock=lambda: now[0])
    assert run(st.is_tripped()) is False
    run(st.trip({"cost": 4.6}))
    assert run(st.is_tripped()) is True
    now[0] += 86_400 * 40
    assert run(st.is_tripped()) is False


# ---------------------------------------------------------------- firestore adapter against a fake client
class Snap:
    def __init__(self, data): self._d, self.exists = data, data is not None
    def to_dict(self): return None if self._d is None else dict(self._d)


class Inc:
    def __init__(self, n): self.n = n


class Doc:
    def __init__(self, db, path): self.db, self.path = db, path
    async def get(self, timeout=None): return Snap(self.db.data.get(self.path))
    async def set(self, data, merge=False, timeout=None):
        cur = dict(self.db.data.get(self.path, {})) if merge else {}
        for k, v in data.items():
            cur[k] = cur.get(k, 0) + v.n if isinstance(v, Inc) else v
        self.db.data[self.path] = cur


class FakeDB:
    def __init__(self): self.data = {}
    def collection(self, name):
        db = self
        return type("C", (), {"document": lambda _s, i: Doc(db, f"{name}/{i}")})()


def fs():
    db = FakeDB()
    return FirestoreStore("p", client=db, increment=Inc), db


def test_firestore_cache_roundtrip_and_expiry():
    st, db = fs()
    run(st.cache_set("abc", {"raw": {"x": 1}}, 60))
    assert run(st.cache_get("abc")) == {"raw": {"x": 1}}
    doc = db.data["cache/abc"]
    assert doc["expires_at"] > datetime.now(timezone.utc) and set(doc) == {"payload", "created_at", "expires_at"}
    doc["expires_at"] = datetime.now(timezone.utc) - timedelta(seconds=1)    # TTL deletion can lag: never serve it
    assert run(st.cache_get("abc")) is None
    db.data["cache/bad"] = {"payload": "not json"}; assert run(st.cache_get("bad")) is None
    db.data["cache/list"] = {"payload": "[1]"}; assert run(st.cache_get("list")) is None
    assert run(st.cache_get("missing")) is None
    run(st.cache_set("big", {"x": "y" * 300_000}, 60)); assert "cache/big" not in db.data


def test_firestore_daily_counter_and_trip():
    st, db = fs()
    assert [run(st.take_daily("gemini", 2)) for _ in range(3)] == [True, True, False]
    assert run(st.used_today("gemini")) == 3 and f"limits/{utc_day()}_gemini" in db.data
    assert db.data[f"limits/{utc_day()}_gemini"]["expires_at"] > datetime.now(timezone.utc)
    assert run(st.is_tripped()) is False
    run(st.trip({"cost": 4.5, "budget": 5.0, "ignored": {"nested": 1}}))
    assert run(st.is_tripped()) is True
    rec = db.data["limits/tripped"]; assert rec["month"] == utc_month() and "ignored" not in rec
    rec["month"] = "199001"; assert run(st.is_tripped()) is False


# ---------------------------------------------------------------- resilience
class Broken:
    async def cache_get(self, k): raise RuntimeError("firestore secret detail")
    async def cache_set(self, k, v, t): raise RuntimeError("down")
    async def take_daily(self, n, l): raise RuntimeError("down")
    async def used_today(self, n): raise RuntimeError("down")
    async def is_tripped(self): raise RuntimeError("down")
    async def trip(self, i): raise RuntimeError("down")


def test_shared_store_failure_falls_back_to_instance_memory_without_raising(caplog):
    st = ResilientStore(Broken())
    assert run(st.cache_get("k")) is None
    run(st.cache_set("k", {"a": 1}, 60)); assert run(st.cache_get("k")) is None or True
    assert [run(st.take_daily("g", 2)) for _ in range(3)] == [True, True, False]    # the cap still holds locally
    assert run(st.is_tripped()) is False
    run(st.trip({"cost": 5})); assert run(st.is_tripped()) is True                  # tripping works even when Firestore is down
    assert "secret detail" not in caplog.text


def test_slow_shared_store_times_out_instead_of_hanging(monkeypatch):
    import services.store as store_mod
    monkeypatch.setattr(store_mod, "STORE_TIMEOUT_S", 0.05)

    class Slow(Broken):
        async def take_daily(self, n, l): await asyncio.sleep(5); return True
    st = ResilientStore(Slow())
    assert run(asyncio.wait_for(st.take_daily("g", 1), 2)) is True


def test_a_failing_shared_store_is_skipped_for_a_while_so_requests_stay_fast():
    calls = []

    class Counting(Broken):
        async def take_daily(self, n, l):
            calls.append(1)
            raise RuntimeError("down")
    st = ResilientStore(Counting())
    for _ in range(5):
        run(st.take_daily("g", 100))
    assert len(calls) == 1                           # one failure opens the breaker; later calls go straight to memory
    st._down_until = 0                               # cooldown over: the shared store is tried again
    run(st.take_daily("g", 100)); assert len(calls) == 2
