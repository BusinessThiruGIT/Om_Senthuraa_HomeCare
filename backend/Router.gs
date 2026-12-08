/**
 * Router.gs: the single API dispatcher.
 * Request : { action, payload, token?, requestId? }
 * Response: { ok:true, data } | { ok:false, error:{ code, message, ...extra } }
 *
 * public   : no admin session needed
 * perm     : admin permission required (see ROLE_PERMS)
 * mutating : changes data; needs a requestId so double-clicks / retries never run twice
 * rate     : [max requests, window seconds] per action (public abuse protection)
 */
var ROUTES = {
  // ---- storefront (public) ----
  'catalog.get':        { fn: function (c, d) { return publicCatalog_(); }, public: true },
  'product.live':       { fn: function (c, d) { return productLive_(d); }, public: true, rate: [600, 60] },
  'cart.validate':      { fn: function (c, d) { return cartValidate_(d); }, public: true, rate: [300, 60] },
  'checkout.quote':     { fn: function (c, d) { return checkoutQuote_(d); }, public: true, rate: [300, 60] },
  'pin.check':          { fn: function (c, d) { return pinCheck_(d); }, public: true, rate: [300, 60] },
  'order.create':       { fn: function (c, d) { return orderCreate_(c, d); }, public: true, mutating: true, rate: [60, 60] },
  'payment.verify':     { fn: function (c, d) { return paymentVerify_(c, d); }, public: true, mutating: true, rate: [120, 60] },
  'payment.failed':     { fn: function (c, d) { return paymentFailed_(d); }, public: true, rate: [120, 60] },
  'order.get':          { fn: function (c, d) { return orderGetPublic_(d); }, public: true, rate: [300, 60] },
  'order.track':        { fn: function (c, d) { return orderTrack_(d); }, public: true, rate: [60, 60] },
  'enquiry.create':     { fn: function (c, d) { return enquiryCreate_(d); }, public: true, mutating: true, rate: [60, 60] },
  'contact.submit':     { fn: function (c, d) { return contactSubmit_(d); }, public: true, mutating: true, rate: [20, 60] },
  'newsletter.subscribe': { fn: function (c, d) { return newsletterSubscribe_(d); }, public: true, mutating: true, rate: [30, 60] },

  // ---- site build (BUILD_TOKEN) ----
  'build.images':       { fn: function (c, d) { return buildImageList_(); }, build: true },
  'build.imageExport':  { fn: function (c, d) { return imageExport_(d); }, build: true },

  // ---- admin auth ----
  'auth.login':         { fn: function (c, d) { return authLogin_(c, d); }, public: true, rate: [30, 60] },
  'auth.me':            { fn: function (c, d) { return authMe_(c, d); }, mustChangeOk: true },
  'auth.logout':        { fn: function (c, d) { return authLogout_(c, d); }, mustChangeOk: true },
  'auth.changePassword':{ fn: function (c, d) { return authChangePassword_(c, d); }, mustChangeOk: true, mutating: true },

  // ---- admin ----
  'dashboard.get':      { fn: function (c, d) { return dashboardGet_(c, d); }, perm: 'orders' },
  'products.list':      { fn: function (c, d) { return productsAdminList_(d); }, perm: 'catalog' },
  'products.get':       { fn: function (c, d) { return productAdminGet_(d); }, perm: 'catalog' },
  'products.save':      { fn: function (c, d) { return productSave_(c, d); }, perm: 'catalog', mutating: true },
  'products.setStatus': { fn: function (c, d) { return productSetStatus_(c, d); }, perm: 'catalog', mutating: true },
  'products.bulkUpdate':{ fn: function (c, d) { return productsBulkUpdate_(c, d); }, perm: 'catalog', mutating: true },
  'products.uploadImage': { fn: function (c, d) { return productUploadImage_(c, d); }, perm: 'catalog', mutating: true },
  'products.removeImage': { fn: function (c, d) { return productRemoveImage_(c, d); }, perm: 'catalog', mutating: true },
  'categories.list':    { fn: function (c, d) { return categoriesAdminList_(); }, perm: 'catalog' },
  'categories.save':    { fn: function (c, d) { return categorySave_(c, d); }, perm: 'catalog', mutating: true },
  'inventory.list':     { fn: function (c, d) { return inventoryList_(d); }, perm: 'inventory' },
  'inventory.adjust':   { fn: function (c, d) { return inventoryAdjust_(c, d); }, perm: 'inventory', mutating: true },
  'inventory.log':      { fn: function (c, d) { return inventoryLogList_(d); }, perm: 'inventory' },
  'orders.list':        { fn: function (c, d) { return ordersAdminList_(d); }, perm: 'orders' },
  'orders.get':         { fn: function (c, d) { return orderAdminGet_(d); }, perm: 'orders' },
  'orders.updateStatus':{ fn: function (c, d) { return orderUpdateStatus_(c, d); }, perm: 'orders', mutating: true },
  'orders.note':        { fn: function (c, d) { return orderAddNote_(c, d); }, perm: 'orders', mutating: true },
  'orders.csv':         { fn: function (c, d) { return ordersCsv_(d); }, perm: 'orders' },
  'enquiries.list':     { fn: function (c, d) { return enquiriesList_(d); }, perm: 'orders' },
  'enquiries.confirm':  { fn: function (c, d) { return enquiryConfirm_(c, d); }, perm: 'orders', mutating: true },
  'enquiries.close':    { fn: function (c, d) { return enquiryClose_(c, d); }, perm: 'orders', mutating: true },
  'payments.list':      { fn: function (c, d) { return paymentsList_(d); }, perm: 'payments' },
  'payments.refund':    { fn: function (c, d) { return paymentRecordRefund_(c, d); }, perm: 'payments', mutating: true },
  'payments.markPaid':  { fn: function (c, d) { return paymentMarkPaidOffline_(c, d); }, perm: 'payments', mutating: true },
  'payments.reconcile': { fn: function (c, d) { return reconcilePendingPayments_(); }, perm: 'payments', mutating: true },
  'customers.list':     { fn: function (c, d) { return customersList_(d); }, perm: 'customers' },
  'customers.get':      { fn: function (c, d) { return customerGet_(d); }, perm: 'customers' },
  'messages.list':      { fn: function (c, d) { return messagesList_(); }, perm: 'customers' },
  'coupons.list':       { fn: function (c, d) { return couponsList_(); }, perm: 'coupons' },
  'coupons.save':       { fn: function (c, d) { return couponSave_(c, d); }, perm: 'coupons', mutating: true },
  'shipping.save':      { fn: function (c, d) { return shippingSave_(c, d); }, perm: 'shipping', mutating: true },
  'shipping.shiprocket':{ fn: function (c, d) { return shiprocketCreateShipment_(c, d); }, perm: 'shipping', mutating: true },
  'reports.run':        { fn: function (c, d) { return reportRun_(d); }, perm: 'reports' },
  'settings.get':       { fn: function (c, d) { return settingsAdminGet_(); }, perm: 'settings' },
  'settings.save':      { fn: function (c, d) { return settingsSave_(c, d); }, perm: 'settings', mutating: true },
  'content.list':       { fn: function (c, d) { return contentAdminList_(); }, perm: 'content' },
  'content.save':       { fn: function (c, d) { return contentSave_(c, d); }, perm: 'content', mutating: true },
  'content.loadDrafts': { fn: function (c, d) { return contentLoadDrafts_(c); }, perm: 'content', mutating: true },
  'site.publish':       { fn: function (c, d) { return sitePublish_(c, true); }, perm: 'catalog', mutating: true },
  'users.list':         { fn: function (c, d) { return usersList_(); }, perm: 'users' },
  'users.save':         { fn: function (c, d) { return usersSave_(c, d); }, perm: 'users', mutating: true },
  'users.resetPassword':{ fn: function (c, d) { return usersResetPassword_(c, d); }, perm: 'users', mutating: true },
  'audit.list':         { fn: function (c, d) { return auditList_(c, d); }, perm: 'users' }
};

