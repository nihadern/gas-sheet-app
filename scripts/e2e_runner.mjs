/**
 * e2e_runner.mjs — drive a deployed Apps Script web app in a real browser and
 * assert the full CRUD loop: load → add → toggle → delete.
 *
 *   node e2e_runner.mjs <web-app-url> --profile <dir> [--headed] [--login] [--add-label "Add"]
 *
 * Auth model: the app is owner-only (access=MYSELF), so we drive it with a
 * PERSISTENT browser profile that you've logged into Google once. `--login`
 * opens a visible browser so you can sign in; after that, normal runs reuse the
 * saved session headlessly. The app's access is never changed — nothing is ever
 * exposed publicly.
 *
 * Exit 0 = pass, 1 = failure, 2 = bad usage, 3 = not logged in (run --login).
 *
 * Why the frame dance: HtmlService serves the app inside NESTED iframes
 * (sandboxFrame → userHtmlFrame), so the dashboard DOM isn't on the top page.
 * We locate the frame that actually contains #add-form before asserting. This
 * also catches the bug class deploy-only checks miss: a server function that
 * resolves to null (e.g. an unserializable Date) surfaces as a UI error, which
 * we assert against.
 */
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const url = args[0];
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : def;
};
const profileDir = opt('--profile');
const headed = !!opt('--headed', false);
const loginMode = !!opt('--login', false);
const addLabel = opt('--add-label', 'Add');

if (!url || !profileDir) {
  console.error('usage: node e2e_runner.mjs <url> --profile <dir> [--headed] [--login] [--add-label "Add"]');
  process.exit(2);
}

const log = (...a) => console.log('[e2e]', ...a);

// Match the app's OWN hook (#add-form), not a generic <form> — otherwise a
// Google sign-in page's form would look like the app and mask a login wall.
async function findAppFrame(page, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    for (const f of page.frames()) {
      try { if (await f.locator('#add-form').count()) return f; } catch { /* detached */ }
    }
    await page.waitForTimeout(500);
  }
  return null;
}

function looksLikeLogin(page) {
  const u = page.url();
  return u.includes('accounts.google.com') || u.includes('/ServiceLogin') || u.includes('signin');
}

let ctx;
let code = 1;
try {
  ctx = await chromium.launchPersistentContext(profileDir, {
    headless: !(headed || loginMode),
    viewport: { width: 420, height: 820 },
  });
  const page = ctx.pages()[0] || (await ctx.newPage());
  await page.goto(url, { waitUntil: 'load', timeout: 45000 });

  if (loginMode) {
    log('Sign in to Google in the window, approve the app, and wait until the dashboard loads…');
    const f = await findAppFrame(page, 180000);
    if (!f) { console.error('[e2e] login: dashboard never appeared (did you finish signing in + authorizing?)'); code = 3; }
    else { log('login OK — session saved to profile. Future runs can be headless.'); code = 0; }
    throw { __done: true };
  }

  const app = await findAppFrame(page, 25000);
  if (!app) {
    if (looksLikeLogin(page)) { console.error('[e2e] not logged in — run with --login once.'); code = 3; }
    else console.error('[e2e] FAIL: app frame (#add-form) not found — doGet may have errored.');
    throw { __done: true };
  }
  log('app frame located');

  await page.waitForTimeout(2000);
  const err = await app.locator('.err').first().textContent().catch(() => null);
  if (err && err.trim()) throw new Error('UI shows an error on load: ' + err.trim());
  log('loaded cleanly, no error banner');

  const ITEM = 'E2E-' + Date.now();
  await app.locator('#name').first().fill(ITEM);
  const qty = app.locator('#qty').first();
  if (await qty.count()) await qty.fill('3');
  await app.getByRole('button', { name: addLabel }).first().click();
  await app.getByText(ITEM, { exact: false }).first().waitFor({ timeout: 15000 });
  log('add: item appears');

  const li = app.locator('li', { hasText: ITEM });
  await li.first().waitFor({ timeout: 10000 });

  const cb = li.first().locator('input[type=checkbox]');
  if (await cb.count()) {
    await cb.check();
    await app.locator('li.done', { hasText: ITEM }).first().waitFor({ timeout: 15000 });
    log('toggle: marked done');
  }

  await app.locator('li', { hasText: ITEM }).first().locator('.del').click();
  await app.getByText(ITEM, { exact: false }).first().waitFor({ state: 'detached', timeout: 15000 });
  log('delete: removed');

  code = 0;
  log('PASS — full CRUD loop works end-to-end');
} catch (e) {
  if (!e || !e.__done) console.error('[e2e] FAIL:', e && e.message ? e.message : String(e));
} finally {
  if (ctx) await ctx.close();
}
process.exit(code);
