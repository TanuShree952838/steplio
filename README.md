# Steplio — Visual Step-by-Step Learning Sandbox

> Any topic. Any learner. One browser tab. No paywall. No answer spoilers. Powered by Gemini.

**Live demo:** `<CLOUD_RUN_URL>`

---

## The Problem

Existing learning tools break momentum in three ways:

1. **Paywalls mid-session** — BYJU's, Unacademy, and most EdTech platforms gate help precisely when a learner is stuck.
2. **Answer dumps** — ChatGPT pastes the finished code or the complete budget. The learner never reasoned through the step, so they cannot replicate it.
3. **No visual layer** — A wall of text does not map a household budget, a microservices architecture, or the water cycle. AI assistants also guess at ambiguous input instead of asking one clarifying question first.

The gap is sharpest for three underserved groups: **everyday citizens** navigating money and digital safety; **students** who need step-by-step reasoning, not answer keys; and **working tech professionals** (SWEs, PMs, QA, AI engineers, FDEs) who need scenario practice that mirrors real work.

---

## Solution

Steplio takes any topic — a household budget, a whiteboard sketch, a system design question, a PRD draft — and turns it into a **visual, spoiler-free, Socratic mastery loop**:

1. Snap, paste, or pick a preset
2. Ambiguity clarification check (one question, then proceed)
3. Live Mermaid diagram rendered in the browser
4. Three locked progressive milestones — unlock one at a time
5. Per-step Socratic hint (Gemini asks a guiding question, never gives the answer)
6. Teach-back scoring: prove you understood it in one sentence

---

## System Architecture

```mermaid
flowchart TD
    A["User: Text / Image / Preset"] --> B{"Ambiguity\nCheck"}
    B -->|"Clear"| C["/api/analyze"]
    B -->|"Ambiguous"| D["Clarification\nQuestion"]
    D --> E["User Answers"] --> C
    C --> F["Gemini\nStructured JSON output"]
    F --> G["Mermaid Diagram\nRendered in Browser"]
    F --> H["3 Locked\nMilestone Cards"]
    H --> I["Milestone 1 Open"]
    I --> J{"Learner\nAttempts"}
    J --> K["/api/check-step\nVerify or Socratic hint"]
    K --> J
    J --> L["Got It — Unlock Next"]
    L --> M{"All 3\nDone?"}
    M -->|"No"| I
    M -->|"Yes"| N["Teach It Back\nCard"]
    N --> O["/api/teach-back\nScore + misconception radar"]
    O --> P["1-5 Stars\nCelebration State"]
    style F fill:#1a73e8,color:#fff
    style C fill:#1a73e8,color:#fff
    style K fill:#1a73e8,color:#fff
    style O fill:#1a73e8,color:#fff
```

---

## Key Engineering Highlights

| Feature | Implementation |
|---|---|
| **Multimodal ingestion** | Image bytes decoded from base64 and passed as `image/jpeg` part to Gemini Vision |
| **Structured output** | `response_mime_type="application/json"` on analyze and teach-back endpoints |
| **Spoiler-free hints** | Hint prompt explicitly instructs Gemini to ask a Socratic question, never reveal the answer |
| **Mermaid fallback** | `mermaid.render()` errors caught; raw code shown in `<pre>` — demo never crashes |
| **VAPT-hardened backend** | No wildcard CORS, security headers middleware, rate limiting, no `str(e)` in responses, startup secret validation |
| **Scale to zero** | `--min-instances 0` on Cloud Run to fit the $5/month budget (cold start is a few seconds) |
| **Single-service deploy** | FastAPI serves both API and static HTML — no CDN, no separate frontend build |

---

## Project Structure

```
stepcheck/
├── config.py              # Env-driven settings (model, timeouts, retries, limits)
├── schemas.py             # Pydantic v2 request/response contracts (strict in, tolerant out)
├── services/
│   ├── gemini_client.py   # Gemini wrapper: JSON mode, timeout, backoff+jitter, TTL cache
│   ├── prompts.py         # Audience-aware Socratic + Mermaid prompt builders
│   └── mermaid_guard.py   # Parses and re-emits Mermaid in a safe canonical form
├── main.py                # FastAPI app: routes, middleware, health, static serving
├── static/                # Single-page app: index.html shell, partials/, css/, js/ (see Frontend layout; add ?mock=1 for the offline demo)
├── tests/                 # pytest suite (fake Gemini, no network or key needed)
├── requirements.txt       # Pinned runtime deps
├── requirements-dev.txt   # + pytest
├── Dockerfile             # Multi-stage, slim, non-root, honours $PORT
└── .env.example           # Every supported env var, documented
```

---

## Local Setup

```bash
# 1. Clone
git clone https://github.com/TanuShree952838/steplio.git
cd steplio

# 2. Create virtual environment (Python 3.12, matching the Docker image)
python3.12 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

# 3. Install dependencies
pip install -r requirements-dev.txt
pytest -q                         # 50+ tests, no API key needed

# 4. Configure secret
cp .env.example .env
# Edit .env and set GEMINI_API_KEY=your_key_here

# 5. Run
export GEMINI_API_KEY=$(grep GEMINI_API_KEY .env | cut -d= -f2)
uvicorn main:app --reload --port 8080   # set TRUSTED_PROXY_HOPS=0 locally

# 6. Open
open http://localhost:8080
```

