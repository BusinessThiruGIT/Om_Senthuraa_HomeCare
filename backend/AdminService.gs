/**
 * AdminService.gs: settings, editable content, the public catalogue cache, site publishing,
 * the dashboard, contact messages and newsletter sign-ups.
 */

/* ------------------------------ settings --------------------------- */

var __settings = null;

function getSettings_() {
  if (__settings) return __settings;
  var map = {};
  DEFAULT_SETTINGS.forEach(function (s) { map[s[0]] = s[1]; });
  readAll_('Settings').forEach(function (r) { map[r.Setting_Key] = r.Setting_Value; });
  __settings = map;
  return map;
}
function invalidateSettings_() { __settings = null; }
function setting_(k) { var v = getSettings_()[k]; return v === undefined || v === null ? '' : String(v).trim(); }
function settingBool_(k) { return setting_(k).toUpperCase() === 'TRUE'; }
/** Number or null when blank (blank means "not configured", never silently 0). */
function settingNum_(k) { var s = setting_(k); if (s === '') return null; var n = Number(s); return isFinite(n) ? n : null; }

function publicSettings_() {
  var out = {};
  DEFAULT_SETTINGS.forEach(function (s) { if (s[3]) out[s[0]] = setting_(s[0]); });
  return out;
}

function settingsAdminGet_() {
  var rows = {};
  readAll_('Settings').forEach(function (r) { rows[r.Setting_Key] = r; });
  return {
    settings: DEFAULT_SETTINGS.map(function (s) {
      var r = rows[s[0]];
      return { key: s[0], value: r ? r.Setting_Value : s[1], description: s[2], isPublic: !!s[3], updatedAt: r ? r.Updated_At : '' };
    }),
    integrations: integrationStatus_()
  };
}

/** What is configured (never the secret values). */
function integrationStatus_() {
  return {
    env: env_(),
    razorpayKeys: !!(getProp_(PROP.RAZORPAY_KEY_ID) && getProp_(PROP.RAZORPAY_KEY_SECRET)),
    razorpayMode: /^rzp_live_/.test(getProp_(PROP.RAZORPAY_KEY_ID)) ? 'live' : (getProp_(PROP.RAZORPAY_KEY_ID) ? 'test' : 'none'),
    shiprocket: !!(getProp_(PROP.SHIPROCKET_EMAIL) && getProp_(PROP.SHIPROCKET_PASSWORD)),
    deployHook: !!getProp_(PROP.DEPLOY_HOOK_URL),
    onlineCheckout: onlineCheckoutStatus_()
  };
}

