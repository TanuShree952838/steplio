"""Steplio: visual step-by-step learning sandbox.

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
import inspect
import json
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
from fastapi.responses import HTMLResponse, JSONResponse, Response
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
from services import budget as budget_service
from services import mermaid_guard, prompts
from services.store import Store, build_store, is_shareable
from tools.registry import build_registry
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


CACHE_VERSION = "v6"      # bump when prompts or response shapes change so shared entries are not reused


def _key(kind: str, *parts: str) -> str:
    h = hashlib.sha256(f"{CACHE_VERSION}:{kind}".encode())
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
# Logging
# ---------------------------------------------------------------------------

_INCLUDE = re.compile(r"^[ \t]*<!--@include (partials/[a-z0-9-]+\.html)-->[ \t]*$", re.M)


def compose_page(static_dir: Path) -> str:
    """Build the single-page document from static/index.html and the HTML partials it includes.
    Only names matching partials/<slug>.html are accepted, so an include can never read another path."""
    def load(m: re.Match) -> str:
        return (static_dir / m.group(1)).read_text(encoding="utf-8").rstrip("\n")
    return _INCLUDE.sub(load, (static_dir / "index.html").read_text(encoding="utf-8"))


class JsonFormatter(logging.Formatter):
    """One JSON object per line, in the shape Cloud Logging understands. Only whitelisted metadata is
    added (event, route, status, latency); learner text, images and keys are never log fields."""

    def format(self, record: logging.LogRecord) -> str:
        out = {"severity": record.levelname, "message": record.getMessage(), "logger": record.name}
        fields = getattr(record, "fields", None)
        if isinstance(fields, dict):
            out.update({k: v for k, v in fields.items() if isinstance(v, (int, float, bool)) or (isinstance(v, str) and len(v) <= 64)})
        if record.exc_info:
            out["exception"] = record.exc_info[0].__name__ if record.exc_info[0] else "error"   # type only, never the message
        return json.dumps(out, separators=(",", ":"))


def configure_logging(s: Settings) -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter() if s.log_json else logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
    root = logging.getLogger()
    root.handlers[:] = [handler]
    root.setLevel(s.log_level)
    for noisy in ("httpx", "httpcore", "google_genai", "google.auth", "urllib3"):
        logging.getLogger(noisy).setLevel(logging.WARNING)      # request URLs and SDK chatter stay out of the logs


# ---------------------------------------------------------------------------
# App factory
# ---------------------------------------------------------------------------

def create_app(settings: Optional[Settings] = None, gemini: Optional[GeminiClient] = None, tts: Any = None,
               store: Optional[Store] = None, verify_token: Optional[budget_service.VerifyToken] = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        s = settings or get_settings()          # raises if GEMINI_API_KEY is missing
        configure_logging(s)
        app.state.settings = s
        app.state.store = store or build_store(s)
        app.state.gemini = gemini or GeminiClient(s, store=app.state.store)
        app.state.verify_token = verify_token or budget_service.verify_push_token
        app.state.tools = build_registry(s)     # raises at startup if a tool flag asks for a live adapter that does not exist
        app.state.limiter = RateLimiter(s.rate_limit_max, s.rate_limit_window_s)
        app.state.resources_limiter = RateLimiter(s.resources_rate_max, s.resources_rate_window_s)
        app.state.tts = tts or build_tts_provider(s.tts_provider)     # None unless explicitly enabled
        log.info("startup backend=%s model=%s state=%s port=%s", s.gemini_backend, s.gemini_model, s.state_backend, s.port)
        yield

    # No OpenAPI schema or interactive docs in any environment.
    app = FastAPI(title="Steplio", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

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
            "script-src 'self' https://cdn.tailwindcss.com https://cdn.jsdelivr.net; "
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
        ms = int((time.monotonic() - started) * 1000)
        log.info("req id=%s %s %s -> %d %dms", rid, request.method, request.url.path, response.status_code, ms,
                 extra={"fields": {"event": "http", "route": request.url.path, "method": request.method,
                                   "status": response.status_code, "ms": ms, "rid": rid}})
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
            "capacity": (503, "Steplio has reached its AI limit for now. Sample lessons still work. It resets tomorrow."),
            "capacity_resources": (503, "Resource suggestions are at capacity for today. Try again tomorrow."),
        }
        status, detail = table.get(exc.kind, (502, "The AI service is unavailable. Please try again."))
        headers = {"Retry-After": "3600" if exc.kind.startswith("capacity") else "5"} if status == 503 else None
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
    page = compose_page(STATIC_DIR)             # the shell plus its partials, built once at start-up

    async def index():
        return HTMLResponse(page)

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
        if not await request.app.state.store.take_daily("tts", s.tts_daily_limit):
            raise HTTPException(status_code=503, detail="Voice is at capacity for today", headers={"Retry-After": "3600"})
        try:
            extra = {"pitch": req.pitch} if "pitch" in inspect.signature(provider.synthesize).parameters else {}
            audio, content_type = await provider.synthesize(req.text, req.lang, req.speed, **extra)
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

    @app.get("/api/tools")
    async def list_tools(request: Request):
        return {"tools": request.app.state.tools.manifests()}

    @app.post("/api/tools/{tool_name}/execute")
    async def execute_tool(tool_name: str, request: Request):
        s: Settings = request.app.state.settings
        if not request.app.state.limiter.allow(client_ip(request, s.trusted_proxy_hops)):
            raise HTTPException(status_code=429, detail="Too many requests. Please wait.",
                                headers={"Retry-After": str(s.rate_limit_window_s)})
        try:
            body = await request.json()
        except ValueError:
            body = None
        if not isinstance(body, dict):
            return JSONResponse(status_code=400, content={"ok": False, "data": None, "mode": "mock", "error": "Send a JSON object"})
        status, result = request.app.state.tools.execute(tool_name, body.get("action"), body.get("params"))
        return JSONResponse(status_code=status, content=result)

    @app.get("/api/capacity")
    async def capacity(request: Request):
        """Lets the UI say "AI is paused for today" instead of failing on the first click."""
        st, s = request.app.state.store, request.app.state.settings
        if await st.is_tripped():
            return {"available": False}
        return {"available": await st.used_today("gemini") < s.gemini_daily_limit}

    @app.post("/internal/budget-alert", include_in_schema=False)
    async def budget_alert(request: Request):
        s: Settings = request.app.state.settings
        if not s.budget_alert_audience or not s.budget_invoker_email:
            raise HTTPException(status_code=404, detail="Not found")
        auth = request.headers.get("authorization", "")
        token = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
        if not token or not await request.app.state.verify_token(token, s.budget_alert_audience, s.budget_invoker_email):
            log.warning("budget_alert_rejected")
            raise HTTPException(status_code=401, detail="Unauthorized")
        try:
            envelope = await request.json()
        except ValueError:
            envelope = None
        parsed = budget_service.parse_notification(envelope)
        if parsed is None:
            log.warning("budget_alert_unparseable")      # acknowledge anyway: a retry would not fix a malformed message
            return Response(status_code=204)
        cost, budget = parsed
        ratio = cost / budget
        log.warning("budget_alert ratio=%.2f", ratio)
        if ratio >= s.budget_trip_ratio:
            await request.app.state.store.trip({"cost": round(cost, 2), "budget": round(budget, 2)})
            request.app.state.gemini.note_tripped()
            log.error("budget_tripped ratio=%.2f ai_calls_stopped_until_next_month", ratio)
        return Response(status_code=204)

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
        share = is_shareable(req.text, has_image=image is not None, has_clarification=bool(req.clarification))
        return await ai.generate(
            system=system, user=user, image=image, cache_key=key, label="analyze", shared=share,
            parse=lambda raw: assemble_analysis(raw, clarified=bool(req.clarification), max_steps=n_steps),
        )

    @app.post("/api/check-step")
    async def check_step(req: CheckStepRequest, request: Request):
        s, ai = guard(request)
        system, user = prompts.build_check_step(req)
        if req.request_hint:
            hint = await ai.generate(system=system, user=user, parse=schemas.parse_hint, label="hint", light=True)
            return {"hint": hint.hint}
        if not req.attempt:
            raise HTTPException(status_code=400, detail="An attempt is required")
        key = _key("check", schemas.resolve_depth(req.depth, req.audience), req.topic, str(req.milestone_id), req.milestone_goal, req.reference, req.attempt)
        result = await ai.generate(system=system, user=user, parse=schemas.parse_check_step,
                                   cache_key=key, label="check", light=True)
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
        return await ai.generate(system=system, user=user, cache_key=key, label="promptlab", light=True,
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
        system, user = prompts.build_resources(req)
        return await ai.generate_grounded(
            system=system, user=user, cache_key=key, cache_ttl=s.resources_cache_ttl_s,
            max_retries=s.resources_max_retries, label="resources", shared=True,
            budget=("resources", s.resources_daily_limit),
            parse=lambda raw, g: schemas.parse_resources(raw, g, include_paid=req.include_paid,
                                                         preferred_format=req.preferred_format),
        )

    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
    return app


app = create_app()
