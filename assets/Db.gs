/**
 * Db.gs — treat the bound Google Sheet as a tiny database.
 *
 * Model: each TAB is a table, row 1 is the header (column names), every row
 * below is a record. Every table has an `id` column that this layer fills in
 * on insert. Domain code (Code.gs) calls these helpers and never touches the
 * sheet directly — keeping all storage concerns in one place means the rest of
 * the app reads like it's talking to a database, not a spreadsheet.
 *
 * Writes take a script lock because a web app can be hit concurrently and
 * appendRow/deleteRow on the same sheet would otherwise race.
 */

function _ss() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function _sheet(table) {
  const sh = _ss().getSheetByName(table);
  if (!sh) throw new Error('No such table (tab): ' + table);
  return sh;
}

function _headers(sh) {
  const lastCol = sh.getLastColumn();
  if (lastCol === 0) return [];
  return sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
}

// Date cells come back from the Sheet as Date objects, which google.script.run
// CANNOT marshal to the browser — a single Date in the payload makes the whole
// return value arrive as `null` in the success handler. So coerce every value
// to something JSON-safe (Dates → ISO strings) as it leaves the storage layer.
function _jsonSafe(v) {
  return (v instanceof Date) ? v.toISOString() : v;
}

function _rowToObj(headers, row) {
  const o = {};
  headers.forEach(function (h, i) { o[h] = _jsonSafe(row[i]); });
  return o;
}

/** All records in a table, as plain objects. Skips blank trailing rows. */
function dbList(table) {
  const sh = _sheet(table);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const headers = _headers(sh);
  const rows = sh.getRange(2, 1, last - 1, headers.length).getValues();
  return rows
    .map(function (r) { return _rowToObj(headers, r); })
    .filter(function (o) { return o.id !== '' && o.id !== null && o.id !== undefined; });
}

/** One record by id, or null. */
function dbGet(table, id) {
  return dbList(table).find(function (o) { return String(o.id) === String(id); }) || null;
}

/**
 * Insert a record. Generates `id` if absent and stamps `createdAt` if that
 * column exists. Returns the stored record (with its id).
 */
function dbInsert(table, obj) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = _sheet(table);
    const headers = _headers(sh);
    const rec = Object.assign({}, obj);
    if (rec.id === undefined || rec.id === null || rec.id === '') rec.id = Utilities.getUuid();
    if (headers.indexOf('createdAt') >= 0 && !rec.createdAt) rec.createdAt = new Date();
    const row = headers.map(function (h) { return (h in rec) ? rec[h] : ''; });
    sh.appendRow(row);
    // Return a JSON-safe copy (the live `rec` may hold a Date in createdAt).
    const out = {};
    Object.keys(rec).forEach(function (k) { out[k] = _jsonSafe(rec[k]); });
    return out;
  } finally {
    lock.releaseLock();
  }
}

/** Merge `patch` into the record with this id. Returns the merged record, or null. */
function dbUpdate(table, id, patch) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = _sheet(table);
    const headers = _headers(sh);
    const idCol = headers.indexOf('id');
    const last = sh.getLastRow();
    if (last < 2) return null;
    const ids = sh.getRange(2, idCol + 1, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) {
        const rowNum = i + 2;
        const current = _rowToObj(headers, sh.getRange(rowNum, 1, 1, headers.length).getValues()[0]);
        const merged = Object.assign(current, patch, { id: current.id });
        sh.getRange(rowNum, 1, 1, headers.length).setValues([headers.map(function (h) { return merged[h]; })]);
        return merged;
      }
    }
    return null;
  } finally {
    lock.releaseLock();
  }
}

/** Delete the record with this id. Returns true if a row was removed. */
function dbRemove(table, id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = _sheet(table);
    const headers = _headers(sh);
    const idCol = headers.indexOf('id');
    const last = sh.getLastRow();
    if (last < 2) return false;
    const ids = sh.getRange(2, idCol + 1, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(id)) {
        sh.deleteRow(i + 2);
        return true;
      }
    }
    return false;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Ensure a table (tab) exists with exactly these headers. Safe to call on every
 * deploy — it's how you "migrate" the schema. Call from setup().
 */
function dbEnsureTable(table, headers) {
  const ss = _ss();
  let sh = ss.getSheetByName(table);
  if (!sh) sh = ss.insertSheet(table);
  const existing = sh.getLastColumn() ? _headers(sh) : [];
  if (existing.join('') !== headers.join('')) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
  }
  return sh;
}
