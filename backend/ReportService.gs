/**
 * ReportService.gs: sales, product, category, status, payment-method and inventory reports.
 * Sales figures count orders whose stock was deducted (confirmed) and that are not cancelled/refunded.
 */

var REPORT_TYPES = ['daily', 'weekly', 'monthly', 'product', 'category', 'status', 'payment_method', 'inventory', 'low_stock', 'stock_movement'];

function reportRun_(d) {
  var type = vOneOf_(d.type, REPORT_TYPES, 'report');
  var from = vDate_(d.from, 'From', false) || '2000-01-01';
  var to = vDate_(d.to, 'To', false) || '2999-12-31';
  var orders = readAll_('Orders').filter(function (o) { var k = o.Order_Date.slice(0, 10); return k >= from && k <= to; });
  var counted = orders.filter(function (o) { return o.Stock_Deducted && o.Order_Status !== 'Cancelled' && o.Order_Status !== 'Refunded'; });
  var out;
  var group = function (keyFn) {
    var m = {}, keys = [];
    counted.forEach(function (o) {
      var k = keyFn(o);
      if (!m[k]) { m[k] = { orders: 0, sales: 0, discount: 0, shipping: 0, tax: 0 }; keys.push(k); }
      m[k].orders++; m[k].sales = round2_(m[k].sales + o.Total_Amount); m[k].discount = round2_(m[k].discount + o.Discount);
      m[k].shipping = round2_(m[k].shipping + o.Shipping_Charge); m[k].tax = round2_(m[k].tax + o.Tax);
    });
    keys.sort();
    return keys.map(function (k) { return [k, m[k].orders, m[k].sales, m[k].discount, m[k].shipping, m[k].tax]; });
  };
  var salesCols = ['Period', 'Orders', 'Sales (₹)', 'Discount (₹)', 'Shipping (₹)', 'Tax (₹)'];
  if (type === 'daily') out = { columns: salesCols, rows: group(function (o) { return o.Order_Date.slice(0, 10); }) };
  else if (type === 'monthly') out = { columns: salesCols, rows: group(function (o) { return o.Order_Date.slice(0, 7); }) };
  else if (type === 'weekly') out = { columns: salesCols, rows: group(function (o) { return weekStart_(o.Order_Date.slice(0, 10)); }) };
  else if (type === 'product' || type === 'category') {
    var ids = {}; counted.forEach(function (o) { ids[o.Order_ID] = true; });
    var prods = {}, cats = categoryMap_();
    readAll_('Products').forEach(function (p) { prods[p.Product_ID] = p; });
    var m = {}, keys = [];
    readAll_('Order_Items').forEach(function (it) {
      if (!ids[it.Order_ID]) return;
      var p = prods[it.Product_ID];
      var k = type === 'product' ? it.Product_ID : (p && cats[p.Category_ID] ? cats[p.Category_ID].Category_Name : 'Uncategorised');
      if (!m[k]) { m[k] = { name: type === 'product' ? it.Product_Name : k, sku: it.SKU, qty: 0, sales: 0 }; keys.push(k); }
      m[k].qty += it.Quantity; m[k].sales = round2_(m[k].sales + it.Line_Total);
    });
    keys.sort(function (a, b) { return m[b].sales - m[a].sales; });
    out = type === 'product'
      ? { columns: ['Product ID', 'Product', 'SKU', 'Units sold', 'Sales (₹)'], rows: keys.map(function (k) { return [k, m[k].name, m[k].sku, m[k].qty, m[k].sales]; }) }
      : { columns: ['Category', 'Units sold', 'Sales (₹)'], rows: keys.map(function (k) { return [k, m[k].qty, m[k].sales]; }) };
  } else if (type === 'status') {
    var s = {}; ORDER_STATUSES.forEach(function (x) { s[x] = { n: 0, v: 0 }; });
    orders.forEach(function (o) { s[o.Order_Status] = s[o.Order_Status] || { n: 0, v: 0 }; s[o.Order_Status].n++; s[o.Order_Status].v = round2_(s[o.Order_Status].v + o.Total_Amount); });
    out = { columns: ['Status', 'Orders', 'Value (₹)'], rows: Object.keys(s).map(function (k) { return [k, s[k].n, s[k].v]; }) };
  } else if (type === 'payment_method') {
    var pm = {};
    orders.forEach(function (o) { var k = o.Payment_Method + ' / ' + o.Payment_Status; pm[k] = pm[k] || { n: 0, v: 0 }; pm[k].n++; pm[k].v = round2_(pm[k].v + o.Total_Amount); });
    out = { columns: ['Method / status', 'Orders', 'Value (₹)'], rows: Object.keys(pm).sort().map(function (k) { return [k, pm[k].n, pm[k].v]; }) };
  } else if (type === 'inventory' || type === 'low_stock') {
    var rows = inventoryList_({});
    if (type === 'low_stock') rows = rows.filter(function (r) { return r.state !== 'in'; });
    out = { columns: ['Product ID', 'Product', 'SKU', 'Category', 'Status', 'Stock', 'Reserved', 'Available', 'Threshold', 'Stock value (₹)'],
      rows: rows.map(function (r) { return [r.id, r.name, r.sku, r.category, r.status, r.stock, r.reserved, r.available, r.threshold, r.value]; }) };
  } else {
    var names = {}; readAll_('Products').forEach(function (p) { names[p.Product_ID] = p.Product_Name; });
    out = { columns: ['Date', 'Product', 'Type', 'Qty', 'Before', 'After', 'Order', 'Reason', 'By'],
      rows: readAll_('Inventory_Log').filter(function (l) { var k = l.Created_At.slice(0, 10); return k >= from && k <= to; })
        .map(function (l) { return [l.Created_At, names[l.Product_ID] || l.Product_ID, l.Transaction_Type, l.Quantity, l.Previous_Stock, l.New_Stock, l.Order_ID, l.Reason, l.Updated_By]; }) };
  }
  out.type = type; out.from = from; out.to = to;
  out.csv = toCsv_(out.columns, out.rows);
  out.filename = type + '-report-' + today_() + '.csv';
  return out;
}

/** Monday of the week for a yyyy-MM-dd date. */
function weekStart_(ds) {
  var p = ds.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  var dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
