/**
 * SecurityService.gs: admin passwords, sessions, roles and the audit log.
 * Adapted from ShopBook's Authentication.gs (salted HMAC-SHA256, lockout, server-side sessions).
 */

function hashPassword_(password, salt) {
  var h = salt + ':' + password;
  for (var i = 0; i < HASH_ITERATIONS; i++) h = Utilities.base64Encode(Utilities.computeHmacSha256Signature(h, salt + password));
  return h;
}

function validatePasswordPolicy_(pw) {
  if (pw.length < 10) throw appError_('Password must be at least 10 characters.');
  if (pw.length > 128) throw appError_('Password is too long.');
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) throw appError_('Password must contain letters and numbers.');
}

function setPassword_(u, password, mustChange) {
  u.Salt = randomHex_(32);
  u.Password_Hash = hashPassword_(password, u.Salt);
  u.Must_Change_Password = !!mustChange;
}

function tempPassword_() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  var hex = randomHex_(24), out = '';
  for (var i = 0; i < 12; i++) out += chars.charAt(parseInt(hex.substr(i * 2, 2), 16) % chars.length);
  return out + '7k';
}

function permsFor_(role) { return ROLE_PERMS[role] || []; }

/* ----------------------------- sessions ---------------------------- */

function createSession_(user) {
  var token = randomHex_(64);
  CacheService.getScriptCache().put('sess_' + token, JSON.stringify({ uid: user.User_ID, created: Date.now() }), SESSION_SECONDS);
  return token;
}

/** Validates the token and re-reads the user, so deactivation takes effect immediately. */
function requireSession_(token) {
  var expired = appError_('Your session has expired. Please sign in again.', 'AUTH');
  if (!/^[a-f0-9]{64}$/.test(String(token || ''))) throw expired;
  var raw = CacheService.getScriptCache().get('sess_' + token);
  if (!raw) throw expired;
  var sess = JSON.parse(raw);
  var u = findBy_('Admin_Users', 'User_ID', sess.uid);
  if (!u || u.Status !== 'Active') { CacheService.getScriptCache().remove('sess_' + token); throw expired; }
  return { id: u.User_ID, name: u.Name, email: u.Email, role: u.Role, mustChange: u.Must_Change_Password, perms: permsFor_(u.Role) };
}

function publicUser_(u) { return { id: u.id, name: u.name, email: u.email, role: u.role, mustChange: !!u.mustChange, perms: u.perms }; }

/* ------------------------------ routes ----------------------------- */

function authLogin_(ctx, d) {
  var email = vEmail_(d.email, 'Email', true);
  var password = String(d.password || '');
  if (!password || password.length > 128) throw appError_('Invalid email or password.', 'AUTH_FAILED');
  var cache = CacheService.getScriptCache();
  var failKey = 'fail_' + Utilities.base64EncodeWebSafe(email).slice(0, 150);
  var fails = Number(cache.get(failKey) || 0);
  if (fails >= MAX_FAILED_LOGINS) throw appError_('Too many failed attempts. Try again in 15 minutes.', 'LOCKED');
  var rec = readAll_('Admin_Users').filter(function (u) { return u.Email.toLowerCase() === email; })[0];
  var ok = rec && rec.Status === 'Active' && rec.Password_Hash && safeEquals_(hashPassword_(password, rec.Salt), rec.Password_Hash);
  if (!ok) {
    cache.put(failKey, String(fails + 1), LOCKOUT_SECONDS);
    audit_({ email: email }, 'LOGIN_FAILED', 'Admin_User', rec ? rec.User_ID : '-', '');
    throw appError_('Invalid email or password.', 'AUTH_FAILED');
  }
  cache.remove(failKey);
  withLock_(function () {
    var fresh = findBy_('Admin_Users', 'User_ID', rec.User_ID);
    fresh.Last_Login = nowStamp_();
    updateRow_('Admin_Users', fresh);
  });
  var token = createSession_(rec);
  var user = { id: rec.User_ID, name: rec.Name, email: rec.Email, role: rec.Role, mustChange: rec.Must_Change_Password, perms: permsFor_(rec.Role) };
  audit_(user, 'LOGIN', 'Admin_User', rec.User_ID, '');
  return { token: token, user: publicUser_(user) };
}

function authMe_(ctx) { return { user: publicUser_(ctx.user) }; }

function authLogout_(ctx) {
  CacheService.getScriptCache().remove('sess_' + ctx.token);
  return { ok: true };
}

