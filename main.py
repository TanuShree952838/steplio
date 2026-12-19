"""stepcheck.dev: visual step-by-step learning sandbox.

One FastAPI service on ``$PORT`` that serves both the REST API (``/api/*``) and
the static single-page frontend, so there is no CORS and nothing else to deploy.

  POST /api/analyze     topic (text and/or image) -> storyboard steps + diagram
  POST /api/check-step  verify a milestone attempt, or return a Socratic hint
  POST /api/teach-back  score the final sentence + per-step misconception radar
  POST /api/resources   curated "Go Deeper" links via Google Search grounding
  POST /api/prompt-lab  upgrade a rough idea into a structured "gold" prompt

The service is stateless. Session state lives in the browser; the only server
memory is a small TTL cache and the rate-limit counters.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import logging
import re
import time
import uuid
from collections import defaultdict
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

import schemas
from config import Settings, get_settings
from schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    CheckStepRequest,
    PromptLabRequest,
    ResourcesRequest,
    TeachBackRequest,
    TTSRequest,
)
from services import mermaid_guard, prompts
from services.tts import build_provider as build_tts_provider
from services.gemini_client import GeminiClient, UpstreamError

log = logging.getLogger("stepcheck")

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------

class RateLimiter:
    """Sliding-window limiter keyed by client IP (in-process, per instance)."""

    def __init__(self, max_requests: int, window_s: int):
        self._max, self._window = max_requests, window_s
        self._hits: dict[str, list[float]] = defaultdict(list)
        self._last_sweep = time.monotonic()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        if now - self._last_sweep > self._window:  # drop idle keys so memory stays bounded
            self._hits = defaultdict(list, {
                k: v for k, v in self._hits.items() if v and now - v[-1] < self._window
            })
            self._last_sweep = now
        recent = [t for t in self._hits[key] if now - t < self._window]
        if len(recent) >= self._max:
            self._hits[key] = recent
            return False
        recent.append(now)
        self._hits[key] = recent
        return True


class DailyCounter:
    """Per-instance cap on billed calls per UTC day: a cost circuit breaker, not an accounting tool."""

    def __init__(self, limit: int, clock=time.time):
        self._limit, self._clock = limit, clock
        self._day, self._used = self._today(), 0

    def _today(self) -> int:
        return int(self._clock() // 86_400)

    def take(self) -> bool:
        if self._today() != self._day:
            self._day, self._used = self._today(), 0
        if self._used >= self._limit:
            return False
        self._used += 1
        return True


def client_ip(request: Request, trusted_hops: int) -> str:
    """Best-effort client IP behind ``trusted_hops`` proxies.

    Each proxy appends the address it saw to X-Forwarded-For, so the entries we
    can trust are the *rightmost* ones. Reading the left-most value would let any
    caller rotate fake IPs to dodge the rate limit.
    """
    xff = request.headers.get("x-forwarded-for", "")
    parts = [p.strip() for p in xff.split(",") if p.strip()]
    if trusted_hops > 0 and len(parts) >= trusted_hops:
        return parts[-trusted_hops]
    return request.client.host if request.client else "unknown"


_IMAGE_MAGIC = (
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"\xff\xd8\xff", "image/jpeg"),
)


def decode_image(b64: str, max_bytes: int) -> tuple[bytes, str]:
    """Strictly decode base64 and identify the format from its magic bytes."""
    try:
        data = base64.b64decode(b64, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=400, detail="Invalid image data") from None
    if not data or len(data) > max_bytes:
        raise HTTPException(status_code=400, detail="Image exceeds maximum size")
    for magic, mime in _IMAGE_MAGIC:
        if data.startswith(magic):
            return data, mime
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return data, "image/webp"
    raise HTTPException(status_code=400, detail="Unsupported image format")


def _key(kind: str, *parts: str) -> str:
    h = hashlib.sha256(kind.encode())
    for p in parts:
        h.update(b"\x00")
        h.update(p.encode())
    return h.hexdigest()


def assemble_analysis(raw, *, clarified: bool, max_steps: int) -> AnalyzeResponse:
    """Validate the model's storyboard and make the diagram + node ownership safe."""
    if not isinstance(raw, dict):
        raise ValueError("model output is not a JSON object")
    if isinstance(raw.get("steps"), list):
        raw = {**raw, "steps": raw["steps"][:max_steps]}   # never show more than the learner asked for
    resp = AnalyzeResponse.model_validate(raw)

    guarded = mermaid_guard.sanitize_mermaid(resp.mermaid_code)
    if guarded.fell_back:
        guarded = mermaid_guard.fallback_flowchart(resp.topic_title, [s.title for s in resp.steps])
    resp.mermaid_code = guarded.code

    owned = mermaid_guard.reconcile_node_ids(
        guarded.node_ids, guarded.labels, [s.node_ids for s in resp.steps]
    )
    for step, ids in zip(resp.steps, owned):
        step.node_ids = ids
    if clarified:
        resp.clarity_check = None
    return resp


# ---------------------------------------------------------------------------
# App factory
# ---------------------------------------------------------------------------

