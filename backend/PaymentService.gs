/**
 * PaymentService.gs: Razorpay (orders API, signature check, server-side payment lookup, webhook,
 * reconciliation, refunds) and offline payments for WhatsApp orders.
 *
 * An order is marked paid ONLY after the server has (1) checked the checkout signature or received
 * a webhook with the secret URL token AND (2) fetched the payment from Razorpay's API with our secret
 * and seen status "captured" for the right Razorpay order and amount.
 *
 * Apps Script note: doPost cannot read HTTP headers, so the X-Razorpay-Signature header of webhooks
 * cannot be checked. The webhook is therefore treated only as a hint: its token in the URL must match,
 * and the payment is always re-fetched from Razorpay's API before anything changes.
 */

function razorpay_(method, path, payload) {
  var id = getProp_(PROP.RAZORPAY_KEY_ID), secret = getProp_(PROP.RAZORPAY_KEY_SECRET);
  if (!id || !secret) throw appError_('Razorpay is not configured.', 'NOT_CONFIGURED');
  var opts = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Basic ' + Utilities.base64Encode(id + ':' + secret) } };
  if (payload) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(payload); }
  var res = UrlFetchApp.fetch('https://api.razorpay.com' + path, opts);
  var code = res.getResponseCode();
  var body = {};
  try { body = JSON.parse(res.getContentText() || '{}'); } catch (e) { body = {}; }
  if (code >= 300) {
    var msg = body.error && body.error.description ? body.error.description : 'HTTP ' + code;
    console.error('Razorpay ' + method + ' ' + path + ' failed: ' + msg);
    throw appError_('Payment gateway error: ' + msg, 'GATEWAY');
  }
  return body;
}

function razorpaySignature_(rzpOrderId, rzpPaymentId) {
  return bytesToHex_(Utilities.computeHmacSha256Signature(rzpOrderId + '|' + rzpPaymentId, getProp_(PROP.RAZORPAY_KEY_SECRET)));
}

function paymentRowForOrder_(orderId) {
  var rows = filterBy_('Payments', 'Order_ID', orderId);
  return rows.length ? rows[0] : null;
}

function paymentView_(p) {
  return { id: p.Payment_ID, orderId: p.Order_ID, gateway: p.Gateway, gatewayOrderId: p.Gateway_Order_ID, gatewayPaymentId: p.Gateway_Payment_ID,
    amount: p.Amount, currency: p.Currency, status: p.Payment_Status, signatureVerified: p.Signature_Verified, reference: p.Transaction_Reference,
    date: p.Payment_Date, method: p.Method, refundAmount: p.Refund_Amount, refundReference: p.Refund_Reference, notes: p.Notes, createdAt: p.Created_At };
}

/**
 * Fetches the payment from Razorpay and confirms the order if it is captured for this order/amount.
 * Returns 'paid' | 'pending' | 'failed'.
 */
function settleRazorpayPayment_(orderId, gatewayOrderId, paymentId, signatureVerified, source) {
  var pay = razorpay_('get', '/v1/payments/' + encodeURIComponent(paymentId));
  if (pay.order_id !== gatewayOrderId) throw appError_('Payment does not belong to this order.', 'PAYMENT_MISMATCH');
  if (pay.status === 'authorized') {
    // auto-capture should have done this; capture explicitly so money is never left authorised only
    pay = razorpay_('post', '/v1/payments/' + encodeURIComponent(paymentId) + '/capture', { amount: pay.amount, currency: pay.currency });
  }
  if (pay.status === 'failed') {
    withLock_(function () {
      var p = paymentRowForOrder_(orderId);
      if (p && p.Payment_Status !== 'Paid') {
        p.Notes = trimNote_(p.Notes + ' | failed attempt ' + paymentId + ': ' + (pay.error_description || pay.error_code || ''));
        p.Updated_At = nowStamp_(); updateRow_('Payments', p);
      }
    });
    return 'failed';
  }
  if (pay.status !== 'captured') return 'pending';
  var result = withLock_(function () {
    var o = findBy_('Orders', 'Order_ID', orderId);
    if (Math.round(o.Total_Amount * 100) !== Number(pay.amount) || pay.currency !== APP.CURRENCY) {
      o.Order_Status = 'On Hold';
      o.Admin_Notes = trimNote_(o.Admin_Notes + ' | Amount mismatch: paid ' + pay.amount / 100 + ' ' + pay.currency + ', order total ' + o.Total_Amount + '. Check and refund.');
      o.Updated_At = nowStamp_(); updateRow_('Orders', o);
      __adminAlerts.push(['Payment amount mismatch on ' + orderId, o.Admin_Notes]);
      return { mismatch: true };
    }
    return confirmPaidOrder_(orderId, { gatewayOrderId: gatewayOrderId, gatewayPaymentId: paymentId, amount: round2_(pay.amount / 100),
      method: pay.method || 'online', signatureVerified: signatureVerified, source: source, reference: pay.acquirer_data ? (pay.acquirer_data.rrn || pay.acquirer_data.upi_transaction_id || pay.acquirer_data.bank_transaction_id || '') : '' });
  });
  if (result.mismatch) return 'failed';
  if (result.confirmed) {
    var oid = orderId;
    __afterCommit.push(function () { sendOrderEmail_(oid, 'confirmed'); notifyAdmin_('New paid order ' + oid, 'A new order was paid online. Open the admin dashboard to process it.'); });
  }
  return 'paid';
}

