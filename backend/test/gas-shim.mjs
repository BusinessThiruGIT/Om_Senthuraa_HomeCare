// In-memory Google Apps Script runtime for running the REAL backend .gs files under Node.
// Used by the automated tests (run-tests.mjs) and the local dev API (dev-server.mjs).
// It mimics the Apps Script services the backend uses; it is not a full implementation.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const BACKEND_DIR = path.resolve(HERE, '..');

const toSigned = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
const toBuf = (v) => (Array.isArray(v) ? Buffer.from(v.map((b) => b & 0xff)) : Buffer.from(String(v), 'utf8'));

export function createGas(opts = {}) {
  let offsetMs = 0;
  const realNow = Date.now;
  class FakeDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super(realNow() + offsetMs); }
    static now() { return realNow() + offsetMs; }
  }

  /* ---------------- Sheets ---------------- */
  const spreadsheets = opts.db || {};
  const mkRange = (sheet, r, c, nr = 1, nc = 1) => {
    const self = {
      getValues() {
        const out = [];
        for (let i = 0; i < nr; i++) {
          const row = sheet.data[r - 1 + i] || [];
          const vals = [];
          for (let j = 0; j < nc; j++) { const v = row[c - 1 + j]; vals.push(v === undefined || v === null ? '' : v); }
          out.push(vals);
        }
        return out;
      },
      getValue() { return self.getValues()[0][0]; },
      setValues(vals) {
        if (vals.length !== nr || vals.some((row) => row.length !== nc)) throw new Error(`setValues size mismatch: range ${nr}x${nc}, data ${vals.length}x${vals[0] && vals[0].length}`);
        for (let i = 0; i < nr; i++) {
          const ri = r - 1 + i;
          while (sheet.data.length <= ri) sheet.data.push([]);
          for (let j = 0; j < nc; j++) {
            let v = vals[i][j];
            if (v instanceof Date) v = v.toISOString();
            sheet.data[ri][c - 1 + j] = v;
          }
        }
        return self;
      },
      setValue(v) { return self.setValues([[v]]); }
    };
    return new Proxy(self, { get: (t, k) => (k in t ? t[k] : () => t) }); // formatting calls are no-ops
  };
  const mkSheet = (name, store) => {
    const s = store || { name, data: [] };
    return new Proxy({
      _store: s,
      getName: () => s.name,
      getLastRow() { let n = s.data.length; while (n > 0 && (!s.data[n - 1] || s.data[n - 1].every((v) => v === '' || v === undefined || v === null))) n--; return n; },
      getLastColumn: () => s.data.reduce((m, r) => Math.max(m, (r || []).length), 0),
      getMaxRows: () => Math.max(s.data.length, 1000),
      getRange: (r, c, nr, nc) => mkRange(s, r, c, nr, nc)
    }, { get: (t, k) => (k in t ? t[k] : () => t) });
  };
  const mkSpreadsheet = (id) => {
    const book = spreadsheets[id];
    return {
      getId: () => id,
      getUrl: () => `https://docs.google.com/spreadsheets/d/${id}/edit`,
      getSheetByName: (n) => (book.sheets[n] ? mkSheet(n, book.sheets[n]) : null),
      insertSheet: (n) => { book.sheets[n] = { name: n, data: [] }; return mkSheet(n, book.sheets[n]); },
      getSheets: () => Object.keys(book.sheets).map((n) => mkSheet(n, book.sheets[n])),
      deleteSheet: (sh) => { delete book.sheets[sh.getName()]; }
    };
  };
  const SpreadsheetApp = {
    create(title) { const id = 'sheet_' + crypto.randomBytes(6).toString('hex'); spreadsheets[id] = { title, sheets: { Sheet1: { name: 'Sheet1', data: [] } } }; return mkSpreadsheet(id); },
    openById(id) { if (!spreadsheets[id]) throw new Error('No spreadsheet ' + id); return mkSpreadsheet(id); },
    flush() {}
  };

  /* ---------------- Cache / Properties / Lock ---------------- */
  const cache = new Map();
  const cget = (k) => { const e = cache.get(k); if (!e) return null; if (e.exp < FakeDate.now()) { cache.delete(k); return null; } return e.v; };
  const cput = (k, v, ttl = 600) => { v = String(v); if (v.length > 100 * 1024) throw new Error('Argument too large: value'); cache.set(k, { v, exp: FakeDate.now() + Math.min(ttl, 21600) * 1000 }); };
  const scriptCache = {
    get: cget, put: cput, remove: (k) => cache.delete(k),
    getAll: (keys) => Object.fromEntries(keys.map((k) => [k, cget(k)]).filter(([, v]) => v !== null)),
    putAll: (obj, ttl) => Object.entries(obj).forEach(([k, v]) => cput(k, v, ttl)),
    removeAll: (keys) => keys.forEach((k) => cache.delete(k))
  };
  const props = opts.props || {};
  const scriptProps = {
    getProperty: (k) => (k in props ? props[k] : null),
    setProperty: (k, v) => { props[k] = String(v); return scriptProps; },
    getProperties: () => ({ ...props }),
    deleteProperty: (k) => { delete props[k]; return scriptProps; }
  };
  const lockState = { held: false, forceBusy: false };
  const lock = {
    tryLock: () => { if (lockState.forceBusy || lockState.held) return false; lockState.held = true; return true; },
    waitLock: () => { lockState.held = true; },
    releaseLock: () => { lockState.held = false; }
  };

  /* ---------------- Utilities ---------------- */
  const tzParts = (d, tz) => {
    const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    return Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
  };
  const Utilities = {
    getUuid: () => crypto.randomUUID(),
    formatDate(d, tz, pattern) {
      const p = tzParts(d, tz);
      const map = { yyyy: p.year, yy: p.year.slice(2), MM: p.month, dd: p.day, HH: p.hour, mm: p.minute, ss: p.second };
      return pattern.replace(/yyyy|yy|MM|dd|HH|mm|ss/g, (t) => map[t]);
    },
    DigestAlgorithm: { SHA_256: 'sha256', MD5: 'md5' },
    computeDigest: (alg, v) => toSigned(crypto.createHash(alg).update(toBuf(v)).digest()),
    computeHmacSha256Signature: (v, key) => toSigned(crypto.createHmac('sha256', toBuf(key)).update(toBuf(v)).digest()),
    base64Encode: (v) => toBuf(v).toString('base64'),
    base64EncodeWebSafe: (v) => toBuf(v).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    base64Decode: (s) => toSigned(Buffer.from(s, 'base64')),
    newBlob: (bytes, mime, name) => mkBlob(toBuf(bytes), mime, name),
    sleep: () => {}
  };
  const mkBlob = (buf, mime, name) => ({ getBytes: () => toSigned(buf), getContentType: () => mime, getName: () => name, _buf: buf });

  /* ---------------- Drive ---------------- */
  const drive = opts.drive || { files: {}, folders: {} };
  const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
  const mkFile = (id) => {
    const f = drive.files[id];
    return { getId: () => id, getName: () => f.name, getMimeType: () => f.mimeType, getBlob: () => mkBlob(Buffer.from(f.content || 'img'), f.mimeType, f.name),
      getDateCreated: () => new FakeDate(f.created || 0), setTrashed: (t) => { f.trashed = t; }, makeCopy: (n) => ({ getId: () => 'copy' }) };
  };
  const mkFolder = (id) => {
    const fo = drive.folders[id];
    if (!fo) throw new Error('No folder ' + id);
    return {
      getId: () => id, getName: () => fo.name,
      getFiles: () => iter(Object.keys(drive.files).filter((k) => drive.files[k].parent === id && !drive.files[k].trashed).map(mkFile)),
      getFolders: () => iter(Object.keys(drive.folders).filter((k) => drive.folders[k].parent === id).map(mkFolder)),
      createFile: (blob) => { const fid = 'up_' + crypto.randomBytes(8).toString('hex'); drive.files[fid] = { name: blob.getName(), mimeType: blob.getContentType(), parent: id, content: blob._buf }; return mkFile(fid); }
    };
  };
  const DriveApp = {
    getFolderById: mkFolder,
    getFileById: (id) => { if (!drive.files[id]) throw new Error('No file ' + id); return mkFile(id); },
    createFolder: (name) => { const id = 'fold_' + crypto.randomBytes(6).toString('hex'); drive.folders[id] = { name, parent: 'root' }; return mkFolder(id); },
    getFoldersByName: (name) => iter(Object.keys(drive.folders).filter((k) => drive.folders[k].name === name).map(mkFolder))
  };

  /* ---------------- UrlFetch (pluggable) ---------------- */
  const fetchHandlers = [];
  const fetchLog = [];
  const UrlFetchApp = {
    fetch(url, o = {}) {
      fetchLog.push({ url, method: (o.method || 'get').toLowerCase(), payload: o.payload, headers: o.headers });
      for (const h of fetchHandlers) {
        const r = h(url, o);
        if (r) {
          const body = typeof r.body === 'string' ? r.body : JSON.stringify(r.body ?? {});
          return { getResponseCode: () => r.code ?? 200, getContentText: () => body, getBlob: () => mkBlob(r.buf || Buffer.from(body), r.mime || 'application/json', 'x') };
        }
      }
      throw new Error('UrlFetchApp: no handler for ' + url);
    }
  };

  const mail = [];
  const mailState = { fail: false };
  const logs = [];
  const triggers = [];
  const trig = { timeBased: () => trig, everyMinutes: () => trig, everyDays: () => trig, atHour: () => trig, create: () => triggers.push(trig) };

  const context = {
    Date: FakeDate,
    console: opts.quiet ? { log() {}, warn() {}, error() {}, info() {} } : console,
    Logger: { log: (m) => logs.push(String(m)) },
    SpreadsheetApp,
    CacheService: { getScriptCache: () => scriptCache },
    PropertiesService: { getScriptProperties: () => scriptProps },
    LockService: { getScriptLock: () => lock },
    Utilities,
    Session: { getScriptTimeZone: () => 'Asia/Kolkata', getEffectiveUser: () => ({ getEmail: () => opts.ownerEmail || 'owner@test.local' }) },
    ContentService: { createTextOutput: (s) => ({ content: s, setMimeType() { return this; }, getContent() { return s; } }), MimeType: { JSON: 'json' } },
    UrlFetchApp,
    MailApp: { sendEmail: (m) => { if (mailState.fail) throw new Error('Mail quota exceeded'); mail.push(m); } },
    DriveApp,
    ScriptApp: { getOAuthToken: () => 'test-oauth-token', getProjectTriggers: () => triggers.map((t) => ({ getHandlerFunction: () => 'x' })), newTrigger: () => trig }
  };
  vm.createContext(context);
  const files = fs.readdirSync(BACKEND_DIR).filter((f) => f.endsWith('.gs')).sort();
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(BACKEND_DIR, f), 'utf8'), context, { filename: f });

  return {
    g: context,
    call: (action, payload, extra = {}) => context.handle_({ action, payload, ...extra }),
    advance: (ms) => { offsetMs += ms; },
    spreadsheets, props, drive, cache, mail, mailState, logs, lockState, fetchHandlers, fetchLog,
    sheetRows(name) {
      const id = props.SHEET_ID; const s = spreadsheets[id].sheets[name];
      const [head, ...rows] = s.data;
      return rows.filter((r) => r && r[0] !== '' && r[0] !== undefined).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
    }
  };
}