var SETTING_VALIDATORS = {
  WHATSAPP_NUMBER: function (v) { var d = v.replace(/[\s+\-()]/g, ''); if (d && !/^[1-9]\d{9,14}$/.test(d)) throw appError_('WhatsApp number: digits with country code, e.g. 91 followed by the 10-digit number.'); if (/^[6-9]\d{9}$/.test(d)) d = '91' + d; return d; },
  PHONE: function (v) { if (v && !/^\+?[0-9 ()\-]{8,20}$/.test(v)) throw appError_('Phone number is not valid.'); return v; },
  EMAIL: function (v) { return vEmail_(v, 'Email', false); },
  ALERT_EMAIL: function (v) { return listSetting_(v).map(function (e) { return vEmail_(e, 'Alert email', true); }).join(','); },
  GSTIN: function (v) { v = v.toUpperCase(); if (v && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)) throw appError_('GSTIN format is not valid.'); return v; },
  SHIPPING_FLAT_RATE: function (v) { return v === '' ? '' : String(vNum_(v, 'Flat shipping', { min: 0, max: 100000 })); },
  FREE_SHIPPING_ABOVE: function (v) { return v === '' ? '' : String(vNum_(v, 'Free shipping above', { min: 0, max: 10000000 })); },
  MIN_ORDER_VALUE: function (v) { return v === '' ? '' : String(vNum_(v, 'Minimum order value', { min: 0, max: 10000000 })); },
  RESERVATION_MINUTES: function (v) { return String(vNum_(v, 'Reservation minutes', { integer: true, min: 5, max: 1440, required: true })); },
  LOW_STOCK_DEFAULT: function (v) { return String(vNum_(v, 'Low-stock default', { integer: true, min: 0, max: 100000, required: true })); },
  PIN_ALLOW_PREFIXES: function (v) { var l = listSetting_(v); l.forEach(function (x) { if (!/^[1-9]\d{0,5}$/.test(x)) throw appError_('PIN prefix "' + x + '" is not valid.'); }); return l.join(','); },
  LOCAL_PIN_PREFIXES: function (v) { return SETTING_VALIDATORS.PIN_ALLOW_PREFIXES(v); },
  PIN_DENY_LIST: function (v) { var l = listSetting_(v); l.forEach(function (x) { vPin_(x, true); }); return l.join(','); },
  MAP_EMBED_URL: function (v) { if (v && !/^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed\?/i.test(v)) throw appError_('Map URL must be a Google Maps embed link (https://www.google.com/maps/embed?...).'); return v; },
  FACEBOOK_URL: function (v) { return vUrl_(v, 'Facebook URL'); },
  INSTAGRAM_URL: function (v) { return vUrl_(v, 'Instagram URL'); },
  YOUTUBE_URL: function (v) { return vUrl_(v, 'YouTube URL'); },
  SITE_URL: function (v) { return vUrl_(v, 'Site URL').replace(/\/+$/, ''); },
  LOGO_URL: function (v) { return v ? vImageRef_(v) : ''; }
};
var BOOL_SETTINGS = ['PRICES_INCLUDE_GST', 'ONLINE_PAYMENTS_ENABLED', 'WHATSAPP_ENABLED', 'ANNOUNCEMENT_ACTIVE', 'NEWSLETTER_ENABLED', 'EMAIL_NOTIFICATIONS'];

function settingsSave_(ctx, d) {
  var values = d.values && typeof d.values === 'object' ? d.values : {};
  var known = {};
  DEFAULT_SETTINGS.forEach(function (s) { known[s[0]] = s; });
  var clean = {};
  Object.keys(values).forEach(function (k) {
    if (!known[k]) throw appError_('Unknown setting ' + k + '.');
    var v = vStr_(values[k], k, { max: 2000, multiline: k === 'ADDRESS' });
    if (BOOL_SETTINGS.indexOf(k) >= 0) v = vBool_(v) ? 'TRUE' : 'FALSE';
    if (SETTING_VALIDATORS[k]) v = SETTING_VALIDATORS[k](v);
    clean[k] = v;
  });
  if (clean.ONLINE_PAYMENTS_ENABLED === 'TRUE' && !(getProp_(PROP.RAZORPAY_KEY_ID) && getProp_(PROP.RAZORPAY_KEY_SECRET))) {
    throw appError_('Add the Razorpay keys in Script Properties before enabling online payments.');
  }
  withLock_(function () {
    var rows = {};
    readAll_('Settings').forEach(function (r) { rows[r.Setting_Key] = r; });
    Object.keys(clean).forEach(function (k) {
      if (rows[k]) { rows[k].Setting_Value = clean[k]; rows[k].Updated_At = nowStamp_(); updateRow_('Settings', rows[k]); }
      else appendRow_('Settings', { Setting_Key: k, Setting_Value: clean[k], Description: known[k][2], Updated_At: nowStamp_() });
    });
  });
  invalidateSettings_();
  audit_(ctx.user, 'SETTINGS_SAVED', 'Settings', '', Object.keys(clean).join(', '));
  catalogChanged_();
  return settingsAdminGet_();
}

/* ------------------------------ content ---------------------------- */

function contentAdminList_() {
  var rows = {};
  readAll_('Content').forEach(function (r) { rows[r.Content_Key] = r; });
  return DEFAULT_CONTENT.map(function (c) {
    var r = rows[c[0]] || {};
    return { key: c[0], label: c[1], title: r.Title || c[1], body: r.Body || '', approved: !!r.Approved, updatedAt: r.Updated_At || '', updatedBy: r.Updated_By || '' };
  });
}

