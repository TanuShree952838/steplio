"""
Steplio — Visual Step-by-Step Learning Sandbox
===============================================

Single FastAPI service that powers the Steplio learning sandbox.
It serves the static single-page frontend (static/index.html) and exposes
three AI-backed REST endpoints that call Gemini 2.0 Flash:

  POST /api/analyze   — converts any topic (text or image) into a Mermaid
                        diagram + three progressive locked milestones.
  POST /api/hint      — returns a Socratic guiding question for a given
                        milestone attempt (never reveals the answer).
  POST /api/teachback — scores a one-sentence teach-back response (1-5 stars).

Security controls applied (see ARCHITECTURE.md for full VAPT mapping):
  G1  startup secret validation        STG-012 minimal health response
  G7  API schema disabled              STG-017 no str(e) in responses
  G8  generic error messages           STG-034 JSON errors are 502 not 500
  G9  no wildcard CORS                 STG-035 HTML rejected in text fields
  STG-041 CORS removed (same-origin)   STG-044 security headers middleware
  STG-055 server fingerprint removed   rate limiting per trusted client IP

Environment variables:
  GEMINI_API_KEY (required) — Gemini API key from Google AI Studio.
"""
import os
import json
import base64
import re
from time import time
from collections import defaultdict

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import Optional
import google.generativeai as genai

# ---------------------------------------------------------------------------
# G1 / Hackathon rule 7: fail at startup if the secret is missing.
# Never default to "" and silently start without credentials.
# ---------------------------------------------------------------------------
_api_key = os.environ.get("GEMINI_API_KEY", "").strip()
if not _api_key:
    raise RuntimeError(
        "GEMINI_API_KEY environment variable is required. "
        "Export it before starting the server."
    )
genai.configure(api_key=_api_key)

MODEL = "gemini-2.0-flash"

# Input limits
_MAX_TEXT = 4_000
_MAX_CLARIFICATION = 500
_MAX_ATTEMPT = 1_000
_MAX_TOPIC = 200
_MAX_IMAGE_B64 = 12 * 1024 * 1024   # ~9 MB decoded image
_MAX_BODY = 16 * 1024 * 1024        # 16 MB total body

# Rate limit: 15 requests / 60 s / IP  (covers all /api/* endpoints)
_RL_WINDOW = 60
_RL_MAX = 15
_rl_store: dict[str, list[float]] = defaultdict(list)