def create_app(settings: Optional[Settings] = None, gemini: Optional[GeminiClient] = None, tts: Any = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        s = settings or get_settings()          # raises if GEMINI_API_KEY is missing
        logging.basicConfig(level=s.log_level, format="%(asctime)s %(levelname)s %(name)s %(message)s")
        app.state.settings = s
        app.state.gemini = gemini or GeminiClient(s)
        app.state.limiter = RateLimiter(s.rate_limit_max, s.rate_limit_window_s)
        app.state.resources_limiter = RateLimiter(s.resources_rate_max, s.resources_rate_window_s)
        app.state.resources_budget = DailyCounter(s.resources_daily_limit)
        app.state.tts = tts or build_tts_provider(s.tts_provider)     # None unless explicitly enabled
        app.state.tts_budget = DailyCounter(s.tts_daily_limit)
        log.info("startup model=%s port=%s", s.gemini_model, s.port)
        yield

    # No OpenAPI schema or interactive docs in any environment.
    app = FastAPI(title="stepcheck", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

    # ---- middleware (last added = outermost) -----------------------------
    @app.middleware("http")
    async def limit_body_size(request: Request, call_next):
        cl = request.headers.get("content-length")
        if cl and cl.isdigit() and int(cl) > request.app.state.settings.max_body_bytes:
            return JSONResponse(status_code=413, content={"detail": "Request too large"})
        return await call_next(request)

    @app.middleware("http")
    async def request_log_and_headers(request: Request, call_next):
        rid = uuid.uuid4().hex[:12]
        started = time.monotonic()
        response = await call_next(request)
        h = response.headers
        h["X-Request-ID"] = rid
        h["X-Content-Type-Options"] = "nosniff"
        h["X-Frame-Options"] = "DENY"
        h["Referrer-Policy"] = "strict-origin-when-cross-origin"
        h["Permissions-Policy"] = "camera=(), microphone=(self), geolocation=()"
        h["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline' https://cdn.tailwindcss.com https://cdn.jsdelivr.net; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' data: https://fonts.gstatic.com; "
            "img-src 'self' data: blob:; "
            "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
        )
        if request.headers.get("x-forwarded-proto") == "https":   # Cloud Run terminates TLS
            h["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        if request.url.path.startswith("/api/"):
            h["Cache-Control"] = "no-store"
        for name in ("server", "x-powered-by"):
            if name in h:
                del h[name]
        log.info("req id=%s %s %s -> %d %dms", rid, request.method, request.url.path,
                 response.status_code, (time.monotonic() - started) * 1000)
        return response

    # ---- error mapping: generic messages only ----------------------------
    @app.exception_handler(RequestValidationError)
    async def on_validation_error(request: Request, exc: RequestValidationError):
        fields = sorted({str(e["loc"][-1]) for e in exc.errors() if e.get("loc")})
        return JSONResponse(status_code=400, content={"detail": "Invalid request", "fields": fields})

    @app.exception_handler(UpstreamError)
    async def on_upstream_error(request: Request, exc: UpstreamError):
        table = {
            "timeout": (504, "The AI took too long to respond. Please try again."),
            "rate_limited": (503, "The AI service is busy. Please try again shortly."),
            "blocked": (422, "That content could not be processed. Try rephrasing."),
            "bad_output": (502, "The AI returned an unusable answer. Please try again."),
            "misconfigured": (503, "The AI service is not set up correctly on this server."),
        }
        status, detail = table.get(exc.kind, (502, "The AI service is unavailable. Please try again."))
        headers = {"Retry-After": "5"} if status == 503 else None
        return JSONResponse(status_code=status, content={"detail": detail}, headers=headers)

    @app.exception_handler(Exception)
    async def on_unexpected(request: Request, exc: Exception):
        log.exception("unhandled error path=%s", request.url.path)
        return JSONResponse(status_code=500, content={"detail": "An internal error occurred"})

    # ---- shared per-request guard ----------------------------------------
    def guard(request: Request) -> tuple[Settings, GeminiClient]:
        s: Settings = request.app.state.settings
        if not request.app.state.limiter.allow(client_ip(request, s.trusted_proxy_hops)):
            raise HTTPException(status_code=429, detail="Too many requests. Please wait.",
                                headers={"Retry-After": str(s.rate_limit_window_s)})
        return s, request.app.state.gemini

    # ---- routes -----------------------------------------------------------
    # The single-page app owns these paths; serving index.html makes refresh and deep links work.
    async def index():
        return FileResponse(STATIC_DIR / "index.html", media_type="text/html")

    for _path in ("/", "/library", "/about", "/history", "/prompt-lab"):
        app.add_api_route(_path, index, methods=["GET"], include_in_schema=False)

    @app.get("/api/capabilities")
    async def capabilities(request: Request):
        return {"tts": request.app.state.tts is not None}

    @app.post("/api/tts")
    async def tts_route(req: TTSRequest, request: Request):
        provider = request.app.state.tts
        if provider is None:
            raise HTTPException(status_code=404, detail="Server text-to-speech is not enabled")
        s, _ = guard(request)
        if len(req.text) > s.tts_max_chars:
            raise HTTPException(status_code=400, detail="Text is too long to read aloud")
        if not request.app.state.tts_budget.take():
            raise HTTPException(status_code=503, detail="Voice is at capacity for today", headers={"Retry-After": "3600"})
        try:
            audio, content_type = await provider.synthesize(req.text, req.lang, req.speed)
        except Exception:
            log.exception("tts_failed")
            raise HTTPException(status_code=502, detail="Voice is unavailable right now")
        if not isinstance(audio, (bytes, bytearray)) or not str(content_type).startswith("audio/"):
            log.error("tts_bad_provider_output")      # never serve provider text/html from our origin
            raise HTTPException(status_code=502, detail="Voice is unavailable right now")
        return Response(content=bytes(audio), media_type=content_type)

    @app.get("/health")
    async def health():
        return {"status": "ok", "timestamp": int(time.time())}

    @app.post("/api/analyze")
    async def analyze(req: AnalyzeRequest, request: Request):
        s, ai = guard(request)
        if len(req.text) > s.max_text_chars:
            raise HTTPException(status_code=400, detail="Input too long")
        image = decode_image(req.image_b64, s.max_image_bytes) if req.image_b64 else None
        system, user = prompts.build_analyze(req, has_image=image is not None)
        depth = schemas.resolve_depth(req.depth, req.audience)
        n_steps = schemas.step_count(req.minutes)
        key = _key("analyze", depth, str(n_steps), req.text, req.clarification or "",
                   hashlib.sha256(image[0]).hexdigest() if image else "")
        return await ai.generate(
            system=system, user=user, image=image, cache_key=key, label="analyze",
            parse=lambda raw: assemble_analysis(raw, clarified=bool(req.clarification), max_steps=n_steps),
        )

    @app.post("/api/check-step")
    async def check_step(req: CheckStepRequest, request: Request):
        s, ai = guard(request)
        system, user = prompts.build_check_step(req)
        if req.request_hint:
            hint = await ai.generate(system=system, user=user, parse=schemas.parse_hint, label="hint")
            return {"hint": hint.hint}
        if not req.attempt:
            raise HTTPException(status_code=400, detail="An attempt is required")
        key = _key("check", schemas.resolve_depth(req.depth, req.audience), req.topic, str(req.milestone_id), req.milestone_goal, req.attempt)
        result = await ai.generate(system=system, user=user, parse=schemas.parse_check_step,
                                   cache_key=key, label="check")
        return result.model_dump(exclude={"hint"}, exclude_none=True)

    @app.post("/api/teach-back")
    async def teach_back(req: TeachBackRequest, request: Request):
        s, ai = guard(request)
        ids = [m.id for m in req.milestones]
        system, user = prompts.build_teach_back(req)
        key = _key("teach", schemas.resolve_depth(req.depth, req.audience), req.topic, req.response,
                   ",".join(f"{m.id}:{m.title}" for m in req.milestones))
        return await ai.generate(
            system=system, user=user, cache_key=key, label="teachback",
            parse=lambda raw: schemas.parse_teach_back(raw, ids),
        )

    @app.post("/api/prompt-lab")
    async def prompt_lab(req: PromptLabRequest, request: Request):
        s, ai = guard(request)
        system, user = prompts.build_prompt_lab(req)
        key = _key("lab", req.idea, req.role, req.depth, req.format, req.tone, "|".join(req.guardrails))
        return await ai.generate(system=system, user=user, cache_key=key, label="promptlab",
                                 parse=lambda raw: schemas.parse_prompt_lab(raw, req.idea))

    @app.post("/api/resources")
    async def resources(req: ResourcesRequest, request: Request):
        s, ai = guard(request)
        # Grounded calls are billed, so they get their own, much stricter, limits.
        if not request.app.state.resources_limiter.allow(client_ip(request, s.trusted_proxy_hops)):
            raise HTTPException(status_code=429, detail="Too many resource searches. Please wait a few minutes.",
                                headers={"Retry-After": str(s.resources_rate_window_s)})
        depth = schemas.resolve_depth(req.depth_level, req.audience)
        bucket = 5 if req.duration_minutes <= 5 else 30 if req.duration_minutes >= 30 else 15
        key = _key("res", depth, str(bucket), " ".join(req.topic.lower().split()),
                   req.preferred_format, str(req.include_paid))
        if not ai.is_cached(key) and not request.app.state.resources_budget.take():
            raise HTTPException(status_code=503, detail="Resource suggestions are at capacity for today. Try again tomorrow.",
                                headers={"Retry-After": "3600"})
        system, user = prompts.build_resources(req)
        return await ai.generate_grounded(
            system=system, user=user, cache_key=key, cache_ttl=s.resources_cache_ttl_s,
            max_retries=s.resources_max_retries, label="resources",
            parse=lambda raw, g: schemas.parse_resources(raw, g, include_paid=req.include_paid,
                                                         preferred_format=req.preferred_format),
        )

    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
    return app


app = create_app()
