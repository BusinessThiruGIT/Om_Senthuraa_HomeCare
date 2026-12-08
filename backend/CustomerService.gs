/**
 * CustomerService.gs: customers are identified by their mobile number (unique).
 */

/** Finds or creates the customer for this mobile, updating name/email. Inside the lock. */
function upsertCustomer_(name, mobile, email) {
  requireLock_();
  var c = findBy_('Customers', 'Mobile', mobile);
  if (c) {
    var changed = false;
    if (name && c.Full_Name !== name) { c.Full_Name = name; changed = true; }
    if (email && c.Email !== email) { c.Email = email; changed = true; }
    if (changed) { c.Updated_At = nowStamp_(); updateRow_('Customers', c); }
    return c;
  }
  return appendRow_('Customers', { Customer_ID: newId_('customer'), Full_Name: name, Mobile: mobile, Email: email || '',
    Created_At: nowStamp_(), Updated_At: nowStamp_(), Total_Orders: 0, Total_Spent: 0 });
}

function addCustomerStats_(customerId, amount, count) {
  requireLock_();
  var c = findBy_('Customers', 'Customer_ID', customerId);
  if (!c) return;
  c.Total_Orders = Math.max(0, (c.Total_Orders || 0) + count);
  c.Total_Spent = round2_(Math.max(0, (c.Total_Spent || 0) + amount));
  c.Updated_At = nowStamp_();
  updateRow_('Customers', c);
}

function customersList_(d) {
  var q = String(d.q || '').toLowerCase().trim();
  var rows = readAll_('Customers').filter(function (c) {
    return !q || (c.Full_Name + ' ' + c.Mobile + ' ' + c.Email + ' ' + c.Customer_ID).toLowerCase().indexOf(q) >= 0;
  }).map(function (c) {
    return { id: c.Customer_ID, name: c.Full_Name, mobile: c.Mobile, email: c.Email, orders: c.Total_Orders, spent: c.Total_Spent, since: c.Created_At };
  });
  var sort = d.sort || 'recent';
  rows.sort(sort === 'spent' ? function (a, b) { return b.spent - a.spent; } : function (a, b) { return b.since.localeCompare(a.since); });
  return paginate_(rows, d);
}

function customerGet_(d) {
  var c = findBy_('Customers', 'Customer_ID', vId_(d.id, 'customer'));
  if (!c) throw appError_('Customer not found.', 'NOT_FOUND');
  return {
    id: c.Customer_ID, name: c.Full_Name, mobile: c.Mobile, email: c.Email, orders: c.Total_Orders, spent: c.Total_Spent, since: c.Created_At,
    addresses: filterBy_('Addresses', 'Customer_ID', c.Customer_ID).map(addressView_),
    orderList: filterBy_('Orders', 'Customer_ID', c.Customer_ID).reverse().map(orderSummary_)
  };
}
