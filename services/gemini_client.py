"""Thin, resilient wrapper around the Gemini API (google-genai SDK).

Responsibilities
  * one place that talks to Gemini (easy to fake in tests)
  * JSON-mode output, parsed and validated by a caller-supplied ``parse``
  * per-attempt timeout, exponential backoff with jitter on transient errors
  * bounded concurrency so a burst cannot exhaust the instance
  * tiny in-memory TTL/LRU cache for idempotent repeats

It never logs prompts, image bytes, or the API key. Errors surface as
``UpstreamError`` with a coarse ``kind``; the HTTP layer maps that to a generic
message so no upstream detail ever reaches a client.
"""
from __future__ import annotations

import asyncio
import json
import logging
import random
import time
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any, Callable, Generic, Optional, TypeVar

import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from config import Settings
from services.store import MemoryStore, Store

log = logging.getLogger("stepcheck.gemini")

T = TypeVar("T")

def _is_auth_problem(exc: Exception, code: Any) -> bool:
    """Missing, invalid or unauthorised credentials. Google reports an invalid key as HTTP 400."""
    if code in (401, 403):
        return True
    text = (str(getattr(exc, "message", "")) + " " + str(getattr(exc, "status", ""))).lower()
    return code == 400 and ("api key" in text or "api_key_invalid" in text)


_RETRYABLE_HTTP = {408, 425, 429, 500, 502, 503, 504}


@dataclass
class GroundingInfo:
    """What Google Search actually returned for a grounded call."""
    domains: set[str] = field(default_factory=set)       # hosts of the pages Gemini read
    queries: list[str] = field(default_factory=list)
    suggestions_html: str = ""                           # Google's required "Search Suggestions" widget


def _extract_grounding(response: Any) -> GroundingInfo:
    info = GroundingInfo()
    candidates = getattr(response, "candidates", None) or []
    meta = getattr(candidates[0], "grounding_metadata", None) if candidates else None
    if meta is None:
        return info
    for chunk in getattr(meta, "grounding_chunks", None) or []:
        web = getattr(chunk, "web", None)
        host = (getattr(web, "domain", None) or getattr(web, "title", None) or "").strip().lower()
        if host and "." in host:
            info.domains.add(host.removeprefix("www."))
    info.queries = [str(q)[:200] for q in (getattr(meta, "web_search_queries", None) or [])][:8]
    entry = getattr(meta, "search_entry_point", None)
    html = getattr(entry, "rendered_content", None) or ""
    info.suggestions_html = html[:20_000] if isinstance(html, str) else ""
    return info


class UpstreamError(Exception):
    """A Gemini failure, reduced to a kind the HTTP layer can map safely."""

    def __init__(self, kind: str):
        super().__init__(kind)
        self.kind = kind  # timeout | rate_limited | unavailable | bad_output | blocked


class TTLCache(Generic[T]):
    """Small LRU cache whose entries expire after ``ttl`` seconds."""

    def __init__(self, ttl: float, max_entries: int, clock: Callable[[], float] = time.monotonic):
        self._ttl, self._max, self._clock = ttl, max_entries, clock
        self._data: "OrderedDict[str, tuple[float, T]]" = OrderedDict()

    def get(self, key: str) -> Optional[T]:
        item = self._data.get(key)
        if item is None:
            return None
        expires, value = item
        if expires < self._clock():
            del self._data[key]
            return None
        self._data.move_to_end(key)
        return value

    def set(self, key: str, value: T, ttl: float | None = None) -> None:
        ttl = self._ttl if ttl is None else ttl
        if ttl <= 0 or self._max <= 0:
            return
        self._data[key] = (self._clock() + ttl, value)
        self._data.move_to_end(key)
        while len(self._data) > self._max:
            self._data.popitem(last=False)

    def __len__(self) -> int:
        return len(self._data)


def _strip_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        text = "\n".join(text.split("\n")[1:])
    if text.endswith("```"):
        text = "\n".join(text.split("\n")[:-1])
    return text.strip()


def parse_json_object(raw: str) -> Any:
    """Parse JSON even if the model wrapped it in fences or chatter."""
    text = _strip_fences(raw)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}") + 1
        if start >= 0 and end > start:
            return json.loads(text[start:end])
        raise


def make_sdk_client(settings: Settings) -> Any:
    """Vertex AI with the runtime service account (no key), or an AI Studio key for local development."""
    http = types.HttpOptions(timeout=int(settings.gemini_timeout_s * 1000))
    if settings.gemini_backend == "vertex":
        return genai.Client(vertexai=True, project=settings.gcp_project, location=settings.gcp_location, http_options=http)
    return genai.Client(api_key=settings.gemini_api_key, http_options=http)


