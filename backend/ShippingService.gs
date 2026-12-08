/**
 * ShippingService.gs: delivery rules, the manual shipping workflow and an optional Shiprocket adapter.
 *
 * Rules (all from Settings, nothing hardcoded):
 *   SHIPPING_FLAT_RATE   flat charge; blank = shipping not configured -> online checkout stays off
 *   FREE_SHIPPING_ABOVE  free when order value after discount reaches it
 *   PIN_ALLOW_PREFIXES   deliverable PIN prefixes (blank = all India)
 *   PIN_DENY_LIST        PINs never delivered to
 *   LOCAL_PIN_PREFIXES   where products marked "not nationwide" (e.g. some liquids) may go
 */

function pinRule_(pin, lines) {
  if (!pin) return { serviceable: true, message: '' };
  if (listSetting_(setting_('PIN_DENY_LIST')).indexOf(pin) >= 0) return { serviceable: false, message: 'Sorry, we do not deliver to PIN code ' + pin + ' yet.' };
  var allow = listSetting_(setting_('PIN_ALLOW_PREFIXES'));
  if (allow.length && !allow.some(function (p) { return pin.indexOf(p) === 0; })) return { serviceable: false, message: 'Sorry, we do not deliver to PIN code ' + pin + ' yet.' };
  var local = listSetting_(setting_('LOCAL_PIN_PREFIXES'));
  var restricted = (lines || []).filter(function (l) { return l.ok !== false && l.shipsNationwide === false; });
  if (restricted.length && !local.some(function (p) { return pin.indexOf(p) === 0; })) {
    return { serviceable: false, message: restricted.map(function (l) { return l.name; }).join(', ') + ' can only be delivered locally. Please order it through WhatsApp or remove it.' };
  }
  return { serviceable: true, message: 'Delivery available to ' + pin + '.' };
}

function shippingQuote_(lines, valueAfterDiscount, pin) {
  var flat = settingNum_('SHIPPING_FLAT_RATE');
  var rule = pinRule_(pin, lines);
  if (flat === null) return { configured: false, charge: 0, serviceable: rule.serviceable, message: 'Shipping charges are not set up yet. Please order through WhatsApp.', free: false };
  var freeAbove = settingNum_('FREE_SHIPPING_ABOVE');
  var free = freeAbove !== null && valueAfterDiscount >= freeAbove;
  var out = { configured: true, charge: free ? 0 : round2_(flat), free: free, serviceable: rule.serviceable, message: rule.message, pinChecked: !!pin };
  if (!free && freeAbove !== null && freeAbove > valueAfterDiscount) out.freeShippingGap = round2_(freeAbove - valueAfterDiscount);
  return out;
}

function pinCheck_(d) {
  var pin = vPin_(d.pin, true);
  var lines = Array.isArray(d.items) && d.items.length ? computeQuote_(vCartItems_(d.items), {}).lines : [];
  return pinRule_(pin, lines);
}

/* --------------------------- manual workflow ------------------------ */

function shippingForOrder_(orderId) {
  var rows = filterBy_('Shipping', 'Order_ID', orderId);
  return rows.length ? rows[rows.length - 1] : null;
}

function publicShipping_(s) {
  if (!s) return null;
  return { courier: s.Courier_Name, trackingNumber: s.Tracking_Number, trackingUrl: s.Tracking_URL, status: s.Shipping_Status, dispatchDate: s.Dispatch_Date, deliveryDate: s.Delivery_Date };
}

/** Admin adds/updates courier details. Also moves the order status forward when appropriate. */
function shippingSave_(ctx, d) {
  var orderId = vId_(d.orderId, 'order');
  var f = {
    courier: vStr_(d.courier, 'Courier name', { required: true, max: 60 }),
    shipmentId: vStr_(d.shipmentId, 'Shipment ID', { max: 60 }),
    tracking: vStr_(d.trackingNumber, 'Tracking number', { max: 60 }),
    url: vUrl_(d.trackingUrl, 'Tracking URL'),
    status: vOneOf_(d.status || 'Shipped', SHIPPING_STATUSES, 'shipping status'),
    dispatch: vDate_(d.dispatchDate, 'Dispatch date', false),
    delivery: vDate_(d.deliveryDate, 'Delivery date', false),
    notes: vStr_(d.notes, 'Notes', { max: 500 })
  };
  var mapStatus = { 'Shipped': 'Shipped', 'In Transit': 'Shipped', 'Out for Delivery': 'Out for Delivery', 'Delivered': 'Delivered', 'Packed': 'Packed' };
  var result = withLock_(function () {
    var o = findBy_('Orders', 'Order_ID', orderId);
    if (!o) throw appError_('Order not found.', 'NOT_FOUND');
    if (o.Order_Status === 'Cancelled' || o.Order_Status === 'Refunded') throw appError_('This order is ' + o.Order_Status.toLowerCase() + '.');
    if (!o.Stock_Deducted) throw appError_('This order is not confirmed yet (payment pending).');
    var s = shippingForOrder_(orderId);
    var isNew = !s;
    if (isNew) s = { Shipping_ID: newId_('shipping'), Order_ID: orderId, Shipping_Charge: o.Shipping_Charge };
    s.Courier_Name = f.courier; s.Shipment_ID = f.shipmentId; s.Tracking_Number = f.tracking; s.Tracking_URL = f.url;
    s.Shipping_Status = f.status; s.Dispatch_Date = f.dispatch || s.Dispatch_Date || (/Shipped|Transit|Delivery|Delivered/.test(f.status) ? today_() : '');
    s.Delivery_Date = f.delivery || (f.status === 'Delivered' ? today_() : s.Delivery_Date); s.Notes = f.notes; s.Updated_At = nowStamp_();
    if (isNew) appendRow_('Shipping', s); else updateRow_('Shipping', s);
    var next = mapStatus[f.status];
    var changed = false;
    if (next && next !== o.Order_Status && canMove_(o.Order_Status, next)) {
      // walk forward through intermediate states (e.g. Payment Confirmed -> Shipped)
      o.Order_Status = next; o.Updated_At = nowStamp_(); updateRow_('Orders', o); changed = true;
    }
    return { order: o, changed: changed };
  });
  audit_(ctx.user, 'SHIPPING_SAVED', 'Order', orderId, f.courier + ' ' + f.tracking + ' ' + f.status);
  if (result.changed) ctx.after.push(function () { sendOrderEmail_(orderId, 'status'); });
  return { ok: true, orderStatus: result.order.Order_Status };
}

