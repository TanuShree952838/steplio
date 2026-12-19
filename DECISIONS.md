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