class GeminiClient:
    def __init__(self, settings: Settings, client: Any | None = None, store: Store | None = None):
        self._s = settings
        self._client = client or make_sdk_client(settings)
        self._store: Store = store or MemoryStore()
        self._sem: asyncio.Semaphore | None = None  # created lazily, inside the running loop
        self._cache: TTLCache[Any] = TTLCache(settings.cache_ttl_s, settings.cache_max_entries)
        self._tripped_until = 0.0                   # cached "budget tripped" answer, re-checked every 30 s
        self._tripped = False

    # -- public ------------------------------------------------------------
    async def generate(
        self,
        *,
        system: str,
        user: str,
        parse: Callable[[Any], T],
        image: tuple[bytes, str] | None = None,
        cache_key: str | None = None,
        shared: bool = False,
        light: bool = False,
        label: str = "call",
    ) -> T:
        """Call Gemini in JSON mode and return ``parse(json)``.

        ``shared`` also keeps the model's reply in the shared store (only for generic topics, see
        ``store.is_shareable``). ``light`` turns off hidden reasoning for simple judgements.

        ``parse`` must raise ``ValueError`` (``pydantic.ValidationError`` is one)
        for unusable output; that counts as a failed attempt and is retried.
        """
        contents: list[Any] = [user]
        if image:
            contents.append(types.Part.from_bytes(data=image[0], mime_type=image[1]))
        config = types.GenerateContentConfig(
            system_instruction=system,
            response_mime_type="application/json",
            temperature=self._s.gemini_temperature,
            max_output_tokens=self._s.gemini_max_output_tokens,
            **self._light_config(light),
        )

        def finish(response: Any) -> tuple[T, dict]:
            result, raw = self._extract(response, parse)
            return result, {"raw": raw}

        return await self._run(config, contents, finish, cache_key=cache_key, label=label, shared=shared,
                               rebuild=lambda snap: parse(snap["raw"]))

    async def generate_grounded(
        self,
        *,
        system: str,
        user: str,
        parse: Callable[[Any, GroundingInfo], T],
        cache_key: str | None = None,
        cache_ttl: float | None = None,
        max_retries: int | None = None,
        shared: bool = False,
        budget: tuple[str, int] | None = None,
        label: str = "grounded",
    ) -> T:
        """Call Gemini with Google Search grounding and return ``parse(json, grounding)``.

        The Gemini API does not allow JSON mode together with search tools, so the reply is
        requested as JSON in the prompt and parsed leniently. Each grounded call is billed,
        so callers pass a small ``max_retries`` and a long ``cache_ttl``.
        """
        config = types.GenerateContentConfig(
            system_instruction=system,
            tools=[types.Tool(google_search=types.GoogleSearch())],
            temperature=self._s.gemini_temperature,
            max_output_tokens=self._s.gemini_max_output_tokens,
        )

        def finish(response: Any) -> tuple[T, dict]:
            g = _extract_grounding(response)
            result, raw = self._extract(response, lambda data: parse(data, g))
            return result, {"raw": raw, "g": {"domains": sorted(g.domains), "queries": g.queries, "html": g.suggestions_html}}

        def rebuild(snap: dict) -> T:
            g = snap["g"]
            return parse(snap["raw"], GroundingInfo(domains=set(g["domains"]), queries=list(g["queries"]), suggestions_html=g["html"]))

        return await self._run(config, [user], finish, cache_key=cache_key, cache_ttl=cache_ttl, max_retries=max_retries,
                               label=label, shared=shared, rebuild=rebuild, budget=budget)

    def _light_config(self, light: bool) -> dict:
        """Gemini 2.5 Flash bills hidden reasoning as output. Simple judgements do not need it."""
        b = self._s.gemini_light_thinking_budget
        if light and b >= 0 and "2.5" in self._s.gemini_model and "pro" not in self._s.gemini_model:
            return {"thinking_config": types.ThinkingConfig(thinking_budget=b)}
        return {}

    def note_tripped(self) -> None:
        """Called on the instance that received the budget alert, so it stops at once (others catch up within 30 s)."""
        self._tripped, self._tripped_until = True, time.monotonic() + 30

    async def _admit(self, budget: tuple[str, int] | None) -> None:
        """The cost circuit breaker: refuse the call when the budget alert tripped or a daily cap is reached."""
        now = time.monotonic()
        if now >= self._tripped_until:
            self._tripped, self._tripped_until = await self._store.is_tripped(), now + 30
        if self._tripped:
            raise UpstreamError("capacity")
        if budget and not await self._store.take_daily(budget[0], budget[1]):
            raise UpstreamError("capacity_" + budget[0])
        if not await self._store.take_daily("gemini", self._s.gemini_daily_limit):
            raise UpstreamError("capacity")

    # -- shared call loop ----------------------------------------------------
    async def _run(
        self,
        config: Any,
        contents: list[Any],
        finish: Callable[[Any], T],
        *,
        cache_key: str | None,
        label: str,
        cache_ttl: float | None = None,
        max_retries: int | None = None,
        shared: bool = False,
        rebuild: Callable[[dict], T] | None = None,
        budget: tuple[str, int] | None = None,
    ) -> T:
        if cache_key:
            hit = self._cache.get(cache_key)
            if hit is not None:
                log.info("gemini_cache_hit label=%s level=1", label)
                return hit.model_copy(deep=True) if hasattr(hit, "model_copy") else hit
            if shared and rebuild:
                snap = await self._store.cache_get(cache_key)
                if snap is not None:
                    try:
                        result = rebuild(snap)
                    except Exception:                      # stale shape after a deploy: treat as a miss
                        log.info("gemini_cache_stale label=%s", label)
                    else:
                        log.info("gemini_cache_hit label=%s level=2", label)
                        self._cache.set(cache_key, result, cache_ttl)
                        return result.model_copy(deep=True) if hasattr(result, "model_copy") else result

        admitted_budget = budget

        last_kind = "unavailable"
        last_code: Any = None
        retries = self._s.gemini_max_retries if max_retries is None else max_retries
        attempts = retries + 1
        for attempt in range(1, attempts + 1):
            await self._admit(admitted_budget)       # raises UpstreamError("capacity...") outside the retry handling
            admitted_budget = None                   # the per-feature cap counts requests; the global cap counts every billed attempt
            started = time.monotonic()
            try:
                async with self._semaphore():
                    response = await asyncio.wait_for(
                        self._client.aio.models.generate_content(
                            model=self._s.gemini_model, contents=contents, config=config
                        ),
                        timeout=self._s.gemini_timeout_s + 2,
                    )
                result, snapshot = finish(response)
                log.info("gemini_ok label=%s attempt=%d ms=%d", label, attempt,
                         (time.monotonic() - started) * 1000)
                if cache_key:
                    self._cache.set(cache_key, result, cache_ttl)
                    if shared and rebuild:
                        await self._store.cache_set(cache_key, snapshot, self._s.shared_cache_ttl_s)
                return result
            except UpstreamError as exc:
                last_kind = exc.kind
                retryable = exc.kind in ("bad_output", "timeout", "rate_limited", "unavailable")
            except (asyncio.TimeoutError, httpx.TimeoutException):
                last_kind, retryable = "timeout", True
            except genai_errors.APIError as exc:
                code = getattr(exc, "code", None)
                last_code = code
                if _is_auth_problem(exc, code):
                    last_kind, retryable = "misconfigured", False      # a bad or missing key will not fix itself
                else:
                    last_kind = "rate_limited" if code == 429 else "unavailable"
                    retryable = code in _RETRYABLE_HTTP
            except httpx.TransportError:
                last_kind, retryable = "unavailable", True
            except Exception:  # SDK surprises must not leak
                log.exception("gemini_unexpected label=%s", label)
                last_kind, retryable = "unavailable", False

            log.warning("gemini_fail label=%s attempt=%d/%d kind=%s code=%s ms=%d", label, attempt,
                        attempts, last_kind, last_code, (time.monotonic() - started) * 1000)
            if not retryable or attempt == attempts:
                break
            await asyncio.sleep(self._backoff(attempt))
        raise UpstreamError(last_kind)

    # -- internals ---------------------------------------------------------
    def _semaphore(self) -> asyncio.Semaphore:
        if self._sem is None:
            self._sem = asyncio.Semaphore(self._s.gemini_max_concurrency)
        return self._sem

    def _backoff(self, attempt: int) -> float:
        base = min(self._s.gemini_backoff_max_s, self._s.gemini_backoff_base_s * 2 ** (attempt - 1))
        return base * (0.5 + random.random() / 2)  # jitter: 50-100% of base

    @staticmethod
    def _extract(response: Any, parse: Callable[[Any], T]) -> tuple[T, Any]:
        feedback = getattr(response, "prompt_feedback", None)
        if feedback is not None and getattr(feedback, "block_reason", None):
            raise UpstreamError("blocked")
        try:
            text = response.text
        except Exception:
            text = None
        if not text:
            candidates = getattr(response, "candidates", None) or []
            reason = str(getattr(candidates[0], "finish_reason", "")) if candidates else ""
            raise UpstreamError("blocked" if "SAFETY" in reason or "PROHIBITED" in reason else "bad_output")
        try:
            data = parse_json_object(text)
            return parse(data), data
        except (ValueError, TypeError, KeyError):  # JSONDecodeError and ValidationError are ValueErrors
            raise UpstreamError("bad_output") from None
