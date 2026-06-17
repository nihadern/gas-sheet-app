# gas-sheet-app

A [Claude Code](https://claude.com/claude-code) **skill** that scaffolds and
deploys small web apps where the dashboard, the backend logic, and the database
all live in Google's free infrastructure — and ships them end-to-end from the
command line, no console clicking.

```
Dashboard  →  Apps Script HtmlService (Index.html)
Backend    →  Apps Script .gs (api*() functions, called via google.script.run)
Database   →  a Google Sheet (each tab = a table)
Deploy     →  clasp (create Sheet + script, push, version, deploy as web app)
```

It's built for reuse: shopping lists, habit/chore trackers, points & credit
ledgers, little internal CRUD tools — anything a spreadsheet backend can serve.

## What you get

Run the skill against an idea and it will:

1. Create a new Google Sheet (the database) with a bound Apps Script project.
2. Drop in a reusable Sheet-as-DB layer + a working dashboard.
3. Push and deploy as a private (owner-only) web app and hand back the live URL.
4. Customize the schema, API, and UI for your specific app.
5. Verify it actually works with a real-browser Playwright end-to-end check.

## Layout

| Path | What it is |
|------|------------|
| `SKILL.md` | The skill: workflow + instructions Claude follows |
| `assets/Db.gs` | Reusable Sheet-as-DB CRUD (`dbList/Get/Insert/Update/Remove`) |
| `assets/Code.gs` | `doGet` + schema + `api*()` endpoints — the per-app file |
| `assets/Index.html` | Mobile-first dashboard + `google.script.run` promise helper |
| `assets/appsscript.template.json` | Manifest (web app access/runtime) |
| `scripts/scaffold.sh` | Create Sheet + script, push, deploy → prints the URL |
| `scripts/redeploy.sh` | Push + update the existing deployment (URL stays stable) |
| `scripts/e2e.sh` + `e2e_runner.mjs` | Playwright end-to-end CRUD check |
| `references/` | clasp v3 cheat sheet + modeling patterns & scaling notes |

## Requirements

- [`clasp`](https://github.com/google/clasp) ≥ 3, logged in (`clasp login`)
- The Google Apps Script API enabled once at
  <https://script.google.com/home/usersettings>
- Node.js (for clasp and the Playwright check)

## Install

Drop the folder into your Claude Code skills directory:

```bash
git clone https://github.com/nihadern/gas-sheet-app.git ~/.claude/skills/gas-sheet-app
```

Then ask Claude to build a Sheet-backed app (e.g. "make me a shopping list app
backed by a Google Sheet") and the skill takes over.

## A note on the Sheet-as-DB pattern

Perfect for personal and small shared apps; it's not a real database. Reads load
the whole tab and writes are serialized behind a lock — great into the low
thousands of rows, not for high concurrency. Because the UI only ever calls
`api*()`, you can later swap `Db.gs` for a real backend without touching the
dashboard. See `references/patterns.md` for details.