var __afterCommit = [];
function flushAfterCommit_() { var l = __afterCommit; __afterCommit = []; l.forEach(function (fn) { try { fn(); } catch (e) { console.error('after-commit failed: ' + e); } }); flushAdminAlerts_(); flushLowStockAlerts_(); }

/** Checkout success callback from the browser. */
function paymentVerify_(ctx, d) {
  var orderId = vId_(d.orderId, 'order');
  var o = findBy_('Orders', 'Order_ID', orderId);
  if (!o || !safeEquals_(String(d.accessKey || ''), o.Access_Key)) throw appError_('Order not found.', 'NOT_FOUND');
  var rzpOrder = vStr_(d.razorpay_order_id, 'razorpay_order_id', { required: true, max: 60 });
  var rzpPayment = vStr_(d.razorpay_payment_id, 'razorpay_payment_id', { required: true, max: 60 });
  var sig = vStr_(d.razorpay_signature, 'razorpay_signature', { required: true, max: 200 });
  var p = paymentRowForOrder_(orderId);
  if (!p || p.Gateway_Order_ID !== rzpOrder) throw appError_('This payment does not match the order.', 'PAYMENT_MISMATCH');
  if (!safeEquals_(razorpaySignature_(rzpOrder, rzpPayment), sig)) {
    withLock_(function () {
      var row = paymentRowForOrder_(orderId);
      row.Notes = trimNote_(row.Notes + ' | INVALID signature for payment ' + rzpPayment + ' at ' + nowStamp_()); row.Updated_At = nowStamp_();
      updateRow_('Payments', row);
    });
    audit_(null, 'PAYMENT_SIGNATURE_INVALID', 'Order', orderId, rzpPayment);
    throw appError_('We could not verify this payment. If money was debited, it will be confirmed or refunded automatically. Contact us with your order ID.', 'INVALID_SIGNATURE');
  }
  var state = settleRazorpayPayment_(orderId, rzpOrder, rzpPayment, true, 'checkout');
  ctx.after.push(flushAfterCommit_);
  var fresh = findBy_('Orders', 'Order_ID', orderId);
  return { state: state, order: orderPublicView_(fresh, true) };
}

/** Customer closed/failed the Razorpay window. The stock hold stays until it expires so they can retry. */
function paymentFailed_(d) {
  var orderId = vId_(d.orderId, 'order');
  var o = findBy_('Orders', 'Order_ID', orderId);
  if (!o || !safeEquals_(String(d.accessKey || ''), o.Access_Key)) throw appError_('Order not found.', 'NOT_FOUND');
  var reason = vStr_(d.reason, 'reason', { max: 200 });
  withLock_(function () {
    var p = paymentRowForOrder_(orderId);
    if (p && p.Payment_Status !== 'Paid') { p.Notes = trimNote_(p.Notes + ' | customer: ' + (reason || 'payment not completed') + ' ' + nowStamp_()); p.Updated_At = nowStamp_(); updateRow_('Payments', p); }
  });
  return { ok: true, retryUntil: o.Reservation_Expires };
}

