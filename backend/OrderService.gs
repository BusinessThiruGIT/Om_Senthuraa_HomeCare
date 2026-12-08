/**
 * OrderService.gs: order creation, confirmation (stock deducted exactly once), status changes,
 * cancellation with restock, customer-facing order views and admin lists.
 */

/* ------------------------------ creation ---------------------------- */

/** Builds order + items from a server quote. Inside the lock. */
function createOrderRecords_(o) {
  requireLock_();
  var q = o.quote;
  var cust = upsertCustomer_(o.customer.name, o.customer.mobile, o.customer.email);
  var addr = saveAddress_(cust.Customer_ID, o.address);
  var orderId = newId_('order');
  var rec = {
    Order_ID: orderId, Customer_ID: cust.Customer_ID, Order_Date: nowStamp_(), Order_Source: o.source,
    Subtotal: q.subtotal, Discount: q.discount, Shipping_Charge: o.shippingCharge !== undefined ? o.shippingCharge : q.shipping.charge, Tax: q.tax,
    Total_Amount: 0, Payment_Method: o.paymentMethod, Payment_Status: o.paymentStatus, Order_Status: o.orderStatus,
    Delivery_Address_ID: addr.Address_ID, Customer_Notes: o.notes || '', Created_At: nowStamp_(), Updated_At: nowStamp_(),
    Customer_Name: o.customer.name, Customer_Mobile: o.customer.mobile, Customer_Email: o.customer.email || '',
    Coupon_Code: q.coupon.applied ? q.coupon.code : '', Access_Key: randomHex_(24), Stock_Deducted: false, Reservation_Expires: '',
    Enquiry_ID: o.enquiryId || '', Prices_Include_Tax: q.pricesIncludeTax, Address_Snapshot: JSON.stringify(o.address), Admin_Notes: ''
  };
  var items = q.lines.reduce(function (a, l) { return round2_(a + l.lineTotal); }, 0);
  rec.Total_Amount = round2_(items + rec.Shipping_Charge);
  appendRow_('Orders', rec);
  writeOrderItems_(orderId, q.lines);
  return rec;
}

function vCustomer_(c) {
  c = c || {};
  return { name: vStr_(c.name, 'Full name', { required: true, max: 80 }), mobile: vMobile_(c.mobile, 'Mobile number', true), email: vEmail_(c.email, 'Email', false) };
}

/** Online (Razorpay) checkout. Creates a pending order + stock hold, then the Razorpay order. */
function orderCreate_(ctx, d) {
  var online = onlineCheckoutStatus_();
  if (!online.enabled) throw appError_('Online payment is not available right now. Please order through WhatsApp.', 'ONLINE_DISABLED');
  var items = vCartItems_(d.items);
  var customer = vCustomer_(d.customer);
  var address = vAddress_(d.address);
  var notes = vStr_(d.notes, 'Order notes', { max: 500 });
  var expected = d.expectedTotal === undefined || d.expectedTotal === null || d.expectedTotal === '' ? null : vNum_(d.expectedTotal, 'Expected total', { min: 0 });
  rateLimit_('order:' + customer.mobile, 10, 600);

  var order = withLock_(function () {
    var q = computeQuote_(items, { couponCode: d.couponCode, pin: address.pin });
    if (!q.ok) throw appError_(q.issues[0] || 'Please review your cart.', 'CART_CHANGED', { quote: q });
    if (expected !== null && round2_(expected) !== q.total) {
      throw appError_('Prices or charges have changed since you opened checkout. Please review the new total of ' + money_(q.total) + '.', 'PRICE_CHANGED', { quote: q });
    }
    var rec = createOrderRecords_({ quote: q, customer: customer, address: address, notes: notes, source: 'Website',
      paymentMethod: 'Razorpay', paymentStatus: 'Pending', orderStatus: 'Order Placed' });
    rec.Reservation_Expires = reserveStock_(rec.Order_ID, q.lines, Number(setting_('RESERVATION_MINUTES')) || 20);
    updateRow_('Orders', rec);
    appendRow_('Payments', { Payment_ID: newId_('payment'), Order_ID: rec.Order_ID, Gateway: 'Razorpay', Amount: rec.Total_Amount, Currency: APP.CURRENCY,
      Payment_Status: 'Created', Signature_Verified: false, Created_At: nowStamp_(), Updated_At: nowStamp_(), Method: 'online' });
    return rec;
  });

  var rzp;
  try {
    rzp = razorpay_('post', '/v1/orders', { amount: Math.round(order.Total_Amount * 100), currency: APP.CURRENCY, receipt: order.Order_ID,
      payment_capture: 1, notes: { order_id: order.Order_ID } });
  } catch (e) {
    withLock_(function () {
      var o = findBy_('Orders', 'Order_ID', order.Order_ID);
      o.Order_Status = 'Cancelled'; o.Payment_Status = 'Failed'; o.Admin_Notes = 'Razorpay order could not be created: ' + e.message; o.Updated_At = nowStamp_();
      updateRow_('Orders', o);
      setReservationStatus_(o.Order_ID, 'Released');
    });
    throw appError_('We could not start the payment. Please try again or order through WhatsApp.', 'PAYMENT_START_FAILED');
  }
  withLock_(function () {
    var p = paymentRowForOrder_(order.Order_ID);
    p.Gateway_Order_ID = rzp.id; p.Updated_At = nowStamp_();
    updateRow_('Payments', p);
  });
  return {
    orderId: order.Order_ID, accessKey: order.Access_Key, total: order.Total_Amount, expiresAt: order.Reservation_Expires,
    razorpay: { keyId: getProp_(PROP.RAZORPAY_KEY_ID), orderId: rzp.id, amount: rzp.amount, currency: rzp.currency, name: setting_('BUSINESS_NAME'),
      description: 'Order ' + order.Order_ID, prefill: { name: customer.name, email: customer.email, contact: '+91' + customer.mobile } }
  };
}

