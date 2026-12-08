/**
 * CouponService.gs: coupon rules. Discounts are always computed on the server.
 */

/** Returns { ok, coupon, discount, message } for a subtotal. Never throws for a bad code. */
function evaluateCoupon_(code, subtotal) {
  code = String(code || '').trim().toUpperCase();
  if (!code) return { ok: false, discount: 0, message: '' };
  if (!/^[A-Z0-9\-_]{3,30}$/.test(code)) return { ok: false, discount: 0, message: 'This coupon code is not valid.' };
  var c = readAll_('Coupons').filter(function (x) { return x.Coupon_Code === code; })[0];
  if (!c || c.Status !== 'Active') return { ok: false, discount: 0, message: 'This coupon code is not valid.' };
  var today = today_();
  if (c.Start_Date && today < c.Start_Date) return { ok: false, discount: 0, message: 'This coupon is not active yet.' };
  if (c.End_Date && today > c.End_Date) return { ok: false, discount: 0, message: 'This coupon has expired.' };
  if (c.Usage_Limit > 0 && c.Used_Count >= c.Usage_Limit) return { ok: false, discount: 0, message: 'This coupon has reached its usage limit.' };
  if (c.Minimum_Order_Value > 0 && subtotal < c.Minimum_Order_Value) {
    return { ok: false, discount: 0, message: 'Add items worth ' + money_(c.Minimum_Order_Value - subtotal) + ' more to use this coupon (minimum ' + money_(c.Minimum_Order_Value) + ').' };
  }
  var disc = c.Discount_Type === 'Percent' ? subtotal * c.Discount_Value / 100 : c.Discount_Value;
  if (c.Discount_Type === 'Percent' && c.Maximum_Discount > 0) disc = Math.min(disc, c.Maximum_Discount);
  disc = round2_(Math.min(disc, subtotal));
  return { ok: true, coupon: c, discount: disc, message: 'Coupon applied: you save ' + money_(disc) + '.' };
}

function couponsList_() {
  return readAll_('Coupons').map(function (c) {
    return { id: c.Coupon_ID, code: c.Coupon_Code, type: c.Discount_Type, value: c.Discount_Value, minOrder: c.Minimum_Order_Value,
      maxDiscount: c.Maximum_Discount, start: c.Start_Date, end: c.End_Date, usageLimit: c.Usage_Limit, used: c.Used_Count, status: c.Status, description: c.Description };
  });
}

function couponSave_(ctx, d) {
  var code = vStr_(d.code, 'Coupon code', { required: true, max: 30 }).toUpperCase();
  if (!/^[A-Z0-9\-_]{3,30}$/.test(code)) throw appError_('Coupon code: 3-30 letters, numbers, - or _.');
  var type = vOneOf_(d.type, ['Percent', 'Flat'], 'discount type');
  var value = vNum_(d.value, 'Discount value', { required: true, gt: 0, max: type === 'Percent' ? 100 : 1000000 });
  var f = {
    minOrder: vNum_(d.minOrder, 'Minimum order value', { min: 0 }),
    maxDiscount: vNum_(d.maxDiscount, 'Maximum discount', { min: 0 }),
    start: vDate_(d.start, 'Start date', false), end: vDate_(d.end, 'End date', false),
    usageLimit: vNum_(d.usageLimit, 'Usage limit', { integer: true, min: 0 }),
    status: vOneOf_(d.status || 'Active', ['Active', 'Inactive'], 'status'),
    description: vStr_(d.description, 'Description', { max: 200 })
  };
  if (f.start && f.end && f.end < f.start) throw appError_('End date is before the start date.');
  var saved = withLock_(function () {
    var clash = readAll_('Coupons').filter(function (c) { return c.Coupon_Code === code && c.Coupon_ID !== d.id; })[0];
    if (clash) throw appError_('This coupon code already exists.');
    var c = d.id ? findBy_('Coupons', 'Coupon_ID', vId_(d.id, 'coupon')) : { Coupon_ID: newId_('coupon'), Used_Count: 0, Created_At: nowStamp_() };
    if (!c) throw appError_('Coupon not found.', 'NOT_FOUND');
    c.Coupon_Code = code; c.Discount_Type = type; c.Discount_Value = value; c.Minimum_Order_Value = f.minOrder; c.Maximum_Discount = f.maxDiscount;
    c.Start_Date = f.start; c.End_Date = f.end; c.Usage_Limit = f.usageLimit; c.Status = f.status; c.Description = f.description;
    return d.id ? updateRow_('Coupons', c) : appendRow_('Coupons', c);
  });
  audit_(ctx.user, d.id ? 'COUPON_UPDATED' : 'COUPON_CREATED', 'Coupon', saved.Coupon_ID, code + ' ' + type + ' ' + value + ' ' + f.status);
  return { id: saved.Coupon_ID };
}

/** Called inside the order transaction when an order is confirmed. */
function consumeCoupon_(code) {
  if (!code) return;
  var c = readAll_('Coupons').filter(function (x) { return x.Coupon_Code === code; })[0];
  if (c) { c.Used_Count = (c.Used_Count || 0) + 1; updateRow_('Coupons', c); }
}