/** POST ?hook=razorpay&key=<token>. Always answers 200 for a valid token so Razorpay doesn't retry forever. */
function razorpayWebhook_(key, body) {
  var expected = getProp_(PROP.RAZORPAY_WEBHOOK_TOKEN);
  if (!expected || !safeEquals_(String(key || ''), expected)) return { ok: false };
  try {
    var evt = JSON.parse(body || '{}');
    var ent = evt.payload && evt.payload.payment && evt.payload.payment.entity;
    if (!ent && evt.payload && evt.payload.order) ent = { order_id: evt.payload.order.entity.id, id: null };
    if (!ent || !ent.order_id) return { ok: true, ignored: true };
    var payRow = findBy_('Payments', 'Gateway_Order_ID', ent.order_id);
    if (!payRow) return { ok: true, ignored: 'unknown order' };
    var paymentId = ent.id;
    if (!paymentId) {
      var list = razorpay_('get', '/v1/orders/' + encodeURIComponent(ent.order_id) + '/payments');
      var cap = (list.items || []).filter(function (x) { return x.status === 'captured' || x.status === 'authorized'; })[0];
      if (!cap) return { ok: true, state: 'pending' };
      paymentId = cap.id;
    }
    var state = settleRazorpayPayment_(payRow.Order_ID, ent.order_id, paymentId, false, 'webhook:' + (evt.event || ''));
    flushAfterCommit_();
    return { ok: true, state: state };
  } catch (e) {
    console.error('webhook error: ' + (e && e.stack || e));
    return { ok: true, error: 'logged' };
  }
}

/**
 * Time-triggered (and admin button): confirms payments that arrived late, captures authorised ones,
 * and cancels unpaid orders whose stock hold expired.
 */
function reconcilePendingPayments_() {
  var summary = { checked: 0, paid: 0, expired: 0, errors: 0 };
  var pending = readAll_('Orders').filter(function (o) { return o.Order_Source === 'Website' && o.Payment_Status === 'Pending' && o.Order_Status !== 'Cancelled'; });
  var hasKeys = !!(getProp_(PROP.RAZORPAY_KEY_ID) && getProp_(PROP.RAZORPAY_KEY_SECRET));
  pending.forEach(function (o) {
    summary.checked++;
    try {
      var p = paymentRowForOrder_(o.Order_ID);
      if (hasKeys && p && p.Gateway_Order_ID) {
        var list = razorpay_('get', '/v1/orders/' + encodeURIComponent(p.Gateway_Order_ID) + '/payments');
        var cap = (list.items || []).filter(function (x) { return x.status === 'captured' || x.status === 'authorized'; })[0];
        if (cap && settleRazorpayPayment_(o.Order_ID, p.Gateway_Order_ID, cap.id, false, 'reconcile') === 'paid') { summary.paid++; return; }
      }
      if (isPast_(o.Reservation_Expires)) {
        withLock_(function () {
          var fresh = findBy_('Orders', 'Order_ID', o.Order_ID);
          if (fresh.Payment_Status !== 'Pending') return;
          setReservationStatus_(fresh.Order_ID, 'Released');
          fresh.Order_Status = 'Cancelled'; fresh.Payment_Status = 'Expired'; fresh.Updated_At = nowStamp_();
          fresh.Admin_Notes = trimNote_(fresh.Admin_Notes + ' | Auto-cancelled: not paid before ' + fresh.Reservation_Expires);
          updateRow_('Orders', fresh);
          var row = paymentRowForOrder_(fresh.Order_ID);
          if (row && row.Payment_Status === 'Created') { row.Payment_Status = 'Expired'; row.Updated_At = nowStamp_(); updateRow_('Payments', row); }
        });
        summary.expired++;
      }
    } catch (e) { summary.errors++; console.error('reconcile ' + o.Order_ID + ': ' + e); }
  });
  flushAfterCommit_();
  if (summary.paid || summary.expired) invalidateCatalog_();
  return summary;
}

/* ------------------------------- admin ------------------------------ */

function paymentsList_(d) {
  var rows = readAll_('Payments').slice().reverse();
  if (d.status) rows = rows.filter(function (p) { return p.Payment_Status === d.status; });
  if (d.q) { var q = String(d.q).toLowerCase(); rows = rows.filter(function (p) { return (p.Order_ID + ' ' + p.Gateway_Payment_ID + ' ' + p.Gateway_Order_ID).toLowerCase().indexOf(q) >= 0; }); }
  return paginate_(rows.map(paymentView_), d);
}

/**
 * Records a refund. viaGateway=true asks Razorpay to refund (needs the payment ID); otherwise the
 * admin records a refund already made (UPI/bank/cash). restock=true adds returned goods back.
 */
