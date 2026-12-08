/**
 * Utils.gs: errors, properties, dates, IDs, locking and the Google Sheets data layer.
 * Every write goes through withLock_(), so concurrent requests never interleave.
 */

/* ----------------------------- errors ----------------------------- */

function appError_(message, code, extra) {
  var e = new Error(message);
  e.isAppError = true;
  e.code = code || 'VALIDATION';
  if (extra) e.extra = extra;
  return e;
}

/* --------------------------- properties --------------------------- */

function getProp_(key) { return PropertiesService.getScriptProperties().getProperty(key) || ''; }
function setProp_(key, value) { PropertiesService.getScriptProperties().setProperty(key, String(value)); }
function env_() { return getProp_(PROP.ENV) || 'dev'; }

/* ------------------------------ dates ----------------------------- */

function tz_() { return Session.getScriptTimeZone() || 'Asia/Kolkata'; }
function fmt_(d, pattern) { return Utilities.formatDate(d, tz_(), pattern); }
function nowStamp_() { return fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss'); }
function today_() { return fmt_(new Date(), 'yyyy-MM-dd'); }
function stampPlusMinutes_(min) { return fmt_(new Date(Date.now() + min * 60000), 'yyyy-MM-dd HH:mm:ss'); }
/** Stamps are 'yyyy-MM-dd HH:mm:ss' in the script time zone, so string compare == time compare. */
function isPast_(stamp) { return !!stamp && String(stamp) < nowStamp_(); }

/* ------------------------------ numbers --------------------------- */

function round2_(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
function money_(n) { return '₹' + round2_(n).toFixed(2); }

/* ------------------------------ strings --------------------------- */

function slugify_(s) {
  return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'item';
}

function titleCase_(s) {
  return String(s || '').toLowerCase().replace(/(^|[\s(\-])([a-z])/g, function (m, p, c) { return p + c.toUpperCase(); });
}

/** Random lowercase hex string of n characters. */
function randomHex_(n) {
  var out = '';
  while (out.length < n) {
    var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Math.random() + Date.now());
    out += bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
  }
  return out.slice(0, n);
}

function bytesToHex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join(''); }

/** Constant-time string compare. */
function safeEquals_(a, b) {
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Prevents a CSV cell from being read as a formula by Excel/Sheets. */
function csvCell_(v) {
  var s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function toCsv_(headers, rows) {
  return [headers.map(csvCell_).join(',')].concat(rows.map(function (r) { return r.map(csvCell_).join(','); })).join('\r\n');
}

function listSetting_(s) { return String(s || '').split(/[,\n]/).map(function (x) { return x.trim(); }).filter(String); }

/* ----------------------------- locking ---------------------------- */

var __lockDepth = 0;

/** Runs fn under the script-wide lock. Re-entrant. Clears read caches first. */
function withLock_(fn) {
  if (__lockDepth > 0) {
    __lockDepth++;
    try { return fn(); } finally { __lockDepth--; }
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw appError_('The store is busy right now. Please try again in a few seconds.', 'BUSY');
  __lockDepth = 1;
  clearMemo_();
  try {
    return fn();
  } finally {
    try { SpreadsheetApp.flush(); } catch (e) { console.error('flush failed: ' + e); }
    __lockDepth = 0;
    lock.releaseLock();
  }
}

/* --------------------------- sequential IDs ----------------------- */

/**
 * Next number of a named counter, stored in Script Properties. Must be called inside withLock_.
 * If the property is missing, it is seeded from the highest existing ID so IDs are never reused.
 */
function nextSeq_(counter, sheetName, prefix) {
  if (__lockDepth === 0) throw new Error('nextSeq_ outside lock');
  var key = 'SEQ_' + counter;
  var cur = Number(getProp_(key) || 0);
  if (!cur && sheetName) {
    var keyCol = SCHEMA[sheetName].key;
    readAll_(sheetName).forEach(function (r) {
      var m = String(r[keyCol]).replace(prefix, '').match(/(\d+)$/);
      if (m && String(r[keyCol]).indexOf(prefix) === 0) cur = Math.max(cur, Number(m[1]));
    });
  }
  cur += 1;
  setProp_(key, cur);
  return cur;
}

function pad_(n, width) { var s = String(n); while (s.length < width) s = '0' + s; return s; }

/** e.g. newId_('order') -> OS2600001 */
function newId_(kind) {
  var yy = fmt_(new Date(), 'yy');
  switch (kind) {
    case 'order': return 'OS' + yy + pad_(nextSeq_('ORDER_' + yy, 'Orders', 'OS' + yy), 5);
    case 'product': return 'P' + pad_(nextSeq_('PRODUCT', 'Products', 'P'), 4);
    case 'category': return 'CAT' + pad_(nextSeq_('CATEGORY', 'Categories', 'CAT'), 3);
    case 'customer': return 'CUS' + pad_(nextSeq_('CUSTOMER', 'Customers', 'CUS'), 5);
    case 'address': return 'ADR' + pad_(nextSeq_('ADDRESS', 'Addresses', 'ADR'), 5);
    case 'enquiry': return 'ENQ' + yy + pad_(nextSeq_('ENQUIRY_' + yy, 'Enquiries', 'ENQ' + yy), 5);
    case 'coupon': return 'CPN' + pad_(nextSeq_('COUPON', 'Coupons', 'CPN'), 4);
    case 'user': return 'USR' + pad_(nextSeq_('USER', 'Admin_Users', 'USR'), 3);
    case 'payment': return 'PAY' + yy + pad_(nextSeq_('PAYMENT_' + yy, 'Payments', 'PAY' + yy), 5);
    case 'shipping': return 'SHP' + yy + pad_(nextSeq_('SHIPPING_' + yy, 'Shipping', 'SHP' + yy), 5);
    default: return kind.toUpperCase().slice(0, 3) + fmt_(new Date(), 'yyMMddHHmmss') + randomHex_(4).toUpperCase();
  }
}

/* --------------------------- data layer --------------------------- */

var __memo = {};
var __ss = null;
function clearMemo_() { __memo = {}; }

function ss_() {
  if (__ss) return __ss;
  var id = getProp_(PROP.SHEET_ID);
  if (!id) throw appError_('The store database is not set up yet. Run setup() in the Apps Script editor.', 'SETUP');
  __ss = SpreadsheetApp.openById(id);
  return __ss;
}

function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw appError_('Missing sheet ' + name + '. Run setup() again.', 'SETUP');
  return sh;
}

function colNames_(name) { return SCHEMA[name].cols.map(function (c) { return c[0]; }); }

function fromCell_(type, v) {
  if (type === 'n') { var n = Number(v); return isFinite(n) && v !== '' && v !== null ? n : 0; }
  if (type === 'b') return v === true || String(v).toUpperCase() === 'TRUE';
  if (v instanceof Date) return fmt_(v, 'yyyy-MM-dd HH:mm:ss');
  return v === null || v === undefined ? '' : String(v);
}

function toCell_(type, v) {
  if (type === 'n') { var n = Number(v); return isFinite(n) ? n : 0; }
  if (type === 'b') return !!v && String(v).toUpperCase() !== 'FALSE';
  return v === null || v === undefined ? '' : String(v);
}

/** All rows as objects (with _row = sheet row number). Memoised per execution; cleared by writes. */
function readAll_(name) {
  if (__memo[name]) return __memo[name];
  var sh = sheet_(name);
  var cols = SCHEMA[name].cols;
  var last = sh.getLastRow();
  var out = [];
  if (last >= 2) {
    var values = sh.getRange(2, 1, last - 1, cols.length).getValues();
    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      if (row[0] === '' || row[0] === null) continue; // blank row
      var o = { _row: i + 2 };
      for (var c = 0; c < cols.length; c++) o[cols[c][0]] = fromCell_(cols[c][1], row[c]);
      out.push(o);
    }
  }
  __memo[name] = out;
  return out;
}

function findBy_(name, col, value) {
  var rows = readAll_(name);
  for (var i = 0; i < rows.length; i++) if (String(rows[i][col]) === String(value)) return rows[i];
  return null;
}

function filterBy_(name, col, value) {
  return readAll_(name).filter(function (r) { return String(r[col]) === String(value); });
}

function objToRow_(name, obj) {
  return SCHEMA[name].cols.map(function (c) { return toCell_(c[1], obj[c[0]]); });
}

function requireLock_() { if (__lockDepth === 0) throw new Error('Write outside lock'); }

/** Appends records. Returns them with _row set. */
function appendRows_(name, objs) {
  requireLock_();
  if (!objs.length) return objs;
  var sh = sheet_(name);
  var start = sh.getLastRow() + 1;
  var values = objs.map(function (o) { return objToRow_(name, o); });
  sh.getRange(start, 1, values.length, values[0].length).setValues(values);
  objs.forEach(function (o, i) { o._row = start + i; });
  delete __memo[name];
  return objs;
}

function appendRow_(name, obj) { return appendRows_(name, [obj])[0]; }

/** Writes the whole record back to its row. */
function updateRow_(name, obj) {
  requireLock_();
  if (!obj._row) throw new Error('updateRow_ without _row');
  var values = [objToRow_(name, obj)];
  sheet_(name).getRange(obj._row, 1, 1, values[0].length).setValues(values);
  delete __memo[name];
  return obj;
}

/** Creates any missing sheet or column. Never deletes data. */
function initDatabase_() {
  var ss = ss_();
  Object.keys(SCHEMA).forEach(function (name) {
    var cols = colNames_(name);
    var sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, cols.length).setValues([cols]);
    } else {
      var lastCol = Math.max(sh.getLastColumn(), 1);
      var have = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
      if (have.join('') === '') {
        sh.getRange(1, 1, 1, cols.length).setValues([cols]);
      } else {
        // Columns must stay in schema order: refuse to guess if an existing header differs.
        for (var i = 0; i < cols.length; i++) {
          if (have[i] === undefined || have[i] === '') sh.getRange(1, i + 1).setValue(cols[i]);
          else if (have[i] !== cols[i]) throw new Error('Sheet ' + name + ' column ' + (i + 1) + ' is "' + have[i] + '" but should be "' + cols[i] + '". Fix the header and run setup again.');
        }
      }
    }
    try {
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#1F4D3A').setFontColor('#FFFFFF');
      // Text columns as plain text so input can never become a formula or a date.
      SCHEMA[name].cols.forEach(function (c, idx) {
        if (c[1] === 's') sh.getRange(2, idx + 1, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('@');
      });
    } catch (e) { /* formatting is cosmetic */ }
  });
  var def = ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
  clearMemo_();
}

/* ------------------------- request helpers ------------------------ */

/** Cache-backed fixed-window rate limit. Throws RATE_LIMIT when exceeded. */
function rateLimit_(bucket, max, windowSec) {
  var cache = CacheService.getScriptCache();
  var key = 'rl_' + Utilities.base64EncodeWebSafe(bucket).slice(0, 180);
  var n = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(n), windowSec);
  if (n > max) throw appError_('Too many requests. Please wait a minute and try again.', 'RATE_LIMIT');
}