---

## Google Cloud Run Deployment

```bash
# Authenticate and set project
gcloud auth login
gcloud config set project YOUR_PROJECT_ID

# Deploy (single command — builds, pushes, and deploys)
gcloud run deploy steplio \
  --source . \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-secrets "GEMINI_API_KEY=gemini-api-key:latest" \
  --memory 512Mi \
  --timeout 120 \
  --min-instances 1 \
  --max-instances 3
```

Store the key once with `gcloud secrets create gemini-api-key --data-file=-` and grant the Cloud Run service account `Secret Accessor`. `--max-instances` matters: the rate limiter, cache and concurrency cap are per instance, so the cap bounds total Gemini spend. The command returns a live `.run.app` URL. `--min-instances 1` eliminates cold-start latency during demos.

---

## API Reference

| Route | Method | Description |
|---|---|---|
| `/` | GET | Serves the single-page frontend |
| `/health` | GET | Returns `{status, timestamp}` — no internals exposed |
| `/api/analyze` | POST | Topic (text and/or image) + `minutes` (5/15/30 → 3/4/5 steps) + `depth` → storyboard steps (`tag`, `icon`, `goal`, `hint`, `drill`) and a sanitized technical diagram |
| `/api/check-step` | POST | Judge a milestone attempt, or with `request_hint: true` return a Socratic hint |
| `/api/teach-back` | POST | Score the final sentence and return the per-step misconception radar |
| `/library`, `/about`, `/history`, `/prompt-lab` | GET | Pages of the single-page app (same `index.html`, so refresh and deep links work) |
| `/api/capabilities` | GET | `{"tts": bool}`: whether server voices are enabled |
| `/api/tts` | POST | Optional server text-to-speech. 404 unless `TTS_PROVIDER` names a registered provider (see `services/tts.py`) |
| `/api/resources` | POST | Go Deeper: 4-6 curated links via Gemini + Google Search grounding; only links on hosts Google Search returned are kept |
| `/api/prompt-lab` | POST | Upgrade a rough idea into a structured "gold" prompt (sections, scores, weaknesses) |

Errors are generic by design: `400` invalid input, `413` too large, `422` content blocked, `429` rate limited, `502/503/504` AI unavailable, bad or slow.

---

## Three Demo Presets

| Preset | Audience | Diagram type |
|---|---|---|
| Household Budget (₹50K/month) | Citizen / Life Skills | Flowchart — income to expense buckets |
| Water Cycle | Student / Science | Sequence diagram — evaporation to collection |
| RAG Pipeline Design | AI Engineer / FDE | Architecture flowchart — query to retrieval to LLM |

---

## Security

- API key loaded from environment variable — never hardcoded or committed
- No wildcard CORS (frontend is same-origin)
- Security headers on every response (X-Frame-Options, CSP, nosniff, Referrer-Policy)
- Server fingerprint stripped (`server` header removed)
- Rate limiting: 30 requests / 60 s / IP, keyed on the proxy-appended (right-most) `X-Forwarded-For` entry so it cannot be spoofed
- Input sanitisation: strict schemas reject HTML and unknown fields (HTTP 400); images are decoded and type-checked by magic bytes; model output is clipped and stripped of markup; Mermaid is re-emitted from a parsed graph (no directives, `click`, or HTML)
- Learner text is fenced as data in prompts; logs never contain prompts, images, or keys
- OpenAPI schema disabled in all environments

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full security notes.

---

## Built At

Gemini 4 Sprints — Google DeepMind & Google Cloud (18 Dec 2026)

**Stack:** Python · FastAPI · Gemini · Mermaid.js · Tailwind CSS · Google Cloud Run


## Go Deeper (grounded resources): cost and safety

- Google Search grounding is **billed per grounded call, on top of tokens** (about $35 per 1,000 beyond a daily free allowance on Gemini 2.5 Flash; verify on the official pricing page before launch). It is the one feature that can break a small budget.
- Guards: the result is cached for 6 h per topic/time/depth/format; a separate per-IP limit (`RESOURCES_RATE_MAX` per `RESOURCES_RATE_WINDOW_S`); a per-instance daily cap (`RESOURCES_DAILY_LIMIT`, cache hits are free); at most `RESOURCES_MAX_RETRIES` retries of a billed call. The cap is per instance, so keep `--max-instances` low.
- Links are never trusted from the model: only https URLs whose host Google Search actually returned are kept; IP literals, credentials, redirects and non-YouTube "videos" are dropped. If nothing is grounded, the API returns an error instead of unverified links.
- Google's Search Suggestions widget is shown in a script-less sandboxed iframe, as the grounding terms require.


## Frontend layout

No build step. The server builds the page once at start-up from `static/index.html` (shell) plus `static/partials/*.html` (one file per screen), so a refresh or deep link is a single document. JavaScript is plain classic scripts sharing one global scope, loaded in dependency order (listed in `index.html`). Layers depend downward only: `core` and `data` know nothing of features; `features` and `views` use them.