function contentSave_(ctx, d) {
  var key = vStr_(d.key, 'key', { required: true, max: 40 });
  var def = DEFAULT_CONTENT.filter(function (c) { return c[0] === key; })[0];
  if (!def) throw appError_('Unknown content block.');
  var title = vStr_(d.title, 'Title', { max: 150 }) || def[1];
  var body = vStr_(d.body, 'Text', { max: 40000, multiline: true });
  var approved = vBool_(d.approved);
  if (approved && !body) throw appError_('Add the text before marking it approved.');
  withLock_(function () {
    var r = findBy_('Content', 'Content_Key', key);
    if (!r) r = appendRow_('Content', { Content_Key: key });
    r.Title = title; r.Body = body; r.Approved = approved; r.Updated_At = nowStamp_(); r.Updated_By = ctx.user.email;
    updateRow_('Content', r);
  });
  audit_(ctx.user, 'CONTENT_SAVED', 'Content', key, (approved ? 'approved' : 'draft') + ', ' + body.length + ' chars');
  catalogChanged_();
  return { ok: true };
}

/* ----------------------- public catalogue (cached) ------------------ */

var CATALOG_CACHE_KEY = 'catalog_v1';

function invalidateCatalog_() { try { cacheRemoveBig_(CATALOG_CACHE_KEY); } catch (e) { /* ignore */ } invalidateSettings_(); }

/** Called after any change that affects the website. */
function catalogChanged_() {
  invalidateCatalog_();
  setProp_(PROP.SITE_DIRTY, 'TRUE');
}

function onlineCheckoutStatus_() {
  var reasons = [];
  if (!(getProp_(PROP.RAZORPAY_KEY_ID) && getProp_(PROP.RAZORPAY_KEY_SECRET))) reasons.push('Razorpay keys not set');
  if (!settingBool_('ONLINE_PAYMENTS_ENABLED')) reasons.push('online payments switched off');
  if (settingNum_('SHIPPING_FLAT_RATE') === null) reasons.push('shipping charge not set');
  return { enabled: !reasons.length, reasons: reasons };
}

function whatsappEnabled_() { return settingBool_('WHATSAPP_ENABLED') && /^[1-9]\d{9,14}$/.test(setting_('WHATSAPP_NUMBER')); }

/** Everything the storefront needs, in one cached response. Only ACTIVE products in ACTIVE categories. */
function publicCatalog_() {
  var cached = cacheGetBig_(CATALOG_CACHE_KEY);
  if (cached) return cached;
  var cats = {}, catList = [];
  readAll_('Categories').slice().sort(byDisplayOrder_).forEach(function (c) {
    if (c.Status !== 'Active') return;
    cats[c.Category_ID] = c;
    catList.push({ id: c.Category_ID, name: c.Category_Name, slug: c.Slug, description: c.Description, image: c.Category_Image, order: c.Display_Order });
  });
  var reserved = reservedMap_(), sold = unitsSoldMap_();
  var products = [];
  readAll_('Products').forEach(function (p) {
    if (p.Product_Status === 'Active' && cats[p.Category_ID] && !productMissing_(p)) products.push(publicProduct_(p, cats[p.Category_ID], reserved, sold));
    else if (isComingSoon_(p, cats)) products.push(comingSoonProduct_(p, cats[p.Category_ID]));
  });
  products.sort(function (a, b) { return (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name); });
  var counts = {};
  products.forEach(function (p) { counts[p.categoryId] = (counts[p.categoryId] || 0) + 1; });
  catList = catList.filter(function (c) { return counts[c.id]; }).map(function (c) { c.count = counts[c.id]; return c; });
  var bestSellers = products.filter(function (p) { return p.sold > 0; }).sort(function (a, b) { return b.sold - a.sold; }).slice(0, 8).map(function (p) { return p.id; });
  var content = {};
  readAll_('Content').forEach(function (r) {
    // Policies are published with a notice until the owner marks them approved; other blocks show only when approved.
    if (!r.Body) return;
    if (/^policy_|^faq$/.test(r.Content_Key) || r.Approved) content[r.Content_Key] = { title: r.Title, body: r.Body, approved: !!r.Approved, updatedAt: r.Updated_At };
  });
  var out = {
    generatedAt: nowStamp_(),
    settings: publicSettings_(),
    categories: catList,
    products: products,
    bestSellers: bestSellers,
    content: content,
    states: INDIAN_STATES,
    features: { onlineCheckout: onlineCheckoutStatus_().enabled, whatsapp: whatsappEnabled_(), newsletter: settingBool_('NEWSLETTER_ENABLED'),
      razorpayKeyId: onlineCheckoutStatus_().enabled ? getProp_(PROP.RAZORPAY_KEY_ID) : '' }
  };
  cachePutBig_(CATALOG_CACHE_KEY, out, 600);
  return out;
}

