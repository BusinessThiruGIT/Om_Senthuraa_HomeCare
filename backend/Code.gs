/**
 * Code.gs: web entry points and one-time maintenance functions.
 *
 * Deploy as a web app: Execute as = Me, Who has access = Anyone.
 * The website calls POST <exec URL> with Content-Type text/plain and a JSON body.
 * Razorpay webhooks call POST <exec URL>?hook=razorpay&key=<RAZORPAY_WEBHOOK_TOKEN>.
 */

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'catalog') return jsonOut_(handle_({ action: 'catalog.get' }));
  return jsonOut_({ ok: true, data: { service: APP.NAME + ' API', env: env_() } });
}

function doPost(e) {
  var p = (e && e.parameter) || {};
  var body = e && e.postData ? e.postData.contents : '';
  if (p.hook === 'razorpay') return jsonOut_(razorpayWebhook_(p.key, body));
  var req;
  try { req = JSON.parse(body || '{}'); } catch (err) { return jsonOut_({ ok: false, error: { code: 'BAD_REQUEST', message: 'Invalid request.' } }); }
  return jsonOut_(handle_(req));
}

/* ------------------------------------------------------------------ */
/*  Maintenance (run from the Apps Script editor as the owner)        */
/* ------------------------------------------------------------------ */

function assertOwner_() {
  // Web requests run handle_() only; these functions are not routed. This extra check stops a
  // future route from accidentally exposing them.
  if (__lockDepth > 0) throw new Error('Maintenance functions cannot run inside a request.');
}

/**
 * Creates (or upgrades) the spreadsheet, sheets, default settings and content keys, the upload
 * folder, the build token and the time triggers. Safe to run again: never deletes data.
 */
function setup() {
  assertOwner_();
  var id = getProp_(PROP.SHEET_ID);
  if (!id) {
    var ss = SpreadsheetApp.create(APP.SPREADSHEET_TITLE);
    setProp_(PROP.SHEET_ID, ss.getId());
  }
  if (!getProp_(PROP.ENV)) setProp_(PROP.ENV, 'dev');
  if (!getProp_(PROP.BUILD_TOKEN)) setProp_(PROP.BUILD_TOKEN, randomHex_(48));
  if (!getProp_(PROP.RAZORPAY_WEBHOOK_TOKEN)) setProp_(PROP.RAZORPAY_WEBHOOK_TOKEN, randomHex_(40));
  withLock_(function () {
    initDatabase_();
    var have = {};
    readAll_('Settings').forEach(function (s) { have[s.Setting_Key] = true; });
    var add = DEFAULT_SETTINGS.filter(function (s) { return !have[s[0]]; }).map(function (s) {
      return { Setting_Key: s[0], Setting_Value: s[1], Description: s[2], Updated_At: nowStamp_() };
    });
    if (add.length) appendRows_('Settings', add);
    var haveC = {};
    readAll_('Content').forEach(function (c) { haveC[c.Content_Key] = true; });
    var addC = DEFAULT_CONTENT.filter(function (c) { return !haveC[c[0]]; }).map(function (c) {
      return { Content_Key: c[0], Title: c[1], Body: '', Approved: false, Updated_At: nowStamp_(), Updated_By: 'setup' };
    });
    if (addC.length) appendRows_('Content', addC);
  });
  ensureUploadFolder_();
  installTriggers_();
  invalidateCatalog_();
  var admin = ensureFirstOwner_();
  Logger.log('Spreadsheet: ' + ss_().getUrl());
  Logger.log('Environment: ' + env_());
  if (admin) Logger.log('FIRST ADMIN created: ' + admin.email + '  temporary password: ' + admin.temp + '  (you must change it at first sign-in)');
  Logger.log('Razorpay webhook URL: <web app exec URL>?hook=razorpay&key=' + getProp_(PROP.RAZORPAY_WEBHOOK_TOKEN));
  Logger.log('Next: run seedFromDrive() to create draft products from the Drive photo folders.');
}

