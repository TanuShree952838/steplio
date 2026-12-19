#!/usr/bin/env bash
# Bootstrap the Google Cloud resources for stepcheck. Safe to re-run: every step checks first.
#
#   PROJECT_ID=my-project BILLING_ACCOUNT=XXXXXX-XXXXXX-XXXXXX ./infra/setup.sh
#   DRY_RUN=1 PROJECT_ID=my-project ./infra/setup.sh      # print what would run, change nothing
#
# Creates: APIs, Artifact Registry repo, 3 least-privilege service accounts, a Firestore
# database with TTL, a build-source bucket, a budget-alert Pub/Sub topic and a $5 budget.
# Never creates keys, never touches the default compute service account, never grants Owner/Editor.
set -euo pipefail

: "${PROJECT_ID:?Set PROJECT_ID}"
REGION="${REGION:-asia-south1}"
BUDGET_USD="${BUDGET_USD:-5}"
BILLING_ACCOUNT="${BILLING_ACCOUNT:-}"
DRY_RUN="${DRY_RUN:-0}"
APP="stepcheck"

RUN_SA="${APP}-run"            # identity of the Cloud Run service
BUILD_SA="${APP}-build"        # identity of Cloud Build
BUDGET_SA="${APP}-budget"      # identity Pub/Sub uses to call the budget-alert endpoint
RUN_SA_EMAIL="${RUN_SA}@${PROJECT_ID}.iam.gserviceaccount.com"
BUILD_SA_EMAIL="${BUILD_SA}@${PROJECT_ID}.iam.gserviceaccount.com"
BUDGET_SA_EMAIL="${BUDGET_SA}@${PROJECT_ID}.iam.gserviceaccount.com"
SRC_BUCKET="${PROJECT_ID}-${APP}-build-src"
TOPIC="${APP}-budget-alerts"

say() { printf '\n== %s\n' "$*"; }

# Every gcloud call is scoped to the project and non-interactive.
g() {
  if [ "$DRY_RUN" = "1" ]; then printf 'DRY-RUN: gcloud %s --project=%s --quiet\n' "$*" "$PROJECT_ID"; return 0; fi
  CLOUDSDK_METRICS_REQUEST_ATTRIBUTION="agent-skills/1.0 (skill:gcloud)" gcloud "$@" --project="$PROJECT_ID" --quiet
}
# Read-only existence checks (always quiet). In a dry run nothing "exists", so everything is listed.
exists() {
  [ "$DRY_RUN" = "1" ] && return 1
  CLOUDSDK_METRICS_REQUEST_ATTRIBUTION="agent-skills/1.0 (skill:gcloud)" gcloud "$@" --project="$PROJECT_ID" --quiet >/dev/null 2>&1
}

bind_project() {  # service-account email, role
  g projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:$1" --role="$2" --condition=None >/dev/null \
    || return 1
  echo "   ${DRY_RUN/1/[dry-run] }$2 -> $1" | sed 's/ 0\(roles\)/ \1/'
}

# ---------------------------------------------------------------------------
say "Preflight"
if [ "$DRY_RUN" != "1" ]; then
  command -v gcloud >/dev/null || { echo "gcloud is not installed"; exit 1; }
  acct="$(gcloud config get-value account 2>/dev/null || true)"
  [ -n "$acct" ] || { echo "Run: gcloud auth login"; exit 1; }
  gcloud projects describe "$PROJECT_ID" >/dev/null 2>&1 || { echo "Project $PROJECT_ID not found or no access"; exit 1; }
  billing="$(gcloud billing projects describe "$PROJECT_ID" --format='value(billingEnabled)' 2>/dev/null || true)"
  [ "$billing" = "True" ] || { echo "Billing is not enabled on $PROJECT_ID. Link a billing account first."; exit 1; }
  echo "account=$acct project=$PROJECT_ID region=$REGION"
fi

# ---------------------------------------------------------------------------
say "Enable APIs"
g services enable \
  run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  firestore.googleapis.com aiplatform.googleapis.com pubsub.googleapis.com \
  iam.googleapis.com logging.googleapis.com monitoring.googleapis.com \
  clouderrorreporting.googleapis.com billingbudgets.googleapis.com storage.googleapis.com

# ---------------------------------------------------------------------------
say "Artifact Registry repository ($REGION)"
if exists artifacts repositories describe "$APP" --location="$REGION"; then echo "exists"; else
  g artifacts repositories create "$APP" --repository-format=docker --location="$REGION" \
    --description="stepcheck container images"
fi

