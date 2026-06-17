#!/usr/bin/env bash
#
# e2e.sh — end-to-end browser check of the deployed (owner-only) app. Run from a
# project dir. NEVER changes the app's access — it drives the private MYSELF
# deployment using a dedicated browser profile you've logged into once.
#
#   e2e.sh login                 # one-time: opens a browser to sign into Google
#   e2e.sh ["<add-button-label>"] # headless CRUD check (add → toggle → delete)
#
# The profile lives at $GAS_E2E_PROFILE (default ~/.config/gas-sheet-app-e2e).
# After `e2e.sh login`, future runs are headless and reuse that session.
set -euo pipefail

[ -f .clasp.json ] || { echo "ERROR: run from a project dir (no .clasp.json here)." >&2; exit 1; }
SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROFILE="${GAS_E2E_PROFILE:-$HOME/.config/gas-sheet-app-e2e}"
mkdir -p "$PROFILE"

# Ensure Playwright (pinned to match the cached chromium build → no download).
if ! (cd "$SKILL_DIR" && node -e "require.resolve('playwright')") >/dev/null 2>&1; then
  echo "→ Installing Playwright (one-time, into the skill)…"
  (cd "$SKILL_DIR" && npm install --silent --no-save playwright@1.60.0)
fi
(cd "$SKILL_DIR" && npx --no-install playwright install chromium >/dev/null 2>&1 || true)
export NODE_PATH="$(cd "$SKILL_DIR" && npm root)"

# The real, owner-only web app URL = the deployment with a numeric version
# (not the read-only @HEAD one).
DEPLOY_ID="$(clasp list-deployments 2>/dev/null | grep -E '@[0-9]+' | grep -oE 'AKfyc[A-Za-z0-9_-]+' | head -1 || true)"
[ -n "$DEPLOY_ID" ] || { echo "ERROR: no versioned web-app deployment found. Deploy first." >&2; exit 1; }
URL="https://script.google.com/macros/s/$DEPLOY_ID/exec"

if [ "${1:-}" = "login" ]; then
  echo "→ Opening a browser. Sign into Google, approve the app, wait for the dashboard, then close."
  node "$SKILL_DIR/scripts/e2e_runner.mjs" "$URL" --profile "$PROFILE" --login
  exit $?
fi

ADD_LABEL="${1:-Add}"
echo "→ Running headless Playwright against the (private) app…"
set +e
node "$SKILL_DIR/scripts/e2e_runner.mjs" "$URL" --profile "$PROFILE" --add-label "$ADD_LABEL"
STATUS=$?
set -e

if [ "$STATUS" -eq 3 ]; then
  echo "⚠️  Not logged in. Run once:  $(basename "$0") login"
elif [ "$STATUS" -eq 0 ]; then
  echo "✅ E2E PASSED"
else
  echo "❌ E2E FAILED (exit $STATUS)"
fi
exit "$STATUS"