function ensureFirstOwner_() {
  return withLock_(function () {
    if (readAll_('Admin_Users').length) return null;
    var email = '';
    try { email = Session.getEffectiveUser().getEmail(); } catch (e) { email = ''; }
    if (!email) email = 'owner@example.invalid';
    var temp = tempPassword_();
    var rec = { User_ID: newId_('user'), Name: 'Store Owner', Email: email.toLowerCase(), Role: 'Owner', Status: 'Active', Created_At: nowStamp_() };
    setPassword_(rec, temp, true);
    appendRow_('Admin_Users', rec);
    return { email: rec.Email, temp: temp };
  });
}

/** Writes a new temporary password for the given admin email to the log. */
function resetAdminPassword(email) {
  assertOwner_();
  email = String(email || Session.getEffectiveUser().getEmail()).toLowerCase();
  var temp = tempPassword_();
  withLock_(function () {
    var u = readAll_('Admin_Users').filter(function (x) { return x.Email.toLowerCase() === email; })[0];
    if (!u) throw new Error('No admin with email ' + email);
    setPassword_(u, temp, true);
    u.Status = 'Active';
    updateRow_('Admin_Users', u);
  });
  Logger.log('Temporary password for ' + email + ': ' + temp);
}

function ensureUploadFolder_() {
  var id = getProp_(PROP.UPLOAD_FOLDER_ID);
  if (id) { try { DriveApp.getFolderById(id); return id; } catch (e) { /* recreate */ } }
  var f = DriveApp.createFolder(APP.UPLOAD_FOLDER);
  setProp_(PROP.UPLOAD_FOLDER_ID, f.getId());
  return f.getId();
}

function installTriggers_() {
  var want = { reconcileJob: true, publishIfDirtyJob: true, dailyBackupJob: true };
  ScriptApp.getProjectTriggers().forEach(function (t) { if (want[t.getHandlerFunction()]) delete want[t.getHandlerFunction()]; });
  if (want.reconcileJob) ScriptApp.newTrigger('reconcileJob').timeBased().everyMinutes(10).create();
  if (want.publishIfDirtyJob) ScriptApp.newTrigger('publishIfDirtyJob').timeBased().everyMinutes(15).create();
  if (want.dailyBackupJob) ScriptApp.newTrigger('dailyBackupJob').timeBased().everyDays(1).atHour(2).create();
}

/** Time trigger: confirm late payments, release expired stock holds. */
function reconcileJob() {
  try { reconcilePendingPayments_(); } catch (e) { console.error('reconcile failed: ' + (e && e.stack || e)); }
}

/** Time trigger: rebuild the website once after a burst of catalogue edits. */
function publishIfDirtyJob() {
  if (getProp_(PROP.SITE_DIRTY) === 'TRUE') sitePublish_(null, false);
}

/** Time trigger: daily copy of the spreadsheet into a "Backups" folder, keeping the last 30. */
function dailyBackupJob() {
  var file = DriveApp.getFileById(getProp_(PROP.SHEET_ID));
  var it = DriveApp.getFoldersByName('OMS Backups');
  var folder = it.hasNext() ? it.next() : DriveApp.createFolder('OMS Backups');
  file.makeCopy(APP.SPREADSHEET_TITLE + ' backup ' + today_(), folder);
  var copies = [], files = folder.getFiles();
  while (files.hasNext()) copies.push(files.next());
  copies.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  copies.slice(30).forEach(function (f) { f.setTrashed(true); });
}

/** Prints the Script Properties that are set (secrets masked to the last 4 characters). */
function showConfig() {
  var props = PropertiesService.getScriptProperties().getProperties();
  Object.keys(props).sort().forEach(function (k) {
    var v = String(props[k]);
    var secret = /SECRET|PASSWORD|TOKEN|HOOK/.test(k);
    Logger.log(k + ' = ' + (secret ? '****' + v.slice(-4) : v));
  });
}