/* ---------------------------- confirmation -------------------------- */

/**
 * Marks an order paid and deducts stock EXACTLY ONCE. Safe to call repeatedly (verify callback,
 * webhook, reconcile job). Inside the lock.
 * @param pay { gatewayOrderId, gatewayPaymentId, amount, method, signatureVerified, source }
 */
function confirmPaidOrder_(orderId, pay) {
  requireLock_();
  var o = findBy_('Orders', 'Order_ID', orderId);
  if (!o) throw new Error('confirmPaidOrder_: unknown order ' + orderId);
  var payments = filterBy_('Payments', 'Order_ID', orderId);
  var samePayment = payments.filter(function (p) { return p.Gateway_Payment_ID === pay.gatewayPaymentId && p.Payment_Status === 'Paid'; })[0];
  if (samePayment) return { order: o, already: true };

  if (o.Payment_Status === 'Paid') {
    // A second, different payment for an order already paid: record it for refund, never deduct twice.
    appendRow_('Payments', { Payment_ID: newId_('payment'), Order_ID: orderId, Gateway: 'Razorpay', Gateway_Order_ID: pay.gatewayOrderId,
      Gateway_Payment_ID: pay.gatewayPaymentId, Amount: pay.amount, Currency: APP.CURRENCY, Payment_Status: 'Paid',
      Signature_Verified: !!pay.signatureVerified, Payment_Date: nowStamp_(), Created_At: nowStamp_(), Updated_At: nowStamp_(), Method: pay.method || '',
      Notes: 'DUPLICATE payment for an already-paid order: refund required' });
    o.Admin_Notes = trimNote_(o.Admin_Notes + ' | Duplicate payment ' + pay.gatewayPaymentId + ' received: refund it.');
    updateRow_('Orders', o);
    __adminAlerts.push(['Duplicate payment on order ' + orderId, 'Payment ' + pay.gatewayPaymentId + ' was received for an order that was already paid. Please refund it in Razorpay and record the refund.']);
    return { order: o, duplicatePayment: true };
  }

  var p = payments.filter(function (x) { return x.Gateway_Order_ID === pay.gatewayOrderId; })[0] || payments[0];
  if (!p) p = appendRow_('Payments', { Payment_ID: newId_('payment'), Order_ID: orderId, Gateway: 'Razorpay', Created_At: nowStamp_(), Currency: APP.CURRENCY });
  p.Gateway_Order_ID = pay.gatewayOrderId || p.Gateway_Order_ID; p.Gateway_Payment_ID = pay.gatewayPaymentId; p.Amount = pay.amount;
  p.Payment_Status = 'Paid'; p.Signature_Verified = !!pay.signatureVerified || p.Signature_Verified; p.Payment_Date = nowStamp_();
  p.Method = pay.method || p.Method; p.Transaction_Reference = pay.reference || p.Transaction_Reference; p.Updated_At = nowStamp_();
  p.Notes = trimNote_((p.Notes ? p.Notes + ' | ' : '') + 'confirmed via ' + (pay.source || 'verify'));
  updateRow_('Payments', p);

  o.Payment_Status = 'Paid';
  o.Updated_At = nowStamp_();
  if (o.Stock_Deducted) { updateRow_('Orders', o); return { order: o, already: true }; }

  // Re-check stock: the hold may have expired before the customer paid.
  var items = filterBy_('Order_Items', 'Order_ID', orderId);
  var reserved = reservedMap_();
  var mine = {};
  filterBy_('Stock_Reservations', 'Order_ID', orderId).forEach(function (r) { if (r.Status === 'Active' && !isPast_(r.Expires_At)) mine[r.Product_ID] = (mine[r.Product_ID] || 0) + r.Quantity; });
  var short = items.filter(function (it) {
    var prod = findBy_('Products', 'Product_ID', it.Product_ID);
    var others = (reserved[it.Product_ID] || 0) - (mine[it.Product_ID] || 0);
    return !prod || prod.Stock_Quantity - others < it.Quantity;
  });
  if (short.length) {
    o.Order_Status = 'On Hold';
    o.Admin_Notes = trimNote_(o.Admin_Notes + ' | Paid after the stock hold expired and stock is short for: ' + short.map(function (s) { return s.Product_Name; }).join(', ') + '. Restock or refund.');
    updateRow_('Orders', o);
    setReservationStatus_(orderId, 'Released');
    __adminAlerts.push(['Order ' + orderId + ' paid but ON HOLD', o.Admin_Notes]);
    return { order: o, onHold: true };
  }
  items.forEach(function (it) { applyStockChange_(it.Product_ID, -it.Quantity, 'SALE', orderId, 'Order confirmed (' + (pay.source || 'payment') + ')', { email: 'system' }); });
  setReservationStatus_(orderId, 'Consumed');
  o.Stock_Deducted = true;
  if (o.Order_Status === 'Order Placed' || o.Order_Status === 'Cancelled' || o.Order_Status === 'On Hold') o.Order_Status = 'Payment Confirmed';
  updateRow_('Orders', o);
  consumeCoupon_(o.Coupon_Code);
  addCustomerStats_(o.Customer_ID, o.Total_Amount, 1);
  return { order: o, confirmed: true };
}

