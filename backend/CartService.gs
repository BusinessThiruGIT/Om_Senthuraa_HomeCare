/**
 * CartService.gs: cart validation and the checkout price engine.
 * The browser sends only product IDs and quantities. Every price, discount, tax and shipping
 * amount is computed here from the Products sheet and Settings.
 */

/**
 * @param items  [{productId, quantity}] (already validated by vCartItems_)
 * @param opts   { couponCode, pin }
 */
function computeQuote_(items, opts) {
  opts = opts || {};
  var reserved = reservedMap_();
  var inclusive = settingBool_('PRICES_INCLUDE_GST');
  var issues = [];
  var lines = items.map(function (it) {
    var p = findBy_('Products', 'Product_ID', it.productId);
    var line = { productId: it.productId, quantity: it.quantity, ok: true, issue: '' };
    if (!p || p.Product_Status !== 'Active' || productMissing_(p)) {
      line.ok = false; line.issue = 'This product is no longer available.';
      line.name = p ? p.Product_Name : 'Unavailable product';
      line.unitPrice = 0; line.lineSubtotal = 0;
      issues.push(line.name + ': no longer available');
      return line;
    }
    var cat = findBy_('Categories', 'Category_ID', p.Category_ID);
    if (!cat || cat.Status !== 'Active') { line.ok = false; line.issue = 'This product is no longer available.'; }
    var avail = availableQty_(p, reserved);
    line.sku = p.SKU; line.name = p.Product_Name; line.slug = p.Slug; line.packageSize = p.Package_Size; line.unit = p.Unit;
    line.image = productImages_(p)[0] || ''; line.mrp = p.MRP; line.unitPrice = p.Selling_Price; line.gstRate = p.GST_Rate || 0;
    line.available = avail; line.shipsNationwide = p.Ships_Nationwide;
    line.lineSubtotal = round2_(p.Selling_Price * it.quantity);
    if (line.ok && avail <= 0) { line.ok = false; line.issue = 'Out of stock.'; }
    else if (line.ok && avail < it.quantity) { line.ok = false; line.issue = 'Only ' + avail + ' left in stock.'; }
    if (!line.ok) issues.push(line.name + ': ' + line.issue);
    return line;
  });

  var subtotal = round2_(lines.reduce(function (a, l) { return a + (l.lineSubtotal || 0); }, 0));
  var coupon = evaluateCoupon_(opts.couponCode, subtotal);
  if (opts.couponCode && !coupon.ok) issues.push(coupon.message);
  var discount = coupon.ok ? coupon.discount : 0;

  // Spread the discount across lines in proportion to their value (exact to the paisa).
  var left = discount, valued = lines.filter(function (l) { return l.lineSubtotal > 0; });
  valued.forEach(function (l, i) {
    l.discount = i === valued.length - 1 ? round2_(left) : round2_(discount * l.lineSubtotal / subtotal);
    left = round2_(left - l.discount);
  });
  var tax = 0, itemsTotal = 0;
  lines.forEach(function (l) {
    l.discount = l.discount || 0;
    var net = round2_((l.lineSubtotal || 0) - l.discount);
    var r = Number(l.gstRate) || 0;
    l.tax = inclusive ? round2_(net * r / (100 + r)) : round2_(net * r / 100);
    l.lineTotal = inclusive ? net : round2_(net + l.tax);
    tax = round2_(tax + l.tax);
    itemsTotal = round2_(itemsTotal + l.lineTotal);
  });

  var shipping = shippingQuote_(lines, round2_(subtotal - discount), opts.pin);
  if (opts.pin && !shipping.serviceable) issues.push(shipping.message);
  var total = round2_(itemsTotal + (shipping.charge || 0));
  var minOrder = settingNum_('MIN_ORDER_VALUE');
  if (minOrder !== null && subtotal - discount < minOrder) issues.push('Minimum order value is ' + money_(minOrder) + '.');

  return {
    lines: lines, subtotal: subtotal, discount: discount,
    coupon: { code: coupon.ok ? coupon.coupon.Coupon_Code : '', applied: coupon.ok, message: coupon.message },
    shipping: shipping, tax: tax, pricesIncludeTax: inclusive, total: total,
    issues: issues, ok: !issues.length && lines.every(function (l) { return l.ok; }) && shipping.configured,
    online: onlineCheckoutStatus_()
  };
}

function cartValidate_(d) {
  var items = vCartItems_(d.items);
  var q = computeQuote_(items, {});
  return { lines: q.lines, subtotal: q.subtotal, issues: q.issues };
}

function checkoutQuote_(d) {
  var items = vCartItems_(d.items);
  var pin = d.pin ? vPin_(d.pin, false) : '';
  return computeQuote_(items, { couponCode: d.couponCode, pin: pin });
}