function paymentRecordRefund_(ctx, d) {
  var orderId = vId_(d.orderId, 'order');
  var amount = vNum_(d.amount, 'Refund amount', { required: true, gt: 0 });
  var reason = vStr_(d.reason, 'Reason', { required: true, max: 300 });
  var o = findBy_('Orders', 'Order_ID', orderId);
  if (!o) throw appError_('Order not found.', 'NOT_FOUND');
  var paid = filterBy_('Payments', 'Order_ID', orderId).filter(function (p) { return p.Payment_Status === 'Paid' || p.Payment_Status === 'Partially Refunded'; })[0];
  if (!paid) throw appError_('There is no received payment on this order to refund.');
  var refundedSoFar = paid.Refund_Amount || 0;
  if (round2_(refundedSoFar + amount) > paid.Amount) throw appError_('Refund exceeds the amount paid (' + money_(paid.Amount - refundedSoFar) + ' left).');
  var ref = vStr_(d.reference, 'Refund reference', { max: 100 });
  if (vBool_(d.viaGateway)) {
    if (paid.Gateway !== 'Razorpay' || !paid.Gateway_Payment_ID) throw appError_('This payment was not made through Razorpay.');
    var r = razorpay_('post', '/v1/payments/' + encodeURIComponent(paid.Gateway_Payment_ID) + '/refund', { amount: Math.round(amount * 100), notes: { order_id: orderId, reason: reason } });
    ref = r.id;
  } else if (!ref) throw appError_('Enter the refund reference (UPI / bank / cash note).');
  withLock_(function () {
    var p = findBy_('Payments', 'Payment_ID', paid.Payment_ID);
    p.Refund_Amount = round2_((p.Refund_Amount || 0) + amount);
    p.Refund_Reference = [p.Refund_Reference, ref].filter(String).join(', ');
    p.Payment_Status = p.Refund_Amount >= p.Amount ? 'Refunded' : 'Partially Refunded';
    p.Notes = trimNote_(p.Notes + ' | refund ' + amount + ': ' + reason); p.Updated_At = nowStamp_();
    updateRow_('Payments', p);
    var fresh = findBy_('Orders', 'Order_ID', orderId);
    fresh.Payment_Status = p.Payment_Status;
    if (vBool_(d.restock) && fresh.Stock_Deducted) {
      filterBy_('Order_Items', 'Order_ID', orderId).forEach(function (it) { applyStockChange_(it.Product_ID, it.Quantity, 'RETURN', orderId, 'Returned: ' + reason, ctx.user); });
      fresh.Stock_Deducted = false;
    }
    if (p.Payment_Status === 'Refunded' && (fresh.Order_Status === 'Cancelled' || fresh.Order_Status === 'Delivered')) fresh.Order_Status = 'Refunded';
    fresh.Admin_Notes = trimNote_(fresh.Admin_Notes + ' | Refund ' + money_(amount) + ' (' + ref + '): ' + reason);
    fresh.Updated_At = nowStamp_();
    updateRow_('Orders', fresh);
  });
  audit_(ctx.user, 'REFUND_RECORDED', 'Order', orderId, money_(amount) + ' ' + ref + ' ' + reason);
  ctx.after.push(function () { sendOrderEmail_(orderId, 'refund'); });
  return { ok: true, reference: ref };
}

/** WhatsApp/offline orders: admin records that money was received (UPI, bank, cash). */
function paymentMarkPaidOffline_(ctx, d) {
  var orderId = vId_(d.orderId, 'order');
  var method = vOneOf_(d.method, OFFLINE_PAYMENT_METHODS, 'payment method');
  var ref = vStr_(d.reference, 'Payment reference', { required: method !== 'Cash' && method !== 'Cash on Delivery', max: 100 });
  withLock_(function () {
    var o = findBy_('Orders', 'Order_ID', orderId);
    if (!o) throw appError_('Order not found.', 'NOT_FOUND');
    if (o.Order_Source === 'Website') throw appError_('Online orders are confirmed by Razorpay, not manually.');
    if (o.Payment_Status === 'Paid') throw appError_('This order is already marked paid.');
    var p = paymentRowForOrder_(orderId);
    p.Payment_Status = 'Paid'; p.Method = method; p.Transaction_Reference = ref; p.Payment_Date = nowStamp_(); p.Amount = o.Total_Amount; p.Updated_At = nowStamp_();
    updateRow_('Payments', p);
    o.Payment_Status = 'Paid'; o.Payment_Method = method; o.Updated_At = nowStamp_();
    updateRow_('Orders', o);
    addCustomerStats_(o.Customer_ID, o.Total_Amount, 0);
  });
  audit_(ctx.user, 'PAYMENT_RECORDED', 'Order', orderId, method + ' ' + ref);
  return { ok: true };
}