var __adminAlerts = [];
function flushAdminAlerts_() { var l = __adminAlerts; __adminAlerts = []; l.forEach(function (a) { notifyAdmin_(a[0], a[1]); }); }
function trimNote_(s) { return String(s || '').replace(/^\s*\|\s*/, '').slice(-1500); }

/* -------------------------- customer views -------------------------- */

function orderPublicView_(o, full) {
  var a = JSON.parse(o.Address_Snapshot || '{}');
  var s = shippingForOrder_(o.Order_ID);
  var view = {
    orderId: o.Order_ID, date: o.Order_Date, source: o.Order_Source, status: o.Order_Status, paymentStatus: o.Payment_Status, paymentMethod: o.Payment_Method,
    items: orderItems_(o.Order_ID).map(function (it) { return { name: it.name, sku: it.sku, packageSize: it.packageSize, quantity: it.quantity, unitPrice: it.unitPrice, lineTotal: it.lineTotal }; }),
    subtotal: o.Subtotal, discount: o.Discount, shipping: o.Shipping_Charge, tax: o.Tax, pricesIncludeTax: o.Prices_Include_Tax, total: o.Total_Amount,
    couponCode: o.Coupon_Code, shipment: publicShipping_(s), timeline: orderTimeline_(o)
  };
  if (full) {
    view.address = a; view.customer = { name: o.Customer_Name, mobile: o.Customer_Mobile, email: o.Customer_Email }; view.notes = o.Customer_Notes;
    view.reservationExpires = o.Payment_Status === 'Pending' ? o.Reservation_Expires : '';
  } else {
    view.address = { city: a.city, district: a.district, state: a.state, pin: a.pin };
    view.customer = { name: o.Customer_Name, mobile: '******' + String(o.Customer_Mobile).slice(-4) };
  }
  return view;
}