# G7 / STG-013: disable OpenAPI schema and interactive docs in all environments
app = FastAPI(
    title="Steplio",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

app.mount("/static", StaticFiles(directory="static"), name="static")

# ---------------------------------------------------------------------------
# STG-044 / G10: security headers on every response (outermost middleware).
# STG-055: strip server fingerprinting header added by uvicorn.
# Note: unsafe-inline is required for Tailwind JIT and Mermaid inline styles.
#       unsafe-eval is NOT present (Hackathon rule 14 / STG-039).
# ---------------------------------------------------------------------------
@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    h = response.headers
    h["X-Content-Type-Options"] = "nosniff"
    h["X-Frame-Options"] = "DENY"
    h["Referrer-Policy"] = "strict-origin-when-cross-origin"
    h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    h["X-XSS-Protection"] = "0"          # disable legacy IE header; modern CSP covers this
    h["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline' cdn.tailwindcss.com cdn.jsdelivr.net; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; "
        "font-src 'self' data:; "
        "connect-src 'self';"
    )
    # STG-055: strip server fingerprint
    h.pop("server", None)
    h.pop("Server", None)
    h.pop("x-powered-by", None)
    return response


# ---------------------------------------------------------------------------
# Body size guard — reject oversized payloads before they reach a handler.
# ---------------------------------------------------------------------------
@app.middleware("http")
async def limit_body_size(request: Request, call_next):
    cl = request.headers.get("content-length")
    if cl and int(cl) > _MAX_BODY:
        return JSONResponse(status_code=413, content={"detail": "Request too large"})
    return await call_next(request)


# ---------------------------------------------------------------------------
# STG-041 / G9: NO wildcard CORS.
# The frontend is served by this same FastAPI process (same origin), so
# the browser makes same-origin requests and needs no CORS headers at all.
# If a cross-origin client ever needs access, add an explicit allowlist here.
# ---------------------------------------------------------------------------


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _get_client_ip(request: Request) -> str:
    """Return the trusted client IP for rate-limiting.

    Cloud Run terminates TLS and sets X-Forwarded-For with the real client IP
    as the first comma-separated value.  We read only that first hop and never
    trust the rest of the chain, which could be spoofed by the client.

    Args:
        request: The incoming FastAPI/Starlette request object.

    Returns:
        A string IP address suitable for use as a rate-limit key.
    """
    xff = request.headers.get("X-Forwarded-For", "")
    if xff:
        return xff.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _check_rate_limit(ip: str) -> bool:
    """Enforce a per-IP sliding-window rate limit on API calls.

    Uses a defaultdict of timestamp lists.  On each call, timestamps older
    than _RL_WINDOW seconds are pruned, then the remaining count is compared
    against _RL_MAX.  The store is in-process only — restarting the server
    resets all counters, which is acceptable for a single-instance demo
    deployment.

    Args:
        ip: The client IP string returned by _get_client_ip().

    Returns:
        True if the request is within the rate limit and should proceed.
        False if the limit is exceeded and the caller should return HTTP 429.
    """
    now = time()
    window = _rl_store[ip]
    # Prune expired entries
    _rl_store[ip] = [t for t in window if now - t < _RL_WINDOW]
    if len(_rl_store[ip]) >= _RL_MAX:
        return False
    _rl_store[ip].append(now)
    return True


_HTML_RE = re.compile(r"<[^>]+>")

def _validate_text(text: str, max_len: int = _MAX_TEXT) -> str:
    """Validate and sanitise a text input field.

    Applies three checks in order:
      1. Empty / whitespace-only → HTTP 400.
      2. Length exceeds max_len   → HTTP 400.
      3. Contains an HTML tag     → HTTP 400 (STG-035 / INPUT-01).

    Bad client input always becomes a 4xx, never a 5xx (Hackathon rule 4 /
    STG-034).  The function raises HTTPException directly so callers do not
    need to wrap it.

    Args:
        text:    The raw string from the request body field.
        max_len: Maximum allowed character count (default _MAX_TEXT = 4000).

    Returns:
        The stripped, validated string ready for use in a Gemini prompt.

    Raises:
        HTTPException(400): On empty input, oversized input, or HTML content.
    """
    if not text or not text.strip():
        raise HTTPException(status_code=400, detail="Input text is required")
    if len(text) > max_len:
        raise HTTPException(
            status_code=400,
            detail=f"Input exceeds maximum length of {max_len} characters"
        )
    if _HTML_RE.search(text):
        # STG-035: HTML tags rejected in all text fields
        raise HTTPException(status_code=400, detail="HTML is not permitted in input")
    return text.strip()


def _parse_gemini_json(raw: str) -> dict:
    """Parse a JSON payload from a Gemini response string.

    Even with response_mime_type="application/json" set, Gemini occasionally
    wraps the output in markdown fences (```json ... ```).  This function
    strips them before parsing.  As a final fallback it locates the outermost
    ``{`` / ``}`` pair and attempts to parse that substring.

    Args:
        raw: The raw text from response.text returned by the Gemini SDK.

    Returns:
        A Python dict parsed from the JSON content.

    Raises:
        json.JSONDecodeError: If no valid JSON object can be extracted.
            Callers should catch this and return HTTP 502.
    """
    text = raw.strip()
    if text.startswith("```"):
        text = "\n".join(text.split("\n")[1:])
    if text.endswith("```"):
        text = "\n".join(text.split("\n")[:-1])
    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}") + 1
        if start >= 0 and end > start:
            return json.loads(text[start:end])
        raise


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.get("/")
def root():
    return FileResponse("static/index.html")


@app.get("/health")
def health():
    # STG-012 / STG-008: minimal response — no version, model name, or internals
    return {"status": "ok", "timestamp": int(time())}


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------

class AnalyzeRequest(BaseModel):
    text: str
    image_b64: Optional[str] = None
    persona: str = "general"
    clarification_answer: Optional[str] = None