# ---------------------------------------------------------------------------
say "Service accounts (no keys are ever created)"
for pair in "$RUN_SA|stepcheck Cloud Run runtime" "$BUILD_SA|stepcheck Cloud Build" "$BUDGET_SA|stepcheck budget-alert invoker"; do
  name="${pair%%|*}"; label="${pair#*|}"
  if exists iam service-accounts describe "${name}@${PROJECT_ID}.iam.gserviceaccount.com"; then echo "$name exists"; else
    g iam service-accounts create "$name" --display-name="$label"
  fi
done

say "Least-privilege roles"
# Runtime: call Gemini through Vertex (ADC, no API key), read/write Firestore, write logs and errors.
for role in roles/aiplatform.user roles/datastore.user roles/logging.logWriter roles/errorreporting.writer; do
  bind_project "$RUN_SA_EMAIL" "$role"
done
# Build: push images, deploy Cloud Run, write build logs. May act as the runtime SA only (below).
for role in roles/artifactregistry.writer roles/run.developer roles/logging.logWriter; do
  bind_project "$BUILD_SA_EMAIL" "$role"
done
g iam service-accounts add-iam-policy-binding "$RUN_SA_EMAIL" \
  --member="serviceAccount:$BUILD_SA_EMAIL" --role=roles/iam.serviceAccountUser >/dev/null
echo "   serviceAccountUser on $RUN_SA only -> $BUILD_SA_EMAIL"
# $BUDGET_SA gets roles/run.invoker on the service in Phase 5, once the service exists.

# ---------------------------------------------------------------------------
say "Build-source bucket (private, 7-day expiry)"
if exists storage buckets describe "gs://${SRC_BUCKET}"; then echo "exists"; else
  g storage buckets create "gs://${SRC_BUCKET}" --location="$REGION" \
    --uniform-bucket-level-access --public-access-prevention
fi
if [ "$DRY_RUN" != "1" ]; then
  lc="$(mktemp)"; printf '{"rule":[{"action":{"type":"Delete"},"condition":{"age":7}}]}' > "$lc"
  g storage buckets update "gs://${SRC_BUCKET}" --lifecycle-file="$lc" >/dev/null; rm -f "$lc"
else
  echo "DRY-RUN: gcloud storage buckets update gs://${SRC_BUCKET} --lifecycle-file=<7-day delete rule>"
fi
g storage buckets add-iam-policy-binding "gs://${SRC_BUCKET}" \
  --member="serviceAccount:$BUILD_SA_EMAIL" --role=roles/storage.objectAdmin >/dev/null
echo "   objectAdmin on this bucket only -> $BUILD_SA_EMAIL"

# ---------------------------------------------------------------------------
say "Firestore ((default) database, $REGION, delete-protected)"
# Only one free database per project. The default edition is expected to be Standard (has the free tier):
# confirm in the console under Firestore > Databases that it says "Standard".
if exists firestore databases describe --database="(default)"; then echo "exists"; else
  g firestore databases create --database="(default)" --location="$REGION" --type=firestore-native --delete-protection
fi
# Cached analyses expire on their own (TTL deletion is billed as ordinary deletes, kept small).
for coll in cache limits; do
  g firestore fields ttls update expires_at --collection-group="$coll" --enable-ttl --async >/dev/null || \
    echo "   (TTL policy for $coll not applied; re-run after the database is ready)"
done

# ---------------------------------------------------------------------------
say "Budget alerts: Pub/Sub topic and $BUDGET_USD USD budget"
if exists pubsub topics describe "$TOPIC"; then echo "topic exists"; else g pubsub topics create "$TOPIC"; fi
if [ -z "$BILLING_ACCOUNT" ]; then
  echo "BILLING_ACCOUNT not set: skipping the budget. Budgets do not cap spend; do not skip this in production."
elif [ "$DRY_RUN" != "1" ] && gcloud billing budgets list --billing-account="$BILLING_ACCOUNT" \
      --filter="displayName=${APP}-monthly" --format='value(name)' --limit=1 2>/dev/null | grep -q .; then
  echo "budget exists"
else
  g billing budgets create --billing-account="$BILLING_ACCOUNT" --display-name="${APP}-monthly" \
    --budget-amount="${BUDGET_USD}USD" --filter-projects="projects/${PROJECT_ID}" \
    --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 --threshold-rule=percent=1.0 \
    --notifications-rule-pubsub-topic="projects/${PROJECT_ID}/topics/${TOPIC}"
fi
# Pub/Sub's budget publisher is granted automatically for topics used by a budget.

say "Done"
cat <<MSG
Service accounts: $RUN_SA_EMAIL (runtime), $BUILD_SA_EMAIL (build), $BUDGET_SA_EMAIL (budget invoker)
Registry:         ${REGION}-docker.pkg.dev/${PROJECT_ID}/${APP}
Next: Phase 3 builds the app locally; nothing is deployed yet and the service accounts hold no keys.
MSG
