#!/usr/bin/env bash
#
# scaffold.sh — create a new Google Sheet + bound Apps Script web app, push the
# template code, and deploy it as a web app. Prints the live URLs at the end.
#
# Usage:
#   scaffold.sh "<App Title>" [MYSELF|ANYONE_ANONYMOUS|ANYONE]
#
# Env:
#   GAS_APP_DIR   parent dir for the project (default: ~/workspace)
#
# Output (last lines, KEY=VALUE — parse these):
#   PROJECT_DIR=...
#   SCRIPT_ID=...
#   SHEET_URL=...
#   WEB_APP_URL=...
#   DEPLOYMENT_ID=...
set -euo pipefail

APP_TITLE="${1:?usage: scaffold.sh \"<App Title>\" [MYSELF|ANYONE_ANONYMOUS|ANYONE]}"
ACCESS="${2:-MYSELF}"

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ASSETS="$SKILL_DIR/assets"

# Slugify the title for the directory name.
SLUG="$(echo "$APP_TITLE" | tr '[:upper:]' '[:lower:]' | tr ' ' '-' | tr -cd 'a-z0-9-' | sed 's/-\{2,\}/-/g; s/^-//; s/-$//')"
DEST="${GAS_APP_DIR:-$HOME/workspace}/$SLUG"

if [ -e "$DEST/.clasp.json" ]; then
  echo "ERROR: $DEST already has a clasp project. Pick a new title or remove it." >&2
  exit 1
fi
mkdir -p "$DEST/src"
cd "$DEST"

echo "→ Creating Sheet + bound Apps Script project ($APP_TITLE)…"
# --type sheets creates a NEW Spreadsheet (our database) with a bound script.
# Writes .clasp.json here (scriptId + parentId = the spreadsheet id).
clasp create-script --type sheets --title "$APP_TITLE" --rootDir "$DEST/src"

echo "→ Installing template files…"
# Remove whatever clasp created by default so our files are the source of truth.
rm -f "$DEST/src/"*.js "$DEST/src/"*.gs "$DEST/src/appsscript.json" "$DEST/src/"*.html
cp "$ASSETS/Db.gs" "$DEST/src/Db.gs"
cp "$ASSETS/Code.gs" "$DEST/src/Code.gs"
cp "$ASSETS/Index.html" "$DEST/src/Index.html"
sed "s/__ACCESS__/$ACCESS/" "$ASSETS/appsscript.template.json" > "$DEST/src/appsscript.json"
# Stamp the title into Code.gs and Index.html.
ESC_TITLE="$(printf '%s' "$APP_TITLE" | sed 's/[&/\]/\\&/g')"
sed -i "s/const APP_TITLE = '[^']*'/const APP_TITLE = '$ESC_TITLE'/" "$DEST/src/Code.gs"
sed -i "s|<header id=\"title\">[^<]*</header>|<header id=\"title\">$ESC_TITLE</header>|" "$DEST/src/Index.html"

echo "→ Pushing code…"
clasp push --force

echo "→ Deploying as web app (access: $ACCESS)…"
clasp create-version "initial" >/dev/null 2>&1 || true
DEPLOY_OUT="$(clasp create-deployment --description "$APP_TITLE" 2>&1)" || { echo "$DEPLOY_OUT" >&2; exit 1; }
echo "$DEPLOY_OUT"

# Pull identifiers out of .clasp.json (parentId may be an array or a string).
SCRIPT_ID="$(node -e "console.log(require('$DEST/.clasp.json').scriptId||'')")"
SHEET_ID="$(node -e "const c=require('$DEST/.clasp.json');const p=c.parentId;console.log(Array.isArray(p)?(p[0]||''):(p||''))")"
DEPLOYMENT_ID="$(echo "$DEPLOY_OUT" | grep -oE 'AKfyc[A-Za-z0-9_-]+' | head -1)"

echo ""
echo "PROJECT_DIR=$DEST"
echo "SCRIPT_ID=$SCRIPT_ID"
[ -n "$SHEET_ID" ] && echo "SHEET_URL=https://docs.google.com/spreadsheets/d/$SHEET_ID/edit"
[ -n "$DEPLOYMENT_ID" ] && echo "WEB_APP_URL=https://script.google.com/macros/s/$DEPLOYMENT_ID/exec"
echo "DEPLOYMENT_ID=$DEPLOYMENT_ID"