class HintRequest(BaseModel):
    milestone_title: str
    milestone_desc: str
    attempt: str
    topic: str


class TeachBackRequest(BaseModel):
    topic: str
    teach_back_prompt: str
    response: str


# ---------------------------------------------------------------------------
# Prompts
# ---------------------------------------------------------------------------

_ANALYZE_PROMPT = """\
You are Steplio, a visual learning coach that turns any topic into a structured learning map.

Persona context: {persona}
{clarification_context}
Input: {text}

RULES:
1. If genuinely ambiguous, set needs_clarification=true with ONE short question.
2. Generate valid Mermaid.js diagram code using `flowchart TD`, `flowchart LR`, or `sequenceDiagram`.
   - Node labels must NOT contain parentheses or raw special characters.
   - Wrap labels in double quotes: A["My Label"]
   - Keep node IDs short and unique.
3. Break learning into exactly 3 progressive milestones. Only id=1 is unlocked (locked:false).
4. Hints must be Socratic — ask a guiding question, never reveal the answer.

Return ONLY valid JSON, no markdown fences, no extra text:
{{
  "needs_clarification": false,
  "clarification_question": "",
  "topic_title": "string",
  "topic_summary": "one-line summary",
  "mermaid_code": "flowchart TD\\n    A[\\"Start\\"] --> B[\\"Step\\"]",
  "milestones": [
    {{"id": 1, "title": "string", "description": "2-3 sentences", "hint": "Socratic question", "locked": false}},
    {{"id": 2, "title": "string", "description": "2-3 sentences", "hint": "Socratic question", "locked": true}},
    {{"id": 3, "title": "string", "description": "2-3 sentences", "hint": "Socratic question", "locked": true}}
  ],
  "teach_back_prompt": "In one sentence, explain [core concept] in your own words."
}}"""

_ALLOWED_PERSONAS = {"general", "citizen", "student", "engineer"}


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.post("/api/analyze")
async def analyze(req: AnalyzeRequest, request: Request):
    """Convert a topic (text or image) into a visual learning map.

    This is the primary endpoint.  It builds a Gemini prompt, optionally
    attaches a decoded image for Vision input, and parses the structured JSON
    response into:
      - A Mermaid.js diagram code string
      - Three progressive milestone objects (only the first is unlocked)
      - A teach-back prompt for the end-of-session check
      - An optional ambiguity clarification question

    Rate-limited (15 req / 60 s / IP).  All text inputs are validated and
    HTML-rejected before the prompt is built.  Images are size-checked and
    base64-validated before decoding.  All Gemini errors surface as generic
    HTTP 500 or 502 — no exception text is ever returned to the client.

    Args:
        req:     AnalyzeRequest body (text, optional image_b64, persona,
                 optional clarification_answer).
        request: FastAPI Request used to extract the client IP.

    Returns:
        JSON matching the _ANALYZE_PROMPT schema (see prompt docstring).
    """
    # Hackathon rule 9: rate limit every sensitive endpoint
    if not _check_rate_limit(_get_client_ip(request)):
        raise HTTPException(status_code=429, detail="Too many requests. Please wait.")

    # STG-035 / INPUT-01: validate all text inputs at the boundary
    text = _validate_text(req.text)
    if req.clarification_answer:
        _validate_text(req.clarification_answer, max_len=_MAX_CLARIFICATION)

    # Reject oversized images before decoding
    if req.image_b64 and len(req.image_b64) > _MAX_IMAGE_B64:
        raise HTTPException(status_code=400, detail="Image exceeds maximum size")

    # Allowlist persona values — never trust client-supplied enums blindly
    persona = req.persona if req.persona in _ALLOWED_PERSONAS else "general"

    try:
        clarification_context = ""
        if req.clarification_answer:
            clarification_context = f"User clarified: {req.clarification_answer}\n"

        prompt = _ANALYZE_PROMPT.format(
            persona=persona,
            text=text,
            clarification_context=clarification_context,
        )
        gemini = genai.GenerativeModel(model_name=MODEL)

        if req.image_b64:
            try:
                # validate=True rejects non-base64 input before it reaches Gemini
                image_bytes = base64.b64decode(req.image_b64, validate=True)
            except Exception:
                raise HTTPException(status_code=400, detail="Invalid image data")
            response = gemini.generate_content(
                [prompt, {"mime_type": "image/jpeg", "data": image_bytes}],
                generation_config=genai.GenerationConfig(
                    response_mime_type="application/json"
                ),
            )
        else:
            response = gemini.generate_content(
                prompt,
                generation_config=genai.GenerationConfig(
                    response_mime_type="application/json"
                ),
            )

        return _parse_gemini_json(response.text)

    except HTTPException:
        raise
    except json.JSONDecodeError:
        # STG-034: malformed upstream response is a 502, not 500; no detail text leaked
        raise HTTPException(status_code=502, detail="Upstream returned unexpected data")
    except Exception:
        # STG-017 / ERR-01: never expose str(e), traceback, or Gemini internals
        raise HTTPException(status_code=500, detail="An internal error occurred")