function orderTimeline_(o) {
  var steps = ['Order Placed', 'Payment Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'];
  if (o.Order_Source === 'WhatsApp' && o.Payment_Status !== 'Paid') steps.splice(1, 1);
  var idx = steps.indexOf(o.Order_Status);
  return steps.map(function (s, i) { return { label: s, done: idx >= 0 && i <= idx }; });
}

/** Confirmation page: order ID + the secret access key given only to the buyer. */
function orderGetPublic_(d) {
  var o = findBy_('Orders', 'Order_ID', vId_(d.orderId, 'order'));
  if (!o || !safeEquals_(String(d.accessKey || ''), o.Access_Key)) throw appError_('Order not found.', 'NOT_FOUND');
  return orderPublicView_(o, true);
}

/** Tracking page: order ID + the mobile number used on the order. Shows limited details. */
function orderTrack_(d) {
  var id = vId_(d.orderId, 'order');
  var mobile = vMobile_(d.mobile, 'Mobile number', true);
  rateLimit_('track:' + id, 10, 600);
  var o = findBy_('Orders', 'Order_ID', id);
  if (!o || o.Customer_Mobile !== mobile) throw appError_('We could not find an order with this order ID and mobile number.', 'NOT_FOUND');
  return orderPublicView_(o, false);
}

/* ------------------------------- admin ------------------------------ */

function orderSummary_(o) {
  return { orderId: o.Order_ID, date: o.Order_Date, customer: o.Customer_Name, mobile: o.Customer_Mobile, source: o.Order_Source,
    total: o.Total_Amount, paymentMethod: o.Payment_Method, paymentStatus: o.Payment_Status, status: o.Order_Status };
}