/** Forward-only check that allows skipping intermediate steps (Processing -> Shipped). */
function canMove_(from, to) {
  if (from === to) return false;
  var path = ['Order Placed', 'Payment Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'];
  var a = path.indexOf(from === 'On Hold' ? 'Payment Confirmed' : from), b = path.indexOf(to);
  return a >= 0 && b > a;
}

/* ---------------------------- Shiprocket ---------------------------- */

function shiprocketToken_() {
  var cache = CacheService.getScriptCache();
  var t = cache.get('shiprocket_token');
  if (t) return t;
  var email = getProp_(PROP.SHIPROCKET_EMAIL), pw = getProp_(PROP.SHIPROCKET_PASSWORD);
  if (!email || !pw) throw appError_('Shiprocket is not connected (credentials missing). Use the manual courier details instead.', 'NOT_CONFIGURED');
  var res = UrlFetchApp.fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ email: email, password: pw }), muteHttpExceptions: true });
  var body = JSON.parse(res.getContentText() || '{}');
  if (res.getResponseCode() !== 200 || !body.token) throw appError_('Shiprocket sign-in failed (' + res.getResponseCode() + ').');
  cache.put('shiprocket_token', body.token, 6 * 3600);
  return body.token;
}

/**
 * Creates a Shiprocket order for a confirmed order. Package weight/dimensions are entered by the
 * admin (we never guess them). Returns the Shiprocket order and shipment IDs.
 */
function shiprocketCreateShipment_(ctx, d) {
  var orderId = vId_(d.orderId, 'order');
  var pkg = {
    weight: vNum_(d.weightKg, 'Weight (kg)', { required: true, gt: 0, max: 100 }),
    length: vNum_(d.lengthCm, 'Length (cm)', { required: true, gt: 0, max: 300 }),
    breadth: vNum_(d.breadthCm, 'Breadth (cm)', { required: true, gt: 0, max: 300 }),
    height: vNum_(d.heightCm, 'Height (cm)', { required: true, gt: 0, max: 300 }),
    pickup: vStr_(d.pickupLocation, 'Pickup location name', { required: true, max: 60 })
  };
  var o = findBy_('Orders', 'Order_ID', orderId);
  if (!o) throw appError_('Order not found.', 'NOT_FOUND');
  if (!o.Stock_Deducted || o.Order_Status === 'Cancelled') throw appError_('Only confirmed orders can be shipped.');
  var a = JSON.parse(o.Address_Snapshot || '{}');
  var items = filterBy_('Order_Items', 'Order_ID', orderId);
  var payload = {
    order_id: orderId, order_date: o.Order_Date.slice(0, 16), pickup_location: pkg.pickup,
    billing_customer_name: a.fullName, billing_last_name: '', billing_address: a.line1, billing_address_2: [a.line2, a.landmark].filter(String).join(', '),
    billing_city: a.city, billing_pincode: a.pin, billing_state: a.state, billing_country: 'India', billing_email: o.Customer_Email || '',
    billing_phone: a.mobile, shipping_is_billing: true,
    order_items: items.map(function (it) { return { name: it.Product_Name + (it.Package_Size ? ' ' + it.Package_Size : ''), sku: it.SKU || it.Product_ID, units: it.Quantity, selling_price: it.Unit_Price, tax: it.GST_Rate || '' }; }),
    payment_method: o.Payment_Status === 'Paid' ? 'Prepaid' : 'COD', shipping_charges: o.Shipping_Charge, total_discount: o.Discount,
    sub_total: round2_(o.Total_Amount - o.Shipping_Charge), length: pkg.length, breadth: pkg.breadth, height: pkg.height, weight: pkg.weight
  };
  var res = UrlFetchApp.fetch('https://apiv2.shiprocket.in/v1/external/orders/create/adhoc', {
    method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + shiprocketToken_() },
    payload: JSON.stringify(payload), muteHttpExceptions: true });
  var body = JSON.parse(res.getContentText() || '{}');
  if (res.getResponseCode() >= 300 || !body.shipment_id) throw appError_('Shiprocket did not accept the order: ' + (body.message || res.getResponseCode()));
  withLock_(function () {
    var s = shippingForOrder_(orderId), isNew = !s;
    if (isNew) s = { Shipping_ID: newId_('shipping'), Order_ID: orderId, Shipping_Charge: o.Shipping_Charge };
    s.Courier_Name = 'Shiprocket'; s.Shipment_ID = String(body.shipment_id); s.Tracking_Number = body.awb_code || ''; s.Shipping_Status = 'Pending';
    s.Notes = 'Shiprocket order ' + body.order_id; s.Updated_At = nowStamp_();
    if (isNew) appendRow_('Shipping', s); else updateRow_('Shipping', s);
  });
  audit_(ctx.user, 'SHIPROCKET_CREATED', 'Order', orderId, 'shipment ' + body.shipment_id);
  return { shiprocketOrderId: body.order_id, shipmentId: body.shipment_id, awb: body.awb_code || '' };
}