```
static/
├── index.html            shell: <head>, script order, @include markers
├── partials/             header, home, status (loading + error), workspace, prompt-lab,
│                         english-coach, baby-speech, library, history, about, footer
├── css/app.css           global styles Tailwind utilities cannot express
└── js/
    ├── core/             infrastructure (actions.js: declarative events, see below)
    │   ├── tailwind-config.js  design tokens      ├── config.js    ?mock=1 flag
    │   ├── errors.js    global error banner       ├── state.js     shared UI state
    │   ├── resilience.js staged progress, Retry   ├── api.js       /api/* contract
    │   └── router.js    History-API routes
    ├── data/             static data only
    │   ├── assets.js (inline SVG)  ├── catalog.js (library)
    │   ├── fallbacks.js (sample lessons for the AI-failure path)
    │   └── mock-scenarios.js (offline demo)
    ├── views/home.js     home controls and nav highlighting
    ├── features/         one file per capability
    │   ├── upload, analyze, storyboard, coach, go-deeper
    │   ├── prompt-lab, english-coach, baby-speech
    │   ├── library ("Include paid" starts off), history (streaks, export/import)
    │   ├── tts (natural voice, player), tools (Calendar/Meet), ui (rail, takeaway, About)
    ├── app.js            shared utilities and first-paint init
    ├── actions-registry.js  maps every data-action name to its function (allowlist)
    └── start.js          starts the router; the last script on the page
```

**No inline scripts or handlers.** Markup uses `data-action="name" data-args='[...]'` (or `data-on-input` / `data-on-change` / `data-on-keydown`); `core/actions.js` runs only names registered in `actions-registry.js`. That is why the Content-Security-Policy has no `'unsafe-inline'` for scripts. To add a control: write the function, register it, use `data-action` in the partial. A test fails if markup uses an unregistered name.

Progress lives in `localStorage` key `stepcheck_history_v1`. There are no accounts. Imported files are treated as untrusted and re-validated field by field.

## Manual test checklist (local)

Run: `GEMINI_API_KEY=<real key> TRUSTED_PROXY_HOPS=0 python -m uvicorn main:app --port 8000`, then open http://127.0.0.1:8000. Add `?mock=1` for the offline demo.

1. **AI failure**: stop the server or use a bad key, press Start. You see staged progress, then "Retry" and "Load Sample Breakdown". The sample works fully offline.
2. **Library**: `/library` (reload it too). "Include paid" is off, so only free lessons show. Change search, category and level: it stays off. Turn it on: paid links appear after the free lessons.
3. **Voice**: English & vocab chip, press Listen. Use pause and 0.85x / 1x / 1.2x in the bottom player.
4. **History**: finish a lesson (sample is fine). The flame count becomes 1. Open `/history`: stats, calendar, the lesson. Leave a lesson half done, then Resume it from `/history` or the home strip. Export, clear, import.
5. **About**: `/about` and the "What's next" footer link.
6. **Prompt Lab with the AI down**: shows an inline error with "Try again" and "Use offline version".
7. **Mobile**: narrow the window to about 360px on every page; nothing should scroll sideways.


## Phase 3: Vertex AI, Firestore and the cost breaker (local)

- Local with an AI Studio key: `GEMINI_API_KEY=... python -m uvicorn main:app`.
- Local with Vertex: `gcloud auth application-default login`, then `GEMINI_BACKEND=vertex GOOGLE_CLOUD_PROJECT=<id> python -m uvicorn main:app`.
- Shared state: `STATE_BACKEND=firestore`. The Firestore emulator is not installed here, so the Firestore adapter is tested against a fake client only.
- `GET /api/capacity` tells the UI whether AI lessons are available. `POST /internal/budget-alert` is off unless `BUDGET_ALERT_AUDIENCE` and `BUDGET_INVOKER_EMAIL` are set.
- All variables are listed in `.env.example`. Run the tests with `pytest tests -q`.

## Tool integrations (MCP-style, no sign-in)

- `tools/base.py` (`BaseToolAdapter`), `tools/registry.py` (`ToolRegistry`), `tools/calendar_tool.py`, `tools/gmeet_tool.py`, `tools/ics.py` (sanitising and .ics building).
- `GET /api/tools` lists manifests (`name`, `description`, `inputSchema`, per-action schemas, `mode`, `configured`, `status`). `POST /api/tools/{tool}/execute` with `{action, params}` returns `{ok, data, mode, error}`. Params are validated against the action's schema (400 on failure, field names only).
- Calendar: a Google Calendar link and an .ics file (10-minute reminder). Meet: an honest `Demo / Not Connected` stub, no link is created. Nothing is stored and nobody is invited.
- `MCP_CALENDAR_ENABLED` / `MCP_GMEET_ENABLED` make the server refuse to start until a live adapter exists. To add one, subclass `BaseToolAdapter`, return `True` from `has_live_adapter()`, and implement `run()`.
- UI: "Schedule Study Session" in the lesson takeaway (defaults to tomorrow 18:00 local time, 15 or 30 min) and a "Connect tools" panel on `/history`. Code: `static/js/features/tools.js`.