function filterOrders_(d) {
  var q = String(d.q || '').toLowerCase().trim();
  return readAll_('Orders').filter(function (o) {
    if (d.status && o.Order_Status !== d.status) return false;
    if (d.paymentStatus && o.Payment_Status !== d.paymentStatus) return false;
    if (d.source && o.Order_Source !== d.source) return false;
    if (d.from && o.Order_Date.slice(0, 10) < d.from) return false;
    if (d.to && o.Order_Date.slice(0, 10) > d.to) return false;
    if (q && (o.Order_ID + ' ' + o.Customer_Name + ' ' + o.Customer_Mobile).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }).reverse();
}

function ordersAdminList_(d) { return paginate_(filterOrders_(d).map(orderSummary_), d); }

function orderAdminGet_(d) {
  var o = findBy_('Orders', 'Order_ID', vId_(d.orderId, 'order'));
  if (!o) throw appError_('Order not found.', 'NOT_FOUND');
  var v = orderPublicView_(o, true);
  v.customerId = o.Customer_ID; v.adminNotes = o.Admin_Notes; v.stockDeducted = o.Stock_Deducted; v.enquiryId = o.Enquiry_ID;
  v.payments = filterBy_('Payments', 'Order_ID', o.Order_ID).map(paymentView_);
  var s = shippingForOrder_(o.Order_ID);
  v.shippingRecord = s ? { courier: s.Courier_Name, shipmentId: s.Shipment_ID, trackingNumber: s.Tracking_Number, trackingUrl: s.Tracking_URL,
    status: s.Shipping_Status, dispatchDate: s.Dispatch_Date, deliveryDate: s.Delivery_Date, notes: s.Notes } : null;
  v.allowedStatuses = ORDER_TRANSITIONS[o.Order_Status] || [];
  v.inventory = readAll_('Inventory_Log').filter(function (l) { return l.Order_ID === o.Order_ID; }).map(function (l) {
    return { product: l.Product_ID, type: l.Transaction_Type, quantity: l.Quantity, at: l.Created_At };
  });
  return v;
}

/** Status change with transition rules. Cancelling restores stock once (if not shipped). */
function orderUpdateStatus_(ctx, d) {
  var id = vId_(d.orderId, 'order');
  var to = vOneOf_(d.status, ORDER_STATUSES, 'order status');
  var note = vStr_(d.note, 'Note', { max: 300 });
  var res = withLock_(function () {
    var o = findBy_('Orders', 'Order_ID', id);
    if (!o) throw appError_('Order not found.', 'NOT_FOUND');
    var from = o.Order_Status;
    var allowed = ORDER_TRANSITIONS[from] || [];
    if (allowed.indexOf(to) < 0 && !canMove_(from, to)) throw appError_('An order cannot move from "' + from + '" to "' + to + '".');
    if (to === 'Refunded' && o.Payment_Status !== 'Refunded') throw appError_('Record the refund under Payments first.');
    if (['Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'].indexOf(to) >= 0 && !o.Stock_Deducted) {
      throw appError_('This order is not confirmed: payment is still ' + o.Payment_Status.toLowerCase() + '.');
    }
    if (to === 'Cancelled') cancelOrderInLock_(o, ctx.user, note || 'Cancelled by admin');
    else { o.Order_Status = to; o.Updated_At = nowStamp_(); }
    if (note) o.Admin_Notes = trimNote_(o.Admin_Notes + ' | ' + nowStamp_() + ' ' + note);
    updateRow_('Orders', o);
    return { from: from, to: to };
  });
  audit_(ctx.user, 'ORDER_STATUS', 'Order', id, res.from + ' -> ' + res.to + (note ? ': ' + note : ''));
  ctx.after.push(function () { sendOrderEmail_(id, to === 'Cancelled' ? 'cancelled' : 'status'); });
  ctx.after.push(flushLowStockAlerts_);
  invalidateCatalog_();
  return { ok: true, status: to };
}

/** Restores stock if it was deducted and the goods have not left; releases holds. Inside the lock. */
function cancelOrderInLock_(o, user, reason) {
  if (['Shipped', 'Out for Delivery', 'Delivered'].indexOf(o.Order_Status) >= 0) throw appError_('A shipped order cannot be cancelled. Record a return/refund instead.');
  if (o.Stock_Deducted) {
    filterBy_('Order_Items', 'Order_ID', o.Order_ID).forEach(function (it) {
      if (findBy_('Products', 'Product_ID', it.Product_ID)) applyStockChange_(it.Product_ID, it.Quantity, 'RESTOCK_CANCEL', o.Order_ID, reason, user);
    });
    o.Stock_Deducted = false;
    if (o.Payment_Status === 'Paid') addCustomerStats_(o.Customer_ID, -o.Total_Amount, -1);
  }
  setReservationStatus_(o.Order_ID, 'Released');
  if (o.Payment_Status === 'Pending') o.Payment_Status = 'Failed';
  o.Order_Status = 'Cancelled';
  o.Updated_At = nowStamp_();
}

function orderAddNote_(ctx, d) {
  var id = vId_(d.orderId, 'order'), note = vStr_(d.note, 'Note', { required: true, max: 500 });
  withLock_(function () {
    var o = findBy_('Orders', 'Order_ID', id);
    if (!o) throw appError_('Order not found.', 'NOT_FOUND');
    o.Admin_Notes = trimNote_(o.Admin_Notes + ' | ' + nowStamp_() + ' ' + ctx.user.name + ': ' + note);
    o.Updated_At = nowStamp_();
    updateRow_('Orders', o);
  });
  audit_(ctx.user, 'ORDER_NOTE', 'Order', id, note);
  return { ok: true };
}

function ordersCsv_(d) {
  var orders = filterOrders_(d);
  var headers = ['Order ID', 'Date', 'Source', 'Customer', 'Mobile', 'Email', 'Items', 'Subtotal', 'Discount', 'Shipping', 'Tax', 'Total', 'Payment Method', 'Payment Status', 'Order Status', 'City', 'PIN', 'Coupon'];
  var itemsBy = {};
  readAll_('Order_Items').forEach(function (it) { (itemsBy[it.Order_ID] = itemsBy[it.Order_ID] || []).push(it.Product_Name + ' x' + it.Quantity); });
  var rows = orders.map(function (o) {
    var a = JSON.parse(o.Address_Snapshot || '{}');
    return [o.Order_ID, o.Order_Date, o.Order_Source, o.Customer_Name, o.Customer_Mobile, o.Customer_Email, (itemsBy[o.Order_ID] || []).join('; '),
      o.Subtotal, o.Discount, o.Shipping_Charge, o.Tax, o.Total_Amount, o.Payment_Method, o.Payment_Status, o.Order_Status, a.city || '', a.pin || '', o.Coupon_Code];
  });
  return { filename: 'orders-' + today_() + '.csv', csv: toCsv_(headers, rows) };
}