/** Large JSON in CacheService (100KB/value limit) split into chunks. */
function cachePutBig_(key, obj, ttl) {
  var json = JSON.stringify(obj);
  var cache = CacheService.getScriptCache();
  var size = 90000, parts = {};
  var n = Math.ceil(json.length / size) || 1;
  for (var i = 0; i < n; i++) parts[key + '_' + i] = json.slice(i * size, (i + 1) * size);
  parts[key + '_n'] = String(n);
  try { cache.putAll(parts, ttl); } catch (e) { console.warn('cache put failed: ' + e); }
}

function cacheGetBig_(key) {
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get(key + '_n') || 0);
  if (!n) return null;
  var keys = [];
  for (var i = 0; i < n; i++) keys.push(key + '_' + i);
  var got = cache.getAll(keys);
  var json = '';
  for (var j = 0; j < n; j++) { if (got[keys[j]] === undefined || got[keys[j]] === null) return null; json += got[keys[j]]; }
  try { return JSON.parse(json); } catch (e) { return null; }
}

function cacheRemoveBig_(key) {
  var cache = CacheService.getScriptCache();
  var n = Number(cache.get(key + '_n') || 0);
  var keys = [key + '_n'];
  for (var i = 0; i < n; i++) keys.push(key + '_' + i);
  cache.removeAll(keys);
}