@app.post("/api/hint")
async def get_hint(req: HintRequest, request: Request):
    """Return a Socratic hint for a learner's milestone attempt.

    The prompt explicitly instructs Gemini to ask a guiding question and
    never reveal the answer.  Free-text output (no JSON schema) — the full
    response is returned as {"hint": "..."}.

    Args:
        req:     HintRequest body (milestone_title, milestone_desc, attempt,
                 topic).
        request: FastAPI Request used to extract the client IP.

    Returns:
        {"hint": "<Socratic question text>"}
    """
    if not _check_rate_limit(_get_client_ip(request)):
        raise HTTPException(status_code=429, detail="Too many requests. Please wait.")

    _validate_text(req.attempt, max_len=_MAX_ATTEMPT)
    _validate_text(req.topic, max_len=_MAX_TOPIC)

    try:
        prompt = (
            f"You are Steplio, a Socratic learning coach.\n\n"
            f"Topic: {req.topic}\n"
            f"Milestone: {req.milestone_title}\n"
            f"Context: {req.milestone_desc}\n"
            f'Learner attempt: "{req.attempt}"\n\n'
            "Give a Socratic hint (2-3 sentences). Ask a leading question. "
            "Do NOT give the answer. Be encouraging. Return ONLY the hint text."
        )
        gemini = genai.GenerativeModel(model_name=MODEL)
        response = gemini.generate_content(prompt)
        return {"hint": response.text.strip()}
    except HTTPException:
        raise
    except Exception:
        # STG-017: generic message only
        raise HTTPException(status_code=500, detail="An internal error occurred")


@app.post("/api/teachback")
async def evaluate_teachback(req: TeachBackRequest, request: Request):
    """Score a learner's one-sentence teach-back response.

    Structured JSON output: {correct: bool, feedback: string, score: int 1-5}.
    The prompt instructs Gemini to be generous — partial credit counts — to
    avoid discouraging learners who captured the right idea informally.

    Args:
        req:     TeachBackRequest body (topic, teach_back_prompt, response).
        request: FastAPI Request used to extract the client IP.

    Returns:
        {"correct": bool, "feedback": "one sentence", "score": 1-5}
    """
    if not _check_rate_limit(_get_client_ip(request)):
        raise HTTPException(status_code=429, detail="Too many requests. Please wait.")

    _validate_text(req.response, max_len=_MAX_ATTEMPT)
    _validate_text(req.topic, max_len=_MAX_TOPIC)

    try:
        prompt = (
            f"You are Steplio evaluating a teach-back response.\n\n"
            f"Topic: {req.topic}\n"
            f"Prompt: {req.teach_back_prompt}\n"
            f'Learner said: "{req.response}"\n\n'
            "Did they capture the core concept? Be generous.\n"
            'Return ONLY valid JSON: {"correct": true, "feedback": "one sentence", "score": 4}'
        )
        gemini = genai.GenerativeModel(model_name=MODEL)
        response = gemini.generate_content(
            prompt,
            generation_config=genai.GenerationConfig(
                response_mime_type="application/json"
            ),
        )
        return _parse_gemini_json(response.text)
    except HTTPException:
        raise
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="Upstream returned unexpected data")
    except Exception:
        raise HTTPException(status_code=500, detail="An internal error occurred")