/** Fake Razorpay API. Returns helpers to simulate customer payments. */
export function installRazorpayMock(gas, keyId = 'rzp_test_LOCALDEV0000', secret = 'local_dev_secret_not_real') {
  gas.props.RAZORPAY_KEY_ID = keyId;
  gas.props.RAZORPAY_KEY_SECRET = secret;
  const orders = {}, payments = {};
  let n = 0;
  gas.fetchHandlers.push((url, o) => {
    if (!url.startsWith('https://api.razorpay.com')) return null;
    const method = (o.method || 'get').toLowerCase();
    const p = url.replace('https://api.razorpay.com', '');
    const body = o.payload ? JSON.parse(o.payload) : {};
    let m;
    if (method === 'post' && p === '/v1/orders') {
      const id = 'order_' + (++n).toString().padStart(6, '0') + crypto.randomBytes(3).toString('hex');
      orders[id] = { id, amount: body.amount, currency: body.currency, receipt: body.receipt, status: 'created' };
      return { body: orders[id] };
    }
    if ((m = p.match(/^\/v1\/orders\/([^/]+)\/payments$/))) return { body: { items: Object.values(payments).filter((x) => x.order_id === m[1]) } };
    if ((m = p.match(/^\/v1\/payments\/([^/]+)\/capture$/))) { payments[m[1]].status = 'captured'; return { body: payments[m[1]] }; }
    if ((m = p.match(/^\/v1\/payments\/([^/]+)\/refund$/))) return { body: { id: 'rfnd_' + crypto.randomBytes(5).toString('hex'), amount: body.amount } };
    if ((m = p.match(/^\/v1\/payments\/([^/]+)$/))) return payments[m[1]] ? { body: payments[m[1]] } : { code: 400, body: { error: { description: 'not found' } } };
    return { code: 404, body: { error: { description: 'unknown' } } };
  });
  const sign = (orderId, payId) => crypto.createHmac('sha256', secret).update(orderId + '|' + payId).digest('hex');
  return {
    orders, payments, sign,
    /** Customer pays. status: captured | authorized | created | failed. amount defaults to the order amount (paise). */
    pay(rzpOrderId, { status = 'captured', amount } = {}) {
      const id = 'pay_' + crypto.randomBytes(7).toString('hex');
      payments[id] = { id, order_id: rzpOrderId, amount: amount ?? orders[rzpOrderId].amount, currency: 'INR', status, method: 'upi', acquirer_data: { rrn: '1234' } };
      return { razorpay_order_id: rzpOrderId, razorpay_payment_id: id, razorpay_signature: sign(rzpOrderId, id) };
    }
  };
}

