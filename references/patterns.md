# Patterns: modeling apps on Sheet-as-DB

The whole architecture is three files in one bound Apps Script project:

```
Index.html   ← the dashboard (UI). Calls the API via google.script.run.
Code.gs       ← doGet() + setup() + api*() endpoints. The only file you rewrite per app.
Db.gs         ← generic Sheet-as-DB CRUD. Reuse as-is; rarely touch it.
```

The Google Sheet that `--type sheets` created **is the database**. Each tab is a
table, row 1 is the header, each row is a record, and there's always an `id`
column that `Db.gs` fills in.

## How to model a new app

1. **Define tables in `setup()`** — one `dbEnsureTable(name, headers)` per tab.
   Always include `id`. Include `createdAt` if you want auto-timestamps.
2. **Write `api*()` endpoints in `Code.gs`** — thin wrappers over `dbList /
   dbGet / dbInsert / dbUpdate / dbRemove`. Validate inputs, return plain data.
3. **Build the UI in `Index.html`** — use the bundled `call(fn, ...args)`
   promise helper; follow the load → render → mutate → reload loop.
4. **Redeploy** with `scripts/redeploy.sh` so the URL stays stable.

## The Db API (from Db.gs)

| Function | Returns |
|----------|---------|
| `dbList(table)` | array of record objects |
| `dbGet(table, id)` | one record or `null` |
| `dbInsert(table, obj)` | the stored record (with generated `id`) |
| `dbUpdate(table, id, patch)` | merged record or `null` |
| `dbRemove(table, id)` | `true` if deleted |
| `dbEnsureTable(table, headers)` | the sheet (call from `setup()`) |

## Worked examples

**Shopping list** (the default template):
```js
function setup() { dbEnsureTable('Items', ['id','name','qty','done','createdAt']); }
function apiAdd(name, qty) { return dbInsert('Items', {name, qty: Number(qty)||1, done:false}); }
```

**Habit tracker** — two tables, one referencing the other by id:
```js
function setup() {
  dbEnsureTable('Habits', ['id','name','createdAt']);
  dbEnsureTable('Checkins', ['id','habitId','date','createdAt']);
}
function apiCheckin(habitId, date) { return dbInsert('Checkins', {habitId, date}); }
function apiHistory(habitId) {
  return dbList('Checkins').filter(c => String(c.habitId) === String(habitId));
}
```

**Points / credit ledger** — derive a balance instead of storing it (append-only
ledgers are easier to reason about than a mutable balance cell):
```js
function setup() { dbEnsureTable('Ledger', ['id','account','delta','reason','createdAt']); }
function apiAward(account, delta, reason) { return dbInsert('Ledger', {account, delta:Number(delta), reason}); }
function apiBalance(account) {
  return dbList('Ledger')
    .filter(r => r.account === account)
    .reduce((sum, r) => sum + Number(r.delta), 0);
}
```

## Scaling notes (know the limits)

Sheet-as-DB is perfect for personal tools and small shared apps. It is not a
real database — keep expectations right:

- **Size:** fine into the low thousands of rows. `dbList` reads the whole tab,
  so filtering/aggregation happens in memory. Past ~10k rows, reads get slow.
- **Concurrency:** writes take a `LockService` lock, so they're safe but
  serialized. A handful of simultaneous users is fine; hundreds is not.
- **No indexes / joins:** "joins" are `.filter()` in JS (see habit tracker).
- **Quotas:** Apps Script web apps have daily execution quotas (generous for
  personal use). See Google's Apps Script quotas page if an app gets popular.

When an app outgrows this, the migration path is: keep the same `api*()` surface,
swap `Db.gs` for a real backend. Because the UI only ever calls `api*()`, the
dashboard doesn't change.
