/**
 * NotificationService.gs: customer and admin emails (MailApp, sent from the script owner's account).
 * Emails are sent AFTER the order transaction committed and every failure is caught, so an email
 * problem can never undo or corrupt a valid order.
 */

function esc_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function notifyAdmin_(subject, text) {
  try {
    var to = setting_('ALERT_EMAIL');
    if (!to) return false;
    MailApp.sendEmail({ to: to, subject: '[' + setting_('BUSINESS_NAME') + '] ' + subject, body: text, name: setting_('SENDER_NAME') || APP.NAME });
    return true;
  } catch (e) { console.error('admin email failed: ' + e); return false; }
}

var EMAIL_SUBJECTS = {
  confirmed: 'Order {id} confirmed',
  status: 'Order {id} update: {status}',
  cancelled: 'Order {id} cancelled',
  refund: 'Refund for order {id}'
};

/** kind: confirmed | status | cancelled | refund. Returns true if sent. */
function sendOrderEmail_(orderId, kind) {
  try {
    if (!settingBool_('EMAIL_NOTIFICATIONS')) return false;
    clearMemo_();
    var o = findBy_('Orders', 'Order_ID', orderId);
    if (!o || !o.Customer_Email) return false;
    var s = shippingForOrder_(orderId);
    if (kind === 'status' && o.Order_Status === 'Shipped' && s) kind = 'status';
    var subject = (EMAIL_SUBJECTS[kind] || EMAIL_SUBJECTS.status).replace('{id}', o.Order_ID).replace('{status}', o.Order_Status);
    var biz = setting_('BUSINESS_NAME');
    var site = setting_('SITE_URL');
    var items = orderItems_(orderId);
    var rows = items.map(function (it) {
      return '<tr><td style="padding:6px 0">' + esc_(it.name) + (it.packageSize ? ' <span style="color:#666">' + esc_(it.packageSize) + '</span>' : '') +
        ' &times; ' + it.quantity + '</td><td style="padding:6px 0;text-align:right">' + esc_(money_(it.lineTotal)) + '</td></tr>';
    }).join('');
    var intro = {
      confirmed: o.Payment_Status === 'Paid' ? 'Thank you! We have received your payment and your order is confirmed.' : 'Thank you! Your order is confirmed.',
      status: 'Your order status is now <b>' + esc_(o.Order_Status) + '</b>.',
      cancelled: 'Your order has been cancelled. If you paid online, the refund will be processed to the original payment method.',
      refund: 'A refund has been recorded for your order. Payment status: <b>' + esc_(o.Payment_Status) + '</b>.'
    }[kind] || '';
    var track = s && (s.Tracking_Number || s.Tracking_URL) ? '<p>Courier: ' + esc_(s.Courier_Name) + (s.Tracking_Number ? ' &middot; Tracking no. ' + esc_(s.Tracking_Number) : '') +
      (s.Tracking_URL ? ' &middot; <a href="' + esc_(s.Tracking_URL) + '">Track shipment</a>' : '') + '</p>' : '';
    var link = site ? '<p><a href="' + esc_(site + '/order/?id=' + o.Order_ID + '&k=' + o.Access_Key) + '" style="color:#1F4D3A">View your order</a></p>' : '';
    var html = '<div style="font-family:Arial,sans-serif;max-width:560px;color:#2B2B2B">' +
      '<h2 style="color:#1F4D3A;margin-bottom:4px">' + esc_(biz) + '</h2>' +
      '<p>Hello ' + esc_(o.Customer_Name) + ',</p><p>' + intro + '</p>' +
      '<p><b>Order ID:</b> ' + esc_(o.Order_ID) + '<br><b>Date:</b> ' + esc_(o.Order_Date) + '<br><b>Payment:</b> ' + esc_(o.Payment_Status) + '</p>' +
      '<table style="width:100%;border-collapse:collapse;border-top:1px solid #ddd">' + rows +
      (o.Discount ? '<tr><td>Discount</td><td style="text-align:right">-' + esc_(money_(o.Discount)) + '</td></tr>' : '') +
      '<tr><td>Shipping</td><td style="text-align:right">' + esc_(money_(o.Shipping_Charge)) + '</td></tr>' +
      '<tr><td><b>Total</b></td><td style="text-align:right"><b>' + esc_(money_(o.Total_Amount)) + '</b></td></tr></table>' +
      track + link +
      '<p style="color:#666;font-size:12px">' + esc_([setting_('PHONE'), setting_('EMAIL')].filter(String).join(' · ')) + '</p></div>';
    MailApp.sendEmail({ to: o.Customer_Email, subject: subject, htmlBody: html, name: setting_('SENDER_NAME') || biz, replyTo: setting_('EMAIL') || undefined });
    return true;
  } catch (e) {
    console.error('order email failed for ' + orderId + ': ' + e);
    return false;
  }
}
