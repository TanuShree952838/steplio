# Decisions

Newest last. Each entry: what, why, what it costs.

1. **Web app with Gemini features, not ADK.** Every AI call is one prompt with a structured reply and no tool use or autonomous action. ADK adds cost and moving parts for nothing.
2. **Python + FastAPI, single Cloud Run service** serving the API and the static UI. Already built and tested; same origin, no CORS.
3. **Region asia-south1 (Mumbai)** for Cloud Run, Firestore, Artifact Registry and the build bucket. The product is India-centric (DPDP). Whether Gemini processing stays in India is unverified: Phase 3 tests the regional Vertex endpoint, including Search grounding.
4. **Anonymous, no accounts, no Firebase Auth.** Streak and progress stay in the browser. Less data held, no consent flow for minors' accounts.
5. **Hard $5/month budget.** Cloud Run scales to zero (`--min-instances 0`; the earlier README value of 1 was wrong for this budget). Firestore free tier. A budget alert does not cap spend, so Phase 3 adds a Firestore daily counter that stops Gemini calls, and Phase 5 connects the budget alert to it.
6. **Vertex AI via service-account identity (ADC), no API key.** Nothing to leak or rotate; paid-tier data terms. Secret Manager is not needed.
7. **Go Deeper is in scope**, with Google Search grounding. It is billed per grounded call, so it has a cache, a per-IP limit and a daily cap.
8. **Three service accounts, no keys, no default compute SA.** Runtime: aiplatform.user, datastore.user, logging.logWriter, errorreporting.writer. Build: artifactregistry.writer, run.developer, logging.logWriter, plus serviceAccountUser on the runtime SA only and objectAdmin on one private bucket. Budget invoker: gets run.invoker on the one service in Phase 5.
9. **BigQuery analytics deferred to Phase 6.** It needs the app to emit structured metadata-only events first; a log sink with nothing to sink only adds risk.
10. **Phase 3 built locally (not yet run against real Vertex or Firestore).** `GEMINI_BACKEND=vertex` uses ADC with no key. `STATE_BACKEND=firestore` holds the shared lesson cache and daily counters. If Firestore fails, the app falls back to per-instance memory and skips the store for 30 s so requests stay fast.
11. **Only short, generic text topics are shared across users** (no photo, no clarification, no digit runs, `@` or URLs). Entries live 24 h under a hash key. The About page discloses this.
12. **Cost breaker.** Every billed Gemini attempt (retries included) counts against `GEMINI_DAILY_LIMIT`. Cache hits are free. A budget alert reaching 90% trips AI calls until next month via `/internal/budget-alert`, which is a 404 unless configured and requires a Google-signed token from one named service account.
13. **Hints, step checks and Prompt Lab turn off hidden reasoning** (`thinking_budget=0`) on 2.5 Flash to cut output cost. Lesson generation keeps it.
14. **Tool layer is MCP-style but not MCP.** Adapters share a manifest shape (`name`, `description`, `inputSchema`) so a real MCP server or OAuth adapter can replace the no-sign-in one. Today nothing is called remotely: the "tool" builds a calendar link or .ics. Enabling a tool by flag without a live adapter stops startup on purpose.
15. **Calendar and Meet text is treated as hostile.** Controls and bidi characters are stripped, text is escaped and folded per RFC 5545, URL parts are percent-encoded, and the browser only opens https links on calendar.google.com. No real Meet link is claimed.
16. **"Include paid" in the Library is OFF by default** and only the user's click turns it on (reverses decision made earlier). The Go Deeper tab's "Courses chip includes paid" checkbox now also starts unticked, so paid never turns on without a click (changed after review).
17. **Scripts are CSP-strict, but not ES modules.** All inline handlers became `data-action` attributes behind an allowlist, and the one inline script moved to `start.js`, so `script-src` no longer allows `'unsafe-inline'`. A full ES-module conversion was not done: it needs explicit imports across ~3,500 lines that share globals, for no further security gain.

