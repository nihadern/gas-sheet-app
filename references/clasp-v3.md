# clasp v3 cheat sheet (and gotchas)

clasp 3.x renamed most commands (the old short names still work as aliases).
This skill targets **clasp ≥ 3.x**. Check with `clasp --version`.

## One-time prerequisites

1. **Logged in:** `clasp show-authorized-user` should print an email. If not,
   the user runs `clasp login` themselves (it opens a browser — you can't do it
   for them; suggest they type `! clasp login`).
2. **Apps Script API ON:** must be enabled once per Google account at
   https://script.google.com/home/usersettings → "Google Apps Script API" → On.
   If `create-script`/`push` fails with `User has not enabled the Apps Script
   API`, that toggle is off. Tell the user to flip it (one click).

## Commands this skill uses

| Task | v3 command | old alias |
|------|-----------|-----------|
| Create Sheet + bound script | `clasp create-script --type sheets --title "X" --rootDir ./src` | `create` |
| Push local → remote | `clasp push --force` | same |
| Cut an immutable version | `clasp create-version "msg"` | `version` |
| Deploy as web app (new URL) | `clasp create-deployment --description "X"` | `deploy` |
| Update an existing deployment (keep URL) | `clasp update-deployment --versionNumber N <id>` | `redeploy` |
| List deployments | `clasp list-deployments` | `deployments` |
| Run a server function | `clasp run-function <name>` | `run` |
| Open web app in browser | `clasp open-web-app` | — |

`--type` values: `standalone`, `docs`, `sheets`, `slides`, `forms`, `webapp`, `api`.
Use **`sheets`** here — it creates a new Spreadsheet (our database) with a bound
script. The Spreadsheet id lands in `.clasp.json` as `parentId`.

## The web app URL

A deployment id looks like `AKfycb...`. The runnable URL is:

```
https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec
```

(The `/dev` variant exists for the HEAD/test deployment but requires the owner
to be logged in; always hand the user the `/exec` URL of a real deployment.)

## Gotchas

- **`.gs` vs `.js`:** clasp maps local `.gs`/`.js` ↔ remote `.gs`. Having BOTH
  `Code.js` and `Code.gs` locally = duplicate functions = push error. The
  scaffold deletes clasp's defaults before copying templates to avoid this.
- **First-open authorization:** the deploying user authorizes scopes the first
  time they open the web app. With `access: MYSELF` only that user can open it.
- **`clasp run-function` needs a GCP project** linked + the Apps Script API
  executable deployment. It's optional — `setup()` also runs if you open the
  Apps Script editor and run it, or just let the app call it. The scaffold tries
  `clasp run-function setup` but doesn't fail the build if it can't.
- **HtmlService sandbox:** `setXFrameOptionsMode(ALLOWALL)` is set so the app can
  be embedded; `<base target="_top">` keeps links escaping the iframe.
- **`google.script.run` data marshaling:** args and return values must be
  JSON-ish. `Date` objects don't round-trip to the browser — return ISO strings
  or numbers. Functions, you can only call by name (no passing callbacks across).