function authChangePassword_(ctx, d) {
  var cur = String(d.currentPassword || ''), next = String(d.newPassword || '');
  validatePasswordPolicy_(next);
  if (cur === next) throw appError_('The new password must be different.');
  withLock_(function () {
    var u = findBy_('Admin_Users', 'User_ID', ctx.user.id);
    if (!safeEquals_(hashPassword_(cur, u.Salt), u.Password_Hash)) throw appError_('Your current password is not correct.');
    setPassword_(u, next, false);
    updateRow_('Admin_Users', u);
  });
  audit_(ctx.user, 'PASSWORD_CHANGED', 'Admin_User', ctx.user.id, '');
  return { ok: true };
}

function usersList_() {
  return readAll_('Admin_Users').map(function (u) {
    return { id: u.User_ID, name: u.Name, email: u.Email, role: u.Role, status: u.Status, lastLogin: u.Last_Login };
  });
}

function usersSave_(ctx, d) {
  var name = vStr_(d.name, 'Name', { required: true, max: 80 });
  var email = vEmail_(d.email, 'Email', true);
  var role = vOneOf_(d.role, Object.keys(ROLE_PERMS), 'role');
  var status = vOneOf_(d.status || 'Active', ['Active', 'Inactive'], 'status');
  var temp = null;
  var saved = withLock_(function () {
    var all = readAll_('Admin_Users');
    var clash = all.filter(function (u) { return u.Email.toLowerCase() === email && u.User_ID !== d.id; })[0];
    if (clash) throw appError_('Another admin already uses this email.');
    if (d.id) {
      var u = findBy_('Admin_Users', 'User_ID', vId_(d.id, 'user'));
      if (!u) throw appError_('User not found.', 'NOT_FOUND');
      if (u.User_ID === ctx.user.id && (status !== 'Active' || role !== u.Role)) throw appError_('You cannot change your own role or deactivate yourself.');
      var owners = all.filter(function (x) { return x.Role === 'Owner' && x.Status === 'Active' && x.User_ID !== u.User_ID; });
      if (u.Role === 'Owner' && (role !== 'Owner' || status !== 'Active') && !owners.length) throw appError_('At least one active Owner is required.');
      u.Name = name; u.Email = email; u.Role = role; u.Status = status;
      return updateRow_('Admin_Users', u);
    }
    temp = tempPassword_();
    var rec = { User_ID: newId_('user'), Name: name, Email: email, Role: role, Status: status, Created_At: nowStamp_() };
    setPassword_(rec, temp, true);
    return appendRow_('Admin_Users', rec);
  });
  audit_(ctx.user, d.id ? 'USER_UPDATED' : 'USER_CREATED', 'Admin_User', saved.User_ID, email + ' ' + role + ' ' + status);
  return { id: saved.User_ID, tempPassword: temp };
}

function usersResetPassword_(ctx, d) {
  var temp = tempPassword_();
  withLock_(function () {
    var u = findBy_('Admin_Users', 'User_ID', vId_(d.id, 'user'));
    if (!u) throw appError_('User not found.', 'NOT_FOUND');
    setPassword_(u, temp, true);
    updateRow_('Admin_Users', u);
  });
  audit_(ctx.user, 'USER_PASSWORD_RESET', 'Admin_User', d.id, '');
  return { tempPassword: temp };
}

/* ------------------------------- audit ----------------------------- */

/** Append-only audit trail. Never throws (an audit failure must not break the request). */
function audit_(user, action, entity, entityId, details) {
  try {
    withLock_(function () {
      appendRow_('Audit_Log', {
        Log_ID: 'LOG' + fmt_(new Date(), 'yyMMddHHmmss') + randomHex_(4).toUpperCase(),
        Timestamp: nowStamp_(), User: (user && (user.email || user.id)) || 'system',
        Action: action, Entity: entity, Entity_ID: String(entityId || ''), Details: String(details || '').slice(0, 1000)
      });
    });
  } catch (e) { console.error('audit failed: ' + e); }
}

function auditList_(ctx, d) {
  var rows = readAll_('Audit_Log').slice(-500).reverse();
  var q = String(d.q || '').toLowerCase();
  if (q) rows = rows.filter(function (r) { return (r.Action + ' ' + r.Entity_ID + ' ' + r.User + ' ' + r.Details).toLowerCase().indexOf(q) >= 0; });
  return rows.slice(0, 200).map(function (r) { return { at: r.Timestamp, user: r.User, action: r.Action, entity: r.Entity, entityId: r.Entity_ID, details: r.Details }; });
}
