/**
 * WhatsAppService.gs: WhatsApp click-to-chat ENQUIRIES and admin confirmation into real orders.
 * A WhatsApp message is an enquiry only: no stock moves until an admin confirms it.
 * Uses the official number from Settings only. No automated/unofficial WhatsApp sending.
 */

function buildWhatsAppMessage_(enquiryId, quote, name, request) {
  var lines = ['Hello ' + setting_('BUSINESS_NAME') + ',', 'I would like to order:', ''];
  quote.lines.forEach(function (l, i) {
    lines.push((i + 1) + '. ' + l.name + (l.packageSize ? ' - ' + l.packageSize : '') + (l.sku ? ' (SKU: ' + l.sku + ')' : ''));
    lines.push('   Qty: ' + l.quantity + (l.unitPrice ? ' x ' + money_(l.unitPrice) + ' = ' + money_(l.lineSubtotal) : '') + (l.ok ? '' : ' [' + l.issue + ']'));
  });
  lines.push('');
  lines.push('Items total (website prices): ' + money_(quote.subtotal));
  lines.push('Delivery charge and final total: please confirm.');
  lines.push('');
  lines.push('Enquiry ref: ' + enquiryId);
  if (name) lines.push('Name: ' + name);
  if (request) lines.push('Request: ' + request);
  return lines.join('\n');
}

function enquiryCreate_(d) {
  if (!whatsappEnabled_()) throw appError_('WhatsApp ordering is not available yet.', 'WHATSAPP_DISABLED');
  var items = vCartItems_(d.items);
  var name = vStr_(d.name, 'Name', { max: 80 });
  var mobile = d.mobile ? vMobile_(d.mobile, 'Mobile number', false) : '';
  var request = vStr_(d.request, 'Request', { max: 300 });
  var q = computeQuote_(items, {});
  var lines = q.lines.filter(function (l) { return l.name !== 'Unavailable product'; });
  if (!lines.length) throw appError_('These products are not available.');
  var saved = withLock_(function () {
    var rec = { Enquiry_ID: newId_('enquiry'), Created_At: nowStamp_(),
      Items_JSON: JSON.stringify(lines.map(function (l) { return { productId: l.productId, name: l.name, sku: l.sku, packageSize: l.packageSize, quantity: l.quantity, unitPrice: l.unitPrice }; })),
      Subtotal: q.subtotal, Customer_Name: name, Customer_Mobile: mobile, Customer_Request: request, Status: 'Open', Order_ID: '', Updated_At: nowStamp_() };
    return appendRow_('Enquiries', rec);
  });
  var msg = buildWhatsAppMessage_(saved.Enquiry_ID, { lines: lines, subtotal: q.subtotal }, name, request);
  return { enquiryId: saved.Enquiry_ID, message: msg, url: 'https://wa.me/' + setting_('WHATSAPP_NUMBER') + '?text=' + encodeURIComponent(msg) };
}

function enquiriesList_(d) {
  var rows = readAll_('Enquiries').slice().reverse();
  if (d.status) rows = rows.filter(function (e) { return e.Status === d.status; });
  return paginate_(rows.map(function (e) {
    return { id: e.Enquiry_ID, at: e.Created_At, items: JSON.parse(e.Items_JSON || '[]'), subtotal: e.Subtotal, name: e.Customer_Name,
      mobile: e.Customer_Mobile, request: e.Customer_Request, status: e.Status, orderId: e.Order_ID };
  }), d);
}

/**
 * Admin confirms a WhatsApp order after checking stock, address and delivery.
 * Stock is deducted now (exactly once), inside the lock.
 */