/** The real "OM Senthuraa" Drive layout (names/IDs from the shared folder), for seed tests and local dev. */
export function realDriveLayout() {
  const drive = { folders: { '1Esm36wn_jid3Dvuzk8hVVA6QRDER8iIQ': { name: 'OM Senthuraa', parent: 'root' } }, files: {} };
  const root = '1Esm36wn_jid3Dvuzk8hVVA6QRDER8iIQ';
  const folders = {
    '1FscKXJjfLSsyWLv5ruP4FgO1xrbYmx__': ['Agarbatti', {
      '1E3dv1ztrDw0Kf7Xx75lugXvr9s-Swzzj': '03 - All Flavours.jpg', '1J53IN8zlTg_axXDxddSYJV_FtBUov6tT': 'Jasmine.jpg',
      '1uqcWlC30szaaJEdh80mBN-vob2l1yVn2': 'Black Forest.jpg', '1h9ulInqCXj-GZwCNFux6g1pWINz4s_b4': 'Sandal.jpg', '1lOq4xJeWpWNQu3aMFOccRMuGJFnXSdXn': 'Rose.jpg',
      '1iRtdfV3rXwfR0Kt_rFz2ReUt08DUNGPT': 'Lavender.jpg', '1GnVyHeZd1z2tZGQlF2PU9PBVxPWWvqt2': 'Pineapple.jpg',
      '1iCSvYmtYCdUGwFMxlillcPtAzMgWm3lz': '01 - Dheep Cone ( Saambarani ).jpg', '15ky3pemojvBgPMmeBaPHg4PbvWdleMI0': '02 - Panja Kavya Vilakku.jpg' }],
    '1rGr-0iSU8B2Xf4cPGKN89GbG0kVnz2SN': ['Soap', {
      '17WC17C0BRqnWIi1qpjYb9ZnizqmTpvsL': 'herbal soaps.jpg', '1-MqTstrN2J_kxsWyvN-E9Nr1qAeBhHFK': 'potato with aloevera.jpg',
      '1f0H1flDbZAOemGt6cUlQvFoKMom83RpQ': 'beet root with rose.jpg', '1pVxT_8kJecEH2C1JenIPisGe_cC7G_u5': 'grape wine soap.jpg', '1Oe5m_eo2lda3bGtDor7HNHN9GTXI3rO7': 'Honey with Lemon.jpg' }],
    '1dCNiRyrD8Oocwy9dSQUPlTnuWkVUdtSC': ['Herbal', { '1Cn_oAiIB3mxlVvXcM68hlQgGxqdSY0Q5': 'herbal wonder oil.jpg', '1rTDdr0C2cMehlQSJg4gaNqtT1bOZnnOH': 'herbal shampoo.jpg' }],
    '1MMR8w_inmaNk25pnaegRd3Gk8SF6SG1u': ['Home Products', { '115EicQwx03-r2QgBSm15sYALrYX9vsiy': 'Fabric Whitener.jpg', '1eWvrckaEGYcDu2wDWuWoWr4x-1kP70x2': 'Dish wash gel.jpg' }]
  };
  for (const [fid, [name, files]] of Object.entries(folders)) {
    drive.folders[fid] = { name, parent: root };
    for (const [id, fname] of Object.entries(files)) drive.files[id] = { name: fname, mimeType: 'image/jpeg', parent: fid };
  }
  return drive;
}
