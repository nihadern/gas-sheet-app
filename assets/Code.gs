/**
 * Code.gs — web app entry point + the API the dashboard calls.
 *
 * This is the file you customize per app. The pattern:
 *   - doGet() serves the dashboard (Index.html).
 *   - setup() defines the schema (which tables/columns exist).
 *   - api*() functions are the "endpoints" the browser calls via
 *     google.script.run. Keep them thin: validate, call the Db helpers, return
 *     a plain object/array.
 *
 * google.script.run marshals values as JSON-ish — Dates do NOT round-trip
 * cleanly to the browser, so store/return them as ISO strings or numbers if the
 * client needs to read them.
 */

const APP_TITLE = 'My App';

function doGet() {
  setup(); // self-initialize: guarantees the tables exist before any api call.
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(APP_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Define the database schema here. Re-runnable and idempotent: adds missing
 * tabs/headers without touching existing data. doGet() calls it on every page
 * load, so there's no separate setup step — just deploy and open the app. When
 * you change the schema, redeploy and reload.
 */
function setup() {
  dbEnsureTable('Items', ['id', 'name', 'qty', 'done', 'createdAt']);
}

// ── API — called from Index.html via google.script.run ──────────────────────

function apiList() {
  return dbList('Items');
}

function apiAdd(name, qty) {
  if (!name) throw new Error('Name is required');
  return dbInsert('Items', { name: String(name), qty: Number(qty) || 1, done: false });
}

function apiToggle(id, done) {
  return dbUpdate('Items', id, { done: !!done });
}

function apiRemove(id) {
  return dbRemove('Items', id);
}
