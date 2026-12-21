<div align="center">

# 🪜 Steplio

**Bite-sized visual learning with spoiler-free checks. Free-first, guest-only, zero sign-up.**

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Vanilla JS](https://img.shields.io/badge/Vanilla_JS-no_build_step-F7DF1E?logo=javascript&logoColor=black)
![Gemini](https://img.shields.io/badge/Gemini-3.1_Flash--Lite-4285F4?logo=googlegemini&logoColor=white)
![Strict CSP](https://img.shields.io/badge/CSP-no_unsafe--inline_scripts-2e7d32)
![Guest first](https://img.shields.io/badge/Guest--first-no_accounts-6a1b9a)
![Budget](https://img.shields.io/badge/Budget-%240%E2%80%93%245%2Fmonth-orange)
![Tests](https://img.shields.io/badge/tests-269_passing-brightgreen)

[Overview](#overview) · [How it works](#how-it-works) · [Architecture](#architecture) · [Features](#features) · [Quick start](#quick-start) · [Docs](#docs)

### ▶ Watch the demo (about 80 seconds)

[![Steplio demo video](media/steplio-cover.png)](https://www.youtube.com/watch?v=grYHX3bBPEc)

[Watch on YouTube](https://www.youtube.com/watch?v=grYHX3bBPEc)

</div>

---

## Overview

| Problem | Steplio's answer |
|---|---|
| Help is paywalled when you are stuck | Free-first library, no sign-up, "Include paid" is **off** |
| AI dumps the answer | Teach first, then a check; three hint tiers; no spoilers up front |
| Walls of text | Short article, story strip or SVG diagram, one idea per step |

---

## How it works

Every step teaches **before** it asks. The model picks one of two modes per step.

```mermaid
flowchart LR
    subgraph A["Mode A: teach_first"]
        direction LR
        A1["Mini-article<br/>100-150 words"] --> A2["Story / SVG diagram"] --> A3["I've read this:<br/>test me"] --> A4["Feedback<br/>+ 3 hints"] --> A5["Rule: theory<br/>vs practice"]
    end
    subgraph B["Mode B: scenario_star"]
        direction LR
        B1["Real-world<br/>situation"] --> B2["Pick an action<br/>(or type)"] --> B3["What happened<br/>and why"] --> B4["Rule: theory<br/>vs practice"] --> B5["Short read<br/>+ takeaway"]
    end
    A5 --> Z["Summary, streak,<br/>Calendar / .ics"]
    B5 --> Z
    classDef n fill:#eef4ff,stroke:#1a73e8,color:#0b2a5b
    classDef s fill:#f6efff,stroke:#8e24aa,color:#3b0a52
    class A1,A2,A3,A4,A5 n
    class B1,B2,B3,B4,B5 s
```

**Skip any check:** "Skip check & show explanation" reveals the rule and theory vs practice; the step is marked *for review*.

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser (vanilla JS, no build)"]
        direction TB
        R["core/router.js"]
        API["core/api.js<br/>retry + timeout"]
        RES["core/resilience.js<br/>progress + error screen"]
        ACT["core/actions.js<br/>+ actions-registry.js"]
        FEAT["features/: lesson, story,<br/>tts, history, tools"]
        LS[("localStorage<br/>guest history")]
        FEAT --> LS
    end
    subgraph Server["FastAPI (main.py)"]
        direction TB
        MW["Middleware: CSP, body limit,<br/>rate limit, request id"]
        RT["/api/analyze, /check-step,<br/>/teach-back, /prompt-lab, /resources"]
        TL["/api/tools"]
        TT["/api/tts (optional)"]
        BG["Budget guard + daily caps<br/>+ cache (CACHE_VERSION v6)"]
        MW --> RT --> BG
    end
    subgraph Google["Google Cloud"]
        G["Gemini (AI Studio key<br/>or Vertex AI via ADC)"]
        F[("Firestore<br/>memory fallback")]
    end
    API <-->|JSON over HTTPS| MW
    BG <--> G
    BG <--> F
    classDef g fill:#e8f0fe,stroke:#1a73e8
    class G,F g
```

---

## Features

| Feature | What it does | Where it lives | Status |
|---|---|---|---|
| Resilient AI | 100 s timeout, 1 retry, server cache, sample-lesson fallback | `core/api.js`, `core/resilience.js`, `main.py` | ✅ Local; real Gemini not yet run |
| Teach-first and STAR scenarios | Article or situation first, then check; 3-tier hints; skip allowed | `features/lesson.js`, `schemas.py` | ✅ Headless Chrome |
| Story mode | 3-frame story from a fixed 15-scene SVG allowlist | `features/story.js`, `SCENE_KEYS` | ✅ |
| Voice and tone | Indian English / Hindi / Global voices; Calm, Friendly, Quick | `features/tts.js` | ✅ Real Indian/Hindi voices unverified |
| Free-first library | `/library`, "Include paid" off by default, never auto-on | `features/library.js`, `data/catalog.js` | ✅ |
| Guest history | Streaks, resume, JSON export/import at `/history` | `features/history.js` | ✅ |
| Tool registry | Calendar link and `.ics`, Meet demo stub (MCP-style) | `tools/`, `features/tools.js` | ✅ No live adapter |
| Strict CSP | `script-src` without `'unsafe-inline'`; `data-action` events | `main.py`, `core/actions.js` | ✅ |

---

## Request and resilience flow

```mermaid
sequenceDiagram
    autonumber
    participant U as Learner
    participant C as api.js
    participant S as Server
    participant G as Gemini
    participant F as fallbacks.js
    U->>C: Start lesson
    C->>S: POST /api/analyze (timeout 100 s)
    S->>G: Generate (45 s per attempt)
    G--xS: slow or 5xx
    S--xC: 502 / 504 or no answer
    Note over C: retryable: wait 600 ms, try once more
    C->>S: POST /api/analyze (retry)
    alt answer was cached meanwhile
        S-->>C: cache hit (free)
        C-->>U: Lesson
    else still failing
        C-->>U: Error with Retry
        U->>F: Load Sample Breakdown
        F-->>U: Offline sample lesson
    end
```

400, 429 and 503 are **never** retried. More: [`docs/ARCHITECTURE_FLOW.md`](docs/ARCHITECTURE_FLOW.md).

---

## Quick start

```bash
git clone https://github.com/TanuShree952838/steplio.git && cd steplio
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt

# Offline demo, no key: open http://localhost:8000/?mock=1
GEMINI_API_KEY=placeholder TRUSTED_PROXY_HOPS=0 uvicorn main:app --port 8000

# Live mode (AI Studio key)
cp .env.example .env            # set GEMINI_API_KEY, never commit .env
export GEMINI_API_KEY=your_key TRUSTED_PROXY_HOPS=0
uvicorn main:app --reload --port 8000

# Tests (fake Gemini, no key; browser tests need Chrome and skip without it)
pytest -q                       # 269 passed
```

---

## Project structure

```
steplio/
├── main.py              # FastAPI app: routes, middleware, CSP, cache, budget guard
├── config.py            # Env-driven settings
├── schemas.py           # Pydantic contracts (strict in, tolerant out)
├── services/            # gemini_client, prompts, budget, store, tts, mermaid_guard
├── tools/               # MCP-style registry: calendar, meet stub, .ics builder
├── static/
│   ├── index.html       # shell; partials/ = one file per screen
│   ├── css/app.css
│   └── js/
│       ├── core/        # router, api, resilience, actions, state
│       ├── data/        # fallbacks.js, mock-scenarios.js, catalog.js, assets.js
│       ├── features/    # lesson, story, tts, history, library, tools, ...
│       ├── actions-registry.js   # allowlist of data-action names
│       └── start.js
├── tests/               # pytest + headless Chrome (tests/e2e/)
├── docs/ARCHITECTURE_FLOW.md
├── infra/setup.sh       # Phase 2 bootstrap (written, not yet run)
└── Dockerfile           # multi-stage, non-root, honours $PORT
```

---

<details>
<summary><b>Environment variables</b></summary>

All are documented in [`.env.example`](.env.example). The ones you will touch:

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | none | Local AI Studio key (not needed on Vertex) |
| `GEMINI_BACKEND` | key-based | `vertex` uses the Cloud Run service account (ADC) |
| `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION` | none | Vertex project and region |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Model name |
| `GEMINI_TIMEOUT_S`, `GEMINI_MAX_RETRIES` | 45, 2 | Per-attempt timeout; retries after the first |
| `GEMINI_MAX_OUTPUT_TOKENS` | 10240 | Lesson reply size |
| `GEMINI_DAILY_LIMIT` | 100 | Billed Gemini calls per UTC day |
| `RESOURCES_DAILY_LIMIT` | 200 | Grounded Go Deeper calls per day |
| `STATE_BACKEND` | `memory` | `firestore` shares cache and caps across instances |
| `BUDGET_ALERT_AUDIENCE`, `BUDGET_INVOKER_EMAIL` | none | Enable `/internal/budget-alert` |
| `MCP_CALENDAR_ENABLED`, `MCP_GMEET_ENABLED` | off | Setting `1` **stops startup** (no live adapter yet) |
| `TTS_PROVIDER` | none | Optional server voice; empty means browser voices |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_S` | 30, 60 | Requests per IP per window |
| `TRUSTED_PROXY_HOPS` | 1 | `0` locally, `1` on Cloud Run |

</details>

<details>
<summary><b>Manual test checklist</b></summary>

Run the app, then add `?mock=1` for the offline demo.

1. **Teach first:** every step opens with a short read or a situation, never a bare question.
2. **Wrong answer:** amber explanation, "common mistake" box, next hint tier opens.
3. **Skip:** "Skip check & show explanation" shows the rule and theory vs practice.
4. **AI failure:** stop the server or use a bad key; staged progress, Retry, Load Sample.
5. **Library:** "Include paid" is off; change filters, it stays off.
6. **Voice:** pick Indian English or Hindi and a tone in the player.
7. **History:** finish a lesson; flame shows 1; `/history` lists it; export, clear, import.
8. **Mobile:** about 360 px wide, nothing scrolls sideways.

</details>

<details>
<summary><b>Cloud Run and the $5/month budget</b></summary>

| Guardrail | Setting |
|---|---|
| Scale to zero | `--min-instances 0` (cold start of a few seconds) |
| Region | `asia-south1` (Mumbai) |
| Instance cap | Small `--max-instances`; rate limit and cache are per instance |
| Keyless Gemini | Vertex AI via the runtime service account; no key in code or env |
| Spend stop | `GEMINI_DAILY_LIMIT` plus a budget alert that trips AI calls at 90% |
| Least privilege | Three service accounts, no keys, never the default compute account |

Nothing is deployed yet. `infra/setup.sh` is written but has not been run.

</details>

<details>
<summary><b>API routes</b></summary>

| Route | Method | Purpose |
|---|---|---|
| `/health` | GET | Status and time only |
| `/api/analyze` | POST | Topic to lesson (steps, story frames, AI plan) |
| `/api/check-step` | POST | Judge an attempt, or return a hint |
| `/api/teach-back` | POST | Score the final sentence |
| `/api/prompt-lab` | POST | Upgrade a rough idea into a structured prompt |
| `/api/resources` | POST | Go Deeper: grounded links (host-checked) |
| `/api/tools`, `/api/tools/{tool}/execute` | GET, POST | Tool manifests and actions |
| `/api/capabilities`, `/api/capacity` | GET | Voice available? AI available? |
| `/api/tts` | POST | Optional server voice (404 unless configured) |

Errors are generic by design: `400` input, `413` size, `422` blocked, `429` rate, `502/503/504` AI.

</details>

---

## Docs

[`docs/ARCHITECTURE_FLOW.md`](docs/ARCHITECTURE_FLOW.md) (how each module works, edge cases) · [`DECISIONS.md`](DECISIONS.md) (decision table) · [`ARCHITECTURE.md`](ARCHITECTURE.md) (security checklist)

<div align="center">

<sub>Developed by <a href="https://www.linkedin.com/in/tanushree--sharma/">Tanushree Sharma</a></sub>

</div>

## License, third-party code and AI use

- **License:** [Apache 2.0](LICENSE), an OSI-approved licence that allows commercial use and includes a patent grant.
- **Third-party components and attributions:** see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **AI use:** lessons and answer checks are generated by Gemini on Vertex AI. This README, the docs and parts of the code were
  written with an AI coding assistant and reviewed by the author. The sample lessons are original work.
- **No competition data, no external datasets, no personal data collected.** The app is guest-only; history stays in the
  browser.
- **Not affiliated with Google.** Gemini, Google Cloud and Google Calendar are trademarks of Google LLC.
