# Steplio — Architecture Notes

## Service topology

Single-process, single-container. One FastAPI application serves both the REST API
(`/api/*`) and the static single-page frontend (`/`). There is no separate frontend
build step, no database, and no message queue.

```
Browser
  |
  | HTTPS (Cloud Run public endpoint)
  v
FastAPI / Uvicorn  (port 8080)
  |-- GET  /                  → static/index.html
  |-- GET  /health            → {status, timestamp}
  |-- POST /api/analyze       → Gemini 2.0 Flash (structured JSON + optional Vision)
  |-- POST /api/hint          → Gemini 2.0 Flash (free-text Socratic hint)
  |-- POST /api/teachback     → Gemini 2.0 Flash (structured JSON score)
  |
  | google-generativeai SDK (HTTPS)
  v
Gemini API (gemini-2.0-flash)
```

## Prompt and schema design

### /api/analyze

The prompt asks Gemini to return a single JSON object with five top-level keys:

| Key | Type | Purpose |
|---|---|---|
| `needs_clarification` | bool | True if the input is genuinely ambiguous |
| `clarification_question` | string | One short question to surface before building |
| `topic_title` / `topic_summary` | string | Display text |
| `mermaid_code` | string | Valid Mermaid.js diagram code |
| `milestones` | array[3] | Progressive steps; only id=1 has locked:false |
| `teach_back_prompt` | string | One-sentence summary challenge |

`response_mime_type="application/json"` is set in the generation config to enforce
structured output. The backend also strips markdown fences (`_parse_gemini_json`)
as a belt-and-suspenders fallback.

Milestone hints are intentionally NOT included in the analyze response — they are
fetched lazily via `/api/hint` only when the learner asks. This reduces initial
latency and enforces the Socratic loop (learner must try first).

### /api/hint

Free-text prompt. The learner's attempt is included; Gemini is instructed to ask a
guiding question, not reveal the answer. No JSON schema — the full response text
is returned as `{"hint": "..."}`.

### /api/teachback

Structured output. Returns `{correct: bool, feedback: string, score: int}`. The
prompt includes the topic, the original teach-back prompt, and the learner's
response. Scoring is intentionally generous to avoid discouraging learners on
correct-but-informal answers.

## Failure modes and fallbacks

| Failure | Behaviour |
|---|---|
| Gemini returns malformed JSON | `_parse_gemini_json` tries to extract JSON boundaries; on final failure returns HTTP 502 with generic message |
| Mermaid code fails to render | Frontend catches the error, renders raw code in a `<pre>` block — demo never crashes visibly |
| GEMINI_API_KEY missing at startup | `RuntimeError` raised before the first request is ever accepted |
| Input contains HTML tags | `_validate_text` returns HTTP 400 before the prompt is built |
| Oversized body or image | Middleware returns HTTP 413 / HTTP 400 before reaching a handler |
| Rate limit exceeded | Sliding-window counter returns HTTP 429 |

## Security controls summary

See Section 7 of the build plan doc for the full VAPT mapping. Key controls:

- **No CORS**: frontend is same-origin; `CORSMiddleware` removed entirely
- **Security headers middleware**: X-Frame-Options, nosniff, CSP, Referrer-Policy on every response
- **Server fingerprint removed**: middleware strips `server` / `x-powered-by`; `--no-server-header` in Dockerfile
- **No API schema**: `docs_url=None`, `redoc_url=None`, `openapi_url=None`
- **Startup secret validation**: `RuntimeError` if `GEMINI_API_KEY` is empty
- **Generic error messages**: `str(e)` is never used in HTTP responses

## Cloud Run configuration notes

- `--min-instances 1` during demo prevents cold-start latency in front of judges
- `--timeout 60` matches the longest expected Gemini call (~8 s typical, 20 s worst case)
- `--memory 512Mi` is sufficient; the app holds no state in memory beyond the rate-limit window
- The API key is passed as a Cloud Run environment variable, never baked into the container image
- `python:3.12-slim` base image keeps the layer size small and the attack surface minimal