/* ------------------------------ publishing ------------------------- */

/** Triggers a website rebuild (Cloudflare Pages deploy hook). */
function sitePublish_(ctx, manual) {
  var url = getProp_(PROP.DEPLOY_HOOK_URL);
  if (!url) return { published: false, reason: 'No deploy hook configured (Script Property DEPLOY_HOOK_URL).' };
  var res = UrlFetchApp.fetch(url, { method: 'post', muteHttpExceptions: true });
  var ok = res.getResponseCode() >= 200 && res.getResponseCode() < 300;
  if (ok) setProp_(PROP.SITE_DIRTY, 'FALSE');
  if (ctx && ctx.user) audit_(ctx.user, 'SITE_PUBLISH', 'Site', '', ok ? 'triggered' : 'failed ' + res.getResponseCode());
  return { published: ok, status: res.getResponseCode() };
}

/* ------------------------------ dashboard -------------------------- */

function dashboardGet_(ctx, d) {
  var orders = readAll_('Orders');
  var today = today_(), monthStart = today.slice(0, 8) + '01';
  var byStatus = {};
  ORDER_STATUSES.forEach(function (s) { byStatus[s] = 0; });
  var paid = orders.filter(function (o) { return o.Payment_Status === 'Paid' || o.Payment_Status === 'Partially Refunded'; });
  var sum = function (list) { return round2_(list.reduce(function (a, o) { return a + o.Total_Amount; }, 0)); };
  orders.forEach(function (o) { byStatus[o.Order_Status] = (byStatus[o.Order_Status] || 0) + 1; });
  var refunds = readAll_('Payments').reduce(function (a, p) { return a + (p.Refund_Amount || 0); }, 0);
  // last 30 days sales
  var days = [], dayMap = {};
  for (var i = 29; i >= 0; i--) { var dt = fmt_(new Date(Date.now() - i * 86400000), 'yyyy-MM-dd'); days.push(dt); dayMap[dt] = { date: dt, orders: 0, sales: 0 }; }
  paid.forEach(function (o) { var k = o.Order_Date.slice(0, 10); if (dayMap[k]) { dayMap[k].orders++; dayMap[k].sales = round2_(dayMap[k].sales + o.Total_Amount); } });
  var reserved = reservedMap_();
  var low = [], out = [];
  readAll_('Products').forEach(function (p) {
    if (p.Product_Status !== 'Active') return;
    var a = availableQty_(p, reserved);
    if (a <= 0) out.push({ id: p.Product_ID, name: p.Product_Name, stock: p.Stock_Quantity });
    else if (a <= p.Low_Stock_Threshold) low.push({ id: p.Product_ID, name: p.Product_Name, stock: a, threshold: p.Low_Stock_Threshold });
  });
  var counts = { draft: 0, active: 0 };
  readAll_('Products').forEach(function (p) { if (p.Product_Status === 'Draft') counts.draft++; if (p.Product_Status === 'Active') counts.active++; });
  return {
    totalOrders: orders.length,
    totalSales: sum(paid),
    revenue: round2_(sum(paid) - refunds),
    todaySales: sum(paid.filter(function (o) { return o.Order_Date.slice(0, 10) === today; })),
    monthSales: sum(paid.filter(function (o) { return o.Order_Date.slice(0, 10) >= monthStart; })),
    pending: byStatus['Order Placed'] + byStatus['Payment Confirmed'] + byStatus['On Hold'],
    processing: byStatus['Processing'] + byStatus['Packed'],
    shipped: byStatus['Shipped'] + byStatus['Out for Delivery'],
    delivered: byStatus['Delivered'],
    cancelled: byStatus['Cancelled'],
    byStatus: byStatus,
    openEnquiries: readAll_('Enquiries').filter(function (e) { return e.Status === 'Open'; }).length,
    lowStock: low, outOfStock: out,
    products: counts,
    series: days.map(function (k) { return dayMap[k]; }),
    recent: orders.slice(-10).reverse().map(orderSummary_),
    setup: setupChecklist_()
  };
}