/** Dispatches one request. Never throws: always returns a JSON-safe envelope. */
function handle_(req) {
  var ctx = { user: null, token: null, requestId: null, after: [] };
  var dupKey = null;
  var cache = CacheService.getScriptCache();
  try {
    req = req && typeof req === 'object' ? req : {};
    var action = String(req.action || '');
    var route = Object.prototype.hasOwnProperty.call(ROUTES, action) ? ROUTES[action] : null;
    if (!route) throw appError_('Unknown request.', 'BAD_REQUEST');

    if (route.build) {
      var bt = getProp_(PROP.BUILD_TOKEN);
      if (!bt || !safeEquals_(String(req.token || ''), bt)) throw appError_('Not allowed.', 'FORBIDDEN');
    } else if (!route.public) {
      ctx.token = String(req.token || '');
      ctx.user = requireSession_(ctx.token);
      if (ctx.user.mustChange && !route.mustChangeOk) throw appError_('Please change your temporary password first.', 'MUST_CHANGE');
      if (route.perm && ctx.user.perms.indexOf(route.perm) < 0) {
        audit_(ctx.user, 'ACCESS_DENIED', 'Route', action, 'needs ' + route.perm);
        throw appError_('You do not have permission to do this.', 'FORBIDDEN');
      }
    }
    if (route.rate) {
      rateLimit_('a:' + action, route.rate[0], route.rate[1]);
      rateLimit_('all', 3000, 60); // global ceiling
    }
    if (route.mutating) {
      var rid = String(req.requestId || '');
      if (!/^[A-Za-z0-9-]{8,64}$/.test(rid)) throw appError_('Invalid request. Please reload the page and try again.', 'BAD_REQUEST');
      ctx.requestId = rid;
      dupKey = 'req_' + action + '_' + (ctx.user ? ctx.user.id : 'pub') + '_' + rid;
      var prev = claimRequest_(dupKey);
      if (prev === 'PENDING') throw appError_('This request is already being processed. Please wait.', 'DUPLICATE');
      if (prev) return { ok: true, data: JSON.parse(prev), duplicate: true };
    }

    var payload = req.payload && typeof req.payload === 'object' ? req.payload : {};
    var result = route.fn(ctx, payload);
    if (result === undefined) result = null;
    if (dupKey) {
      var json = JSON.stringify(result);
      cache.put(dupKey, json.length < 90000 ? json : 'null', 900);
    }
    runAfter_(ctx);
    return { ok: true, data: result };
  } catch (e) {
    if (dupKey) { try { cache.remove(dupKey); } catch (ignore) { /* best effort */ } }
    if (e && e.isAppError) {
      var err = { code: e.code, message: e.message };
      if (e.extra) Object.keys(e.extra).forEach(function (k) { err[k] = e.extra[k]; });
      return { ok: false, error: err };
    }
    var ref = randomHex_(8).toUpperCase();
    console.error('API error [' + ref + '] ' + (req && req.action) + ': ' + (e && e.stack ? e.stack : e));
    return { ok: false, error: { code: 'SERVER', message: 'Something went wrong. Please try again. (Ref: ' + ref + ')' } };
  }
}

/** Work that must run only after the transaction committed (emails, deploy hooks). Failures are logged, never returned. */
function runAfter_(ctx) {
  (ctx.after || []).forEach(function (fn) {
    try { fn(); } catch (e) { console.error('after-commit task failed: ' + (e && e.stack ? e.stack : e)); }
  });
}

function claimRequest_(key) {
  return withLock_(function () {
    var cache = CacheService.getScriptCache();
    var existing = cache.get(key);
    if (existing) return existing;
    cache.put(key, 'PENDING', 900);
    return null;
  });
}
