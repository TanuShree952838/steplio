# stepcheck.dev: Architecture Notes

## Service topology

One stateless FastAPI service serves the REST API (`/api/*`) and the static
frontend (`/`) on `$PORT`. No database, cache cluster, or queue.

```
Browser ── HTTPS ──> Cloud Run: FastAPI / Uvicorn
                       |-- GET  /               static/index.html
                       |-- GET  /health         {status, timestamp}
                       |-- POST /api/analyze    map + milestones
                       |-- POST /api/check-step verify attempt | Socratic hint
                       |-- POST /api/teach-back score + misconception radar
                       |-- POST /api/prompt-lab rough idea -> structured gold prompt
                       v
                     services/gemini_client.py ──> Gemini API (google-genai SDK)
```

## Modules

| Module | Responsibility |
|---|---|
| `config.py` | All settings from env vars; validated; API key checked at startup (fail fast) |
| `schemas.py` | Strict request models; tolerant response models that coerce and clip model output |
| `services/prompts.py` | System and user prompts per audience; learner text fenced as untrusted data |
| `services/gemini_client.py` | JSON-mode call, per-attempt timeout, retries with exponential backoff + jitter, concurrency cap, TTL/LRU cache |
| `services/mermaid_guard.py` | Parses the flowchart subset and re-emits it canonically; deterministic fallback diagram |
| `main.py` | Routes, middleware (headers, body limit, request id), rate limiter, error mapping |

## Request flow (`/api/analyze`)

1. Validate body (strict schema; HTML and unknown fields rejected) and rate-limit by client IP.
2. If an image is present: strict base64 decode, size cap, format by magic bytes (PNG/JPEG/WebP).
3. Build audience-aware prompts; call Gemini in JSON mode (cached by request hash).
4. `AnalyzeResponse` validates and cleans the reply (3-5 steps from `minutes`, tag/icon allowlists, one-correct drills, no markup).
5. `mermaid_guard` sanitizes the diagram; if unusable, a chain diagram is built from the milestone titles.
   `reconcile_node_ids` guarantees each non-overview node belongs to exactly one step; the Flowchart tab uses it to lock fogged nodes and tint reviewed ones.

## Prompt Lab (`/api/prompt-lab`)

The learner's idea is fenced as data and the model is told to *improve* it, never to execute it. Sections are
allowlisted (ROLE, TASK, CONTEXT, CONSTRAINTS, OUTPUT FORMAT, EXAMPLES), re-ordered canonically, and the
`gold_prompt` text is assembled server-side from them. Scores are clamped and the gold score is never below the original.

## Failure handling

| Failure | Behaviour |
|---|---|
| Gemini 429 / 5xx / timeout / transport error | Retried with backoff + jitter (default 2 retries), then 503 / 502 / 504 |
| Gemini 4xx other than 429 | Not retried; generic 502 |
| Malformed JSON or schema mismatch | Counted as a failed attempt and retried; then 502 |
| Safety block | 422 "could not be processed", not retried |
| Diagram unusable | Deterministic fallback flowchart; the request still succeeds |
| Bad micro-drill or clarity block | Dropped; the map still loads |
| `GEMINI_API_KEY` missing | App refuses to start |
| Oversized body / bad image / HTML | 413 / 400 before any Gemini call |
| Rate limit | 429 with `Retry-After` |

No error response contains upstream text, tracebacks, or the caller's input.

## Security notes

- Secrets only from env (Secret Manager on Cloud Run); never logged. Prompts and images are never logged either.
- Prompt injection: learner text is wrapped in `<learner_input>` fences with angle brackets removed, and the system prompt declares it data.
- Mermaid is regenerated from a parsed graph: no `%%{init}%%`, `click`, `style`, HTML, or quote breakouts.
- Rate-limit key is the right-most trusted `X-Forwarded-For` hop (`TRUSTED_PROXY_HOPS`, default 1 for Cloud Run).
- Same-origin only (no CORS). CSP allows only self, the Tailwind/Mermaid CDNs, and Google Fonts; no `unsafe-eval`.
- No OpenAPI schema or docs routes. `--no-server-header` strips the uvicorn fingerprint.

## Known limits

- Rate limiter, cache and Gemini concurrency cap are per instance (stateless by design).
- Fog-of-war needs a flowchart; the prompt demands one and the fallback guarantees one.
- Retries add latency in the worst case: up to `(retries + 1) x timeout` plus backoff. Keep Cloud Run `--timeout` above that.

## Security status against the VAPT rulebook (section 13 of the eNACH summary)

Verified on 18 Dec 2026 against the pinned Python 3.12 set. "N/A" means the app is anonymous by design.

| Rule | Status | Evidence |
|---|---|---|
| Deny by default / tenant from token / negative auth tests | N/A | No accounts or stored data. Every `/api` route is anonymous by design; abuse is bounded by rate limit, input caps and a Gemini concurrency cap |
| Server-owned fields, one state transition | N/A | No server-side state |
| Validate once at the boundary, reject unknown keys, bad input is 400 | Met | `extra="forbid"` request models; tests assert 400 and no input echo |
| Explicit response fields, mask PII | Met | Pydantic response models; nothing is stored or logged from the learner |
| One error handler, fixed messages, no `str(e)`, DEBUG off | Met | Handlers in `main.py`; tests assert no upstream text or traceback leaks; grep finds no `str(e)` |
| Secrets from env, no defaults, fail at startup | Met | `Settings.from_env()`; startup test; `.env` git-ignored; no keys in tree or history |
| Fixed middleware order | Met | Body limit, then headers/request id; rate limit per route guard |
| Rate-limit anonymous endpoints on a trusted IP, fail closed | Met, with a caveat | Right-most `X-Forwarded-For` hop; in-memory so it cannot fail open, but it is per instance, hence `--max-instances 3` |
| Short-lived JWTs, service secrets, webhooks | N/A | None exist |
| No docs, admin, health detail or debug routes | Met | Docs/OpenAPI off (404); `/health` returns status and time only |
| Exact-origin CORS, HttpOnly cookies | Met | Same-origin, no CORS, no cookies |
| CSP with nonce, no `unsafe-inline` / `unsafe-eval` | **Partly** | No `unsafe-eval`. `unsafe-inline` remains for scripts and styles |
| Audit privileged actions | N/A | No privileged actions |
| Flags that open behaviour ignored outside local dev | Met | None server-side (`?mock=1` only swaps the browser to built-in demo data) |
| CI gates: secret scan, dependency audit, lint, image scan | **Partly** | `pip-audit` clean on the pinned set; manual secret grep clean. No CI pipeline, gitleaks, hadolint or trivy run yet |

Open items: (1) a nonce-based CSP needs the inline script and every `onclick=` moved to a static file with event
delegation, plus Tailwind compiled at build time instead of the Play CDN; (2) wire `pip-audit`, a secret scanner
and an image scan into CI; (3) guardrail G19 (no emoji or decorative Unicode) is violated by the deliberate emoji in
the UI; it is not part of section 13, so it is left as a product decision.