/** What the owner still has to configure before launch. */
function setupChecklist_() {
  var items = [];
  var add = function (ok, label) { items.push({ ok: !!ok, label: label }); };
  add(setting_('LOGO_URL'), 'Upload the logo and set LOGO URL');
  add(setting_('WHATSAPP_NUMBER'), 'Set the official WhatsApp Business number');
  add(setting_('PHONE') || setting_('EMAIL'), 'Add contact phone / email');
  add(setting_('ADDRESS'), 'Add business address');
  add(settingNum_('SHIPPING_FLAT_RATE') !== null, 'Set the shipping charge');
  add(readAll_('Products').some(function (p) { return p.Product_Status === 'Active'; }), 'Complete and activate at least one product');
  add(getProp_(PROP.RAZORPAY_KEY_ID), 'Add Razorpay keys (test first)');
  add(readAll_('Content').filter(function (c) { return /^policy_/.test(c.Content_Key) && c.Approved; }).length === 5, 'Have all 5 policies reviewed and approved');
  add(getProp_(PROP.DEPLOY_HOOK_URL), 'Connect the website deploy hook');
  return items;
}

/* --------------------------- contact & newsletter ------------------- */

function contactSubmit_(d) {
  if (String(d.website || '')) return { ok: true }; // honeypot: bots fill hidden fields; pretend success
  var started = Number(d.startedAt || 0);
  if (!started || Date.now() - started < 3000) throw appError_('Please take a moment to fill in the form.', 'SPAM');
  var rec = {
    Name: vStr_(d.name, 'Name', { required: true, max: 80 }),
    Mobile: vMobile_(d.mobile, 'Mobile number', !d.email),
    Email: vEmail_(d.email, 'Email', false),
    Subject: vStr_(d.subject, 'Subject', { max: 120 }),
    Message: vStr_(d.message, 'Message', { required: true, max: 3000, multiline: true }),
    Status: 'New', Created_At: nowStamp_()
  };
  if (/https?:\/\/\S+.*https?:\/\/\S+.*https?:\/\//i.test(rec.Message)) throw appError_('Please remove the links from your message.', 'SPAM');
  rateLimit_('contact:' + (rec.Mobile || rec.Email), 3, 3600);
  withLock_(function () { rec.Message_ID = newId_('msg'); appendRow_('Contact_Messages', rec); });
  notifyAdmin_('New contact message from ' + rec.Name, rec.Name + '\n' + rec.Mobile + ' ' + rec.Email + '\n\n' + rec.Subject + '\n' + rec.Message);
  return { ok: true };
}

function newsletterSubscribe_(d) {
  if (!settingBool_('NEWSLETTER_ENABLED')) throw appError_('Newsletter sign-up is not available.');
  if (String(d.website || '')) return { ok: true };
  var email = vEmail_(d.email, 'Email', true);
  withLock_(function () {
    if (!findBy_('Newsletter', 'Email', email)) appendRow_('Newsletter', { Email: email, Status: 'Subscribed', Created_At: nowStamp_() });
  });
  return { ok: true };
}

function messagesList_() {
  return readAll_('Contact_Messages').slice(-300).reverse().map(function (m) {
    return { id: m.Message_ID, name: m.Name, mobile: m.Mobile, email: m.Email, subject: m.Subject, message: m.Message, status: m.Status, at: m.Created_At };
  });
}
