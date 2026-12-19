# Decisions

Newest last. Back to the [README](README.md).

| # | Decision | Choice | Why | Trade-off |
|---|---|---|---|---|
| 1 | AI approach | Plain web app calling Gemini, not ADK | Every call is one prompt with a structured reply; no autonomy needed | No agent framework to lean on |
| 2 | Stack | Python + FastAPI, one Cloud Run service serving API and UI | Already built; same origin, so no CORS | API and UI deploy and scale together |
| 3 | Region | `asia-south1` (Mumbai) | India-centric product (DPDP) | Gemini processing in India is unverified until tested on Vertex |
| 4 | Accounts | None: anonymous, history in the browser | Less data held; no consent flow for minors | Clearing the browser loses history; sync comes later |
| 5 | Budget | Hard $5/month, `--min-instances 0`, Firestore free tier | Fits the budget | Cold starts; an alert alone does not cap spend, so the app has its own breaker |
| 6 | Gemini auth | Vertex AI through the service account (ADC), no key | Nothing to leak or rotate | Local dev still uses an AI Studio key |
| 7 | Go Deeper | In scope, with Google Search grounding | Real links beat invented ones | Billed per grounded call, so cached, per-IP limited, daily capped |
| 8 | Service accounts | Three, no keys, never the default compute account | Least privilege | More setup (`infra/setup.sh`) |
| 9 | Analytics | BigQuery deferred to the Operate phase | Needs metadata-only events first | No usage data yet |
| 10 | Shared state | Firestore for cache and daily counters; memory fallback | Shared caps across instances; app survives a Firestore outage | Fallback is per instance; untested against real Firestore |
| 11 | What is shared | Only short generic text topics, 24 h, hashed key | Privacy by default | Fewer cache hits |
| 12 | Cost breaker | Every billed attempt counts toward `GEMINI_DAILY_LIMIT`; 90% budget alert trips AI | Stops runaway spend | Users see "paused" until the next day or month |
| 13 | Light AI calls | Hints, checks, Prompt Lab use `thinking_budget=0` | Cheaper output | Slightly less reasoning on those calls |
| 14 | Tool layer | MCP-style manifests, not real MCP; calendar link/`.ics`, Meet stub | Swappable for a live adapter later | Nothing is called remotely today; enabling a flag without an adapter stops startup |
| 15 | Calendar text | Treated as hostile: strip, escape, fold, encode; https calendar links only | Blocks injection into `.ics` and URLs | No real Meet link is claimed |
| 16 | Paid content | "Include paid" OFF by default in Library and Go Deeper; only a click turns it on | Free-first promise | Fewer results by default |
| 17 | CSP | No inline scripts; `data-action` plus an allow-list registry | `script-src` without `'unsafe-inline'` | Scripts stay classic (not ES modules); `style-src` keeps `'unsafe-inline'` for Tailwind CDN |
| 18 | Teach first | Hints, article, check and rule written once with the lesson | A hint click costs no AI call | Longer lesson reply: 10,240 output tokens, 45 s per attempt, 100 s client limit |
| 19 | Reveal allowed | "Show answer" and "Skip check" are always available | Never trap a learner | Step is flagged for review, not clean mastery |
| 20 | AI plan | A design summary, labelled as such, not a reasoning log | Honest transparency | A thin plan is dropped silently |
| 21 | Story | One 3-frame story per lesson; model names a scene from 15 keys, the browser draws it | No markup from the model; shorter reply | Less variety than per-step art |
| 22 | Voice | Grouped browser voices plus three tones; `/api/tts` gets pitch and language | Works with no server cost | Real Indian/Hindi voices depend on the device |
| 23 | Two step modes | `teach_first` (article, check) and `scenario_star` (situation, choice, rule) | Reading first, deciding second; fits both concepts and judgement calls | Bigger schema; invalid blocks are dropped or demoted rather than failing the lesson |
| 24 | Cache version | `CACHE_VERSION = v6`, and the check-step cache key includes the model answer | Old shapes are never served | Every bump empties the shared cache |
| 25 | Offline demo | `?mock=1` and `fallbacks.js` carry full teach-first content for all samples | Demo works with no key or network | Sample text must be kept in step with the schema |