function enquiryConfirm_(ctx, d) {
  var items = vCartItems_(d.items);
  var customer = vCustomer_(d.customer);
  var address = vAddress_(d.address);
  var method = vOneOf_(d.paymentMethod, OFFLINE_PAYMENT_METHODS, 'payment method');
  var paidNow = vBool_(d.paid);
  var ref = vStr_(d.paymentReference, 'Payment reference', { max: 100 });
  if (paidNow && !ref && method !== 'Cash' && method !== 'Cash on Delivery') throw appError_('Enter the payment reference (UPI / bank transaction ID).');
  var notes = vStr_(d.notes, 'Notes', { max: 500 });
  var enquiryId = d.enquiryId ? vId_(d.enquiryId, 'enquiry') : '';
  var shipOverride = d.shippingCharge === undefined || d.shippingCharge === '' || d.shippingCharge === null ? undefined : vNum_(d.shippingCharge, 'Shipping charge', { min: 0, max: 100000 });

  var order = withLock_(function () {
    if (enquiryId) {
      var e0 = findBy_('Enquiries', 'Enquiry_ID', enquiryId);
      if (!e0) throw appError_('Enquiry not found.', 'NOT_FOUND');
      if (e0.Status !== 'Open') throw appError_('This enquiry is already ' + e0.Status.toLowerCase() + (e0.Order_ID ? ' (order ' + e0.Order_ID + ')' : '') + '.');
    }
    var q = computeQuote_(items, { couponCode: d.couponCode, pin: address.pin });
    var blocking = q.lines.filter(function (l) { return !l.ok; });
    if (blocking.length) throw appError_(blocking.map(function (l) { return l.name + ': ' + l.issue; }).join(' '), 'CART_CHANGED', { quote: q });
    if (!q.shipping.configured && shipOverride === undefined) throw appError_('Shipping charge is not configured. Enter the shipping charge for this order.');
    var rec = createOrderRecords_({ quote: q, customer: customer, address: address, notes: notes, source: 'WhatsApp', enquiryId: enquiryId,
      shippingCharge: shipOverride, paymentMethod: method, paymentStatus: paidNow ? 'Paid' : 'Pending', orderStatus: paidNow ? 'Payment Confirmed' : 'Order Placed' });
    q.lines.forEach(function (l) { applyStockChange_(l.productId, -l.quantity, 'SALE', rec.Order_ID, 'WhatsApp order confirmed by ' + ctx.user.email, ctx.user); });
    rec.Stock_Deducted = true;
    updateRow_('Orders', rec);
    appendRow_('Payments', { Payment_ID: newId_('payment'), Order_ID: rec.Order_ID, Gateway: 'Offline', Amount: rec.Total_Amount, Currency: APP.CURRENCY,
      Payment_Status: paidNow ? 'Paid' : 'Pending', Signature_Verified: false, Transaction_Reference: ref, Payment_Date: paidNow ? nowStamp_() : '',
      Created_At: nowStamp_(), Updated_At: nowStamp_(), Method: method, Notes: 'Recorded by ' + ctx.user.email });
    consumeCoupon_(rec.Coupon_Code);
    addCustomerStats_(rec.Customer_ID, paidNow ? rec.Total_Amount : 0, 1);
    if (enquiryId) {
      var e = findBy_('Enquiries', 'Enquiry_ID', enquiryId);
      e.Status = 'Confirmed'; e.Order_ID = rec.Order_ID; e.Updated_At = nowStamp_();
      updateRow_('Enquiries', e);
    }
    return rec;
  });
  audit_(ctx.user, 'WHATSAPP_ORDER_CONFIRMED', 'Order', order.Order_ID, (enquiryId || 'no enquiry') + ' total ' + order.Total_Amount + ' ' + method + (paidNow ? ' paid' : ' unpaid'));
  ctx.after.push(function () { sendOrderEmail_(order.Order_ID, 'confirmed'); });
  ctx.after.push(flushLowStockAlerts_);
  invalidateCatalog_();
  return { orderId: order.Order_ID, accessKey: order.Access_Key, total: order.Total_Amount };
}

function enquiryClose_(ctx, d) {
  var id = vId_(d.enquiryId, 'enquiry');
  var reason = vStr_(d.reason, 'Reason', { max: 200 });
  withLock_(function () {
    var e = findBy_('Enquiries', 'Enquiry_ID', id);
    if (!e) throw appError_('Enquiry not found.', 'NOT_FOUND');
    if (e.Status !== 'Open') throw appError_('This enquiry is already ' + e.Status.toLowerCase() + '.');
    e.Status = 'Closed'; e.Customer_Request = trimNote_(e.Customer_Request + (reason ? ' | closed: ' + reason : '')); e.Updated_At = nowStamp_();
    updateRow_('Enquiries', e);
  });
  audit_(ctx.user, 'ENQUIRY_CLOSED', 'Enquiry', id, reason);
  return { ok: true };
}
