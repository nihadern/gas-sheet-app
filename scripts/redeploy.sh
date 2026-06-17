#!/usr/bin/env bash
#
# redeploy.sh — push local changes and update the EXISTING web app deployment so
# the URL stays the same. Run from inside a project dir (where .clasp.json is).
#
# Usage:
#   redeploy.sh [deploymentId]   # deploymentId optional; auto-detected if omitted
#
# Why update instead of create: `clasp create-deployment` every time mints a new
# URL. Updating the existing deployment keeps the URL you already bookmarked.
set -euo pipefail

if [ ! -f .clasp.json ]; then
  echo "ERROR: no .clasp.json here. cd into the project dir first." >&2
  exit 1
fi

echo "→ Pushing code…"
clasp push --force

DEPLOYMENT_ID="${1:-}"
if [ -z "$DEPLOYMENT_ID" ]; then
  # Pick the real web-app deployment: a line with a numeric version (@2, @3…),
  # NOT the auto-created @HEAD deployment (which is read-only and can't be updated).
  DEPLOYMENT_ID="$(clasp list-deployments 2>/dev/null | grep -E '@[0-9]+' | grep -oE 'AKfyc[A-Za-z0-9_-]+' | head -1 || true)"
fi

echo "→ Creating new version…"
VER_OUT="$(clasp create-version "redeploy" 2>&1 || true)"
echo "$VER_OUT"
VER="$(echo "$VER_OUT" | grep -oE '[0-9]+' | tail -1 || true)"

if [ -n "$DEPLOYMENT_ID" ]; then
  echo "→ Updating deployment $DEPLOYMENT_ID to version $VER…"
  if [ -n "$VER" ]; then
    clasp update-deployment --versionNumber "$VER" "$DEPLOYMENT_ID"
  else
    clasp update-deployment "$DEPLOYMENT_ID"
  fi
  echo "WEB_APP_URL=https://script.google.com/macros/s/$DEPLOYMENT_ID/exec"
else
  echo "No existing deployment found — creating a fresh one."
  OUT="$(clasp create-deployment --description "redeploy" 2>&1)"; echo "$OUT"
  NEW_ID="$(echo "$OUT" | grep -oE 'AKfyc[A-Za-z0-9_-]+' | head -1)"
  echo "WEB_APP_URL=https://script.google.com/macros/s/$NEW_ID/exec"
fi
