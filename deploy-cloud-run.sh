#!/usr/bin/env bash
# One-command Google Cloud Run deploy using Google AI Ultra monthly Cloud credits.
# Usage: GCP_PROJECT_ID="your-project-id" ./deploy-cloud-run.sh
set -euo pipefail

PROJECT_ID="${GCP_PROJECT_ID:-}"
REGION="${GCP_REGION:-europe-west2}"
SERVICE_NAME="${GCP_SERVICE_NAME:-worth-hearing-civic-pulse}"

if [[ -z "$PROJECT_ID" ]]; then
  echo "Set GCP_PROJECT_ID first, e.g.:"
  echo "  GCP_PROJECT_ID=my-ultra-project ./deploy-cloud-run.sh"
  exit 1
fi

gcloud run deploy "$SERVICE_NAME" \
  --source . \
  --project "$PROJECT_ID" \
  --region "$REGION" \
  --allow-unauthenticated \
  --memory 256Mi \
  --cpu 1 \
  --max-instances 3
