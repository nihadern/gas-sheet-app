---
name: gas-sheet-app
description: >
  Build and deploy a small web app whose dashboard and backend both live in
  Google Apps Script, with a Google Sheet as the database — deployed end-to-end
  from the CLI via clasp (no console clicking), returning a live web app URL.
  Use this whenever the user wants a lightweight personal or shared CRUD app,
  internal tool, dashboard, tracker, list, or simple points/credit/ledger system
  and doesn't want to stand up real servers or infra — e.g. "a shopping list app
  my family can use", "a habit tracker", "a little dashboard backed by a Google
  Sheet", "a chore points tracker", "log X to a sheet with a UI on top". Strongly
  prefer this skill any time Google Sheets is (or could be) the data store and the
  user wants a usable UI in front of it, even if they don't say "Apps Script" or
  "clasp". Reach for it for quick CRUD tools where a spreadsheet backend is plenty.
---

# Google Apps Script + Sheet web apps

This skill scaffolds and deploys a complete app where **the dashboard, the
backend logic, and the database are all Google-hosted** — nothing to deploy or
pay for. Architecture:

- **Dashboard** → `Index.html`, served by Apps Script's HtmlService.
- **Backend** → `Code.gs` exposes `api*()` functions the dashboard calls with
  `google.script.run`.
- **Database** → a Google Sheet (each tab = a table), accessed only through the
  generic `Db.gs` CRUD layer.
- **Deploy** → `clasp` does it all from the terminal: create the Sheet + script,
  push, version, deploy as a web app, hand back the `/exec` URL.

It's built for reuse: shopping lists, trackers, chore/points ledgers, small
internal tools. The default template IS a shopping list; everything else is a
variation on the same three files.

## Before you start — preflight

Confirm the tooling is ready (details + fixes in `references/clasp-v3.md`):

```bash
clasp --version            # need ≥ 3.x
clasp show-authorized-user # must print an email; if not, the user runs `clasp login`
```

If clasp isn't logged in, you can't do it for them — tell the user to type
`! clasp login` in the prompt (it opens a browser). If `create-script` later
errors with "User has not enabled the Apps Script API", point them to
https://script.google.com/home/usersettings to flip it on (one toggle).

## Step 1 — scaffold + deploy the skeleton

Run the bundled script. It creates the Sheet + bound script, installs the
templates, pushes, and deploys as a web app:

```bash
scripts/scaffold.sh "<App Title>" [MYSELF|ANYONE_ANONYMOUS]
```

- Default access is `MYSELF` (only the owner can open it). Use
  `ANYONE_ANONYMOUS` for a no-login link to share (e.g. a family shopping list).
- Override the destination with `GAS_APP_DIR=/path` (default `~/workspace/<slug>`).

The script prints `KEY=VALUE` lines at the end — capture `PROJECT_DIR`,
`SHEET_URL`, `WEB_APP_URL`, `DEPLOYMENT_ID`. The skeleton is already a working
shopping list at this point — open `WEB_APP_URL` and it runs.

The schema is **self-initializing**: `doGet()` calls `setup()` on every page
load, so opening the app creates the tabs/headers automatically. No separate
setup command to run.

## Step 2 — customize for the actual app

Now make it the app the user asked for. You're editing files in
`$PROJECT_DIR/src/`. **Only `Code.gs` and `Index.html` change per app** — leave
`Db.gs` alone (it's the reusable storage layer).

1. **Schema** — edit `setup()` in `Code.gs`: one `dbEnsureTable(name, headers)`
   per table. Always include an `id` column.
2. **API** — replace the `api*()` functions with the ones this app needs. Keep
   them thin: validate, call `dbList/dbGet/dbInsert/dbUpdate/dbRemove`, return
   plain JSON-ish data (no `Date` objects — return ISO strings).
3. **UI** — rework `Index.html`. Keep the `call(fn, ...args)` promise helper and
   the load → render → mutate → reload loop; restyle and re-layout freely.

Read `references/patterns.md` for the `Db.gs` API reference and worked examples
(shopping list, habit tracker with two tables, points/credit ledger), plus the
honest scaling limits of a spreadsheet backend.

## Step 3 — redeploy (keep the same URL)

After editing, push the changes to the **existing** deployment so the URL the
user bookmarked doesn't change:

```bash
cd "$PROJECT_DIR" && scripts/redeploy.sh
```

(Re-running `scaffold.sh` or `clasp create-deployment` would mint a *new* URL —
use `redeploy.sh` for iterations.)

## Step 4 — verify end-to-end (don't skip this)

Deploying successfully does NOT mean the app works — a server function can still
fail at runtime (a classic: returning a `Date`, which `google.script.run` can't
marshal, so the call resolves to `null` and the UI throws). Catch these with a
real browser check, not just a deploy.

Run the bundled Playwright e2e, which loads the deployed app and exercises the
full add → toggle → delete loop against the real Sheet. It drives the **private
(MYSELF) app** with a dedicated browser profile — it never changes the app's
access or exposes it publicly:

```bash
cd "$PROJECT_DIR"
scripts/e2e.sh login         # one-time: sign into Google in the window that opens
scripts/e2e.sh "Add"         # headless check; pass your add-button's label
```

`e2e.sh login` opens a visible browser once so the owner signs in; the session
is saved to a dedicated profile (`~/.config/gas-sheet-app-e2e`) and every later
run is headless. A green `✅ E2E PASSED` means the deployed app genuinely works.
If it fails, read the `[e2e] FAIL: …` line, fix `Code.gs`/`Index.html`,
`redeploy.sh`, and re-run.

The e2e runner asserts on `#add-form`, `#name`/`#qty`, `li`/`li.done`, and `.del`
from the template — if you rename those in `Index.html`, update
`scripts/e2e_runner.mjs` (or keep the hooks) so the check stays meaningful.

## Step 5 — hand off

- Give the user the live **web app URL** and the **Sheet URL** (so they can see
  and bulk-edit their data directly), and note where the project lives on disk.
- The first time the owner opens a new app they approve a one-time Google
  authorization (an "Unverified app → Advanced → Go to <app>" click-through) —
  normal for personal Apps Script. That consent is the user's to grant.

## Design choices worth keeping

- **The UI only ever calls `api*()`.** That separation is what makes the backend
  swappable later (if the app outgrows Sheets, you replace `Db.gs` and the
  dashboard is untouched). Don't let the HTML reach into the sheet directly.
- **Append-only beats mutable where you can.** For anything counter-like
  (points, credits, balances), store a ledger of deltas and derive the total in
  an `api*()` function — it's easier to debug and audit than a single cell you
  keep overwriting.
- **Keep secrets out of the client.** `Index.html` is delivered to the browser.
  Any API keys or private logic belong in `.gs` files, which run server-side.
