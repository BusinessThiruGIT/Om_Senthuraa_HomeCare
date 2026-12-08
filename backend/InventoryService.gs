/**
 * InventoryService.gs: the ONLY code that changes Stock_Quantity, plus stock reservations.
 * Every change is logged in Inventory_Log with previous and new stock. Stock can never go negative.
 */

/**
 * @param delta  positive adds stock, negative removes it
 * @param type   SALE | RESTOCK_CANCEL | ADJUST_IN | ADJUST_OUT | OPENING | DAMAGE | RETURN
 */
function applyStockChange_(productId, delta, type, orderId, reason, user) {
  requireLock_();
  delta = Number(delta);
  if (!isFinite(delta) || delta === 0 || Math.floor(delta) !== delta) throw appError_('Quantity must be a whole number other than 0.');
  var p = findBy_('Products', 'Product_ID', productId);
  if (!p) throw appError_('Product not found.', 'NOT_FOUND');
  var prev = Number(p.Stock_Quantity) || 0, next = prev + delta;
  if (next < 0) throw appError_('Not enough stock for ' + p.Product_Name + ': only ' + prev + ' available.', 'OUT_OF_STOCK');
  p.Stock_Quantity = next;
  p.Updated_At = nowStamp_();
  var alert = nextAlertState_(p, next);
  var notify = alert !== p.Alert_State && (alert === 'LOW' || alert === 'OUT') && (p.Alert_State === 'NORMAL' || (p.Alert_State === 'LOW' && alert === 'OUT'));
  p.Alert_State = alert;
  updateRow_('Products', p);
  appendRow_('Inventory_Log', {
    Log_ID: 'INV' + fmt_(new Date(), 'yyMMddHHmmss') + randomHex_(4).toUpperCase(), Product_ID: productId, Transaction_Type: type,
    Quantity: delta, Previous_Stock: prev, New_Stock: next, Order_ID: orderId || '', Reason: String(reason || '').slice(0, 300),
    Created_At: nowStamp_(), Updated_By: (user && (user.email || user.id)) || 'system'
  });
  if (notify) __lowStockAlerts.push({ name: p.Product_Name, sku: p.SKU, stock: next, threshold: p.Low_Stock_Threshold, state: alert });
  return { previous: prev, current: next };
}

var __lowStockAlerts = [];

function nextAlertState_(p, stock) {
  if (stock <= 0) return 'OUT';
  if (stock <= (Number(p.Low_Stock_Threshold) || 0)) return 'LOW';
  return 'NORMAL';
}

/** Sends any low-stock alerts collected during this request (after commit). */
function flushLowStockAlerts_() {
  var list = __lowStockAlerts; __lowStockAlerts = [];
  if (!list.length) return;
  notifyAdmin_('Stock alert: ' + list.length + ' product(s) low or out of stock',
    list.map(function (a) { return (a.state === 'OUT' ? 'OUT OF STOCK' : 'Low stock') + ': ' + a.name + (a.sku ? ' (' + a.sku + ')' : '') + ' - ' + a.stock + ' left (threshold ' + a.threshold + ')'; }).join('\n'));
}

/* ---------------------------- reservations -------------------------- */

function reserveStock_(orderId, lines, minutes) {
  requireLock_();
  var expires = stampPlusMinutes_(minutes);
  appendRows_('Stock_Reservations', lines.map(function (l) {
    return { Reservation_ID: 'RSV' + fmt_(new Date(), 'yyMMddHHmmss') + randomHex_(6).toUpperCase(), Order_ID: orderId, Product_ID: l.productId,
      Quantity: l.quantity, Expires_At: expires, Status: 'Active', Created_At: nowStamp_() };
  }));
  return expires;
}

function setReservationStatus_(orderId, status) {
  requireLock_();
  filterBy_('Stock_Reservations', 'Order_ID', orderId).forEach(function (r) {
    if (r.Status === 'Active') { r.Status = status; updateRow_('Stock_Reservations', r); }
  });
}

/* ------------------------------- admin ------------------------------ */

function inventoryList_(d) {
  var reserved = reservedMap_(), cats = categoryMap_();
  var q = String(d.q || '').toLowerCase();
  var rows = readAll_('Products').filter(function (p) { return p.Product_Status !== 'Archived'; }).map(function (p) {
    var a = availableQty_(p, reserved);
    return { id: p.Product_ID, sku: p.SKU, name: p.Product_Name, category: cats[p.Category_ID] ? cats[p.Category_ID].Category_Name : '', status: p.Product_Status,
      stock: p.Stock_Quantity, reserved: reserved[p.Product_ID] || 0, available: a, threshold: p.Low_Stock_Threshold, state: stockState_(p, a), value: round2_(p.Stock_Quantity * p.Selling_Price) };
  }).filter(function (r) {
    if (q && (r.name + ' ' + r.sku + ' ' + r.id).toLowerCase().indexOf(q) < 0) return false;
    if (d.state && r.state !== d.state) return false;
    return true;
  });
  rows.sort(function (a, b) { return a.name.localeCompare(b.name); });
  return rows;
}

function inventoryAdjust_(ctx, d) {
  var pid = vId_(d.productId, 'product');
  var type = vOneOf_(d.type, ['ADJUST_IN', 'ADJUST_OUT', 'DAMAGE', 'RETURN'], 'adjustment type');
  var qty = vNum_(d.quantity, 'Quantity', { required: true, integer: true, min: 1, max: 1000000 });
  var reason = vStr_(d.reason, 'Reason', { required: true, max: 300 });
  var delta = type === 'ADJUST_IN' || type === 'RETURN' ? qty : -qty;
  var r = withLock_(function () { return applyStockChange_(pid, delta, type, '', reason, ctx.user); });
  audit_(ctx.user, 'STOCK_ADJUSTED', 'Product', pid, type + ' ' + delta + ' (' + r.previous + ' -> ' + r.current + '): ' + reason);
  ctx.after.push(flushLowStockAlerts_);
  invalidateCatalog_();
  return r;
}

function inventoryLogList_(d) {
  var rows = readAll_('Inventory_Log');
  if (d.productId) rows = rows.filter(function (r) { return r.Product_ID === d.productId; });
  if (d.from) rows = rows.filter(function (r) { return r.Created_At.slice(0, 10) >= d.from; });
  if (d.to) rows = rows.filter(function (r) { return r.Created_At.slice(0, 10) <= d.to; });
  var names = {};
  readAll_('Products').forEach(function (p) { names[p.Product_ID] = p.Product_Name; });
  return paginate_(rows.slice().reverse().map(function (r) {
    return { id: r.Log_ID, productId: r.Product_ID, product: names[r.Product_ID] || r.Product_ID, type: r.Transaction_Type, quantity: r.Quantity,
      previous: r.Previous_Stock, current: r.New_Stock, orderId: r.Order_ID, reason: r.Reason, at: r.Created_At, by: r.Updated_By };
  }), d);
}
