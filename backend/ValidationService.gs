/**
 * ValidationService.gs: every value from the browser is validated here before use.
 */

function vStr_(value, label, opts) {
  opts = opts || {};
  var s = value === null || value === undefined ? '' : String(value);
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!opts.multiline) s = s.replace(/[\r\n]+/g, ' ');
  if (opts.required && !s) throw appError_(label + ' is required.');
  var max = opts.max || 200;
  if (s.length > max) throw appError_(label + ' must be ' + max + ' characters or fewer.');
  return s;
}

function vNum_(value, label, opts) {
  opts = opts || {};
  if (value === null || value === undefined || String(value).trim() === '') {
    if (opts.required) throw appError_(label + ' is required.');
    return opts.dflt !== undefined ? opts.dflt : 0;
  }
  var n = Number(value);
  if (!isFinite(n)) throw appError_(label + ' must be a number.');
  if (opts.min !== undefined && n < opts.min) throw appError_(label + (opts.min === 0 ? ' cannot be negative.' : ' must be at least ' + opts.min + '.'));
  if (opts.gt !== undefined && !(n > opts.gt)) throw appError_(label + ' must be more than ' + opts.gt + '.');
  if (opts.max !== undefined && n > opts.max) throw appError_(label + ' cannot be more than ' + opts.max + '.');
  if (opts.integer && Math.floor(n) !== n) throw appError_(label + ' must be a whole number.');
  return opts.integer ? n : round2_(n);
}

function vBool_(v) { return v === true || String(v).toUpperCase() === 'TRUE' || v === 1 || v === '1'; }

function vOneOf_(value, list, label) {
  var s = vStr_(value, label, { required: true, max: 60 });
  for (var i = 0; i < list.length; i++) if (String(list[i]).toLowerCase() === s.toLowerCase()) return list[i];
  throw appError_('Please choose a valid ' + label + '.');
}

/** Indian mobile: 10 digits starting 6-9; accepts +91 / 0 prefixes and spaces. Returns 10 digits. */
function vMobile_(value, label, required) {
  label = label || 'Mobile number';
  var raw = vStr_(value, label, { required: required !== false, max: 20 });
  if (!raw) return '';
  var d = raw.replace(/[\s\-()]/g, '');
  if (/^\+91/.test(d)) d = d.slice(3); else if (/^91\d{10}$/.test(d)) d = d.slice(2); else if (/^0\d{10}$/.test(d)) d = d.slice(1);
  if (!/^[6-9]\d{9}$/.test(d)) throw appError_('Please enter a valid 10-digit Indian mobile number.', 'VALIDATION', { field: 'mobile' });
  return d;
}

function vPin_(value, required) {
  var s = vStr_(value, 'PIN code', { required: required !== false, max: 6 });
  if (!s) return '';
  if (!/^[1-9]\d{5}$/.test(s)) throw appError_('Please enter a valid 6-digit PIN code.', 'VALIDATION', { field: 'pin' });
  return s;
}

function vEmail_(value, label, required) {
  var s = vStr_(value, label || 'Email', { required: !!required, max: 254 }).toLowerCase();
  if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) throw appError_('Please enter a valid email address.', 'VALIDATION', { field: 'email' });
  return s;
}

function vDate_(value, label, required) {
  var s = vStr_(value, label, { required: !!required, max: 10 });
  if (!s) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw appError_(label + ' must be a date (YYYY-MM-DD).');
  var p = s.split('-').map(Number), d = new Date(p[0], p[1] - 1, p[2]);
  if (d.getFullYear() !== p[0] || d.getMonth() !== p[1] - 1 || d.getDate() !== p[2]) throw appError_(label + ' is not a valid date.');
  return s;
}

function vId_(value, label) {
  var s = vStr_(value, label, { required: true, max: 40 });
  if (!/^[A-Za-z0-9][A-Za-z0-9_\-]{1,39}$/.test(s)) throw appError_('Invalid ' + label + '.');
  return s;
}

/** URL: https only (or a site-relative /path). */
function vUrl_(value, label) {
  var s = vStr_(value, label, { max: 1000 });
  if (!s) return '';
  if (!/^https:\/\/[^\s<>"']+$/i.test(s) && !/^\/[A-Za-z0-9_\-\/.]+$/.test(s)) throw appError_(label + ' must be an https:// link.');
  return s;
}

/** Cart lines from the browser: only productId + quantity are trusted (as identifiers). */
function vCartItems_(items) {
  if (!Array.isArray(items) || !items.length) throw appError_('Your cart is empty.', 'EMPTY_CART');
  if (items.length > 50) throw appError_('Too many different items in one order (max 50).');
  var merged = {}, order = [];
  items.forEach(function (it) {
    var id = vId_(it && it.productId, 'product');
    var q = vNum_(it && it.quantity, 'Quantity', { required: true, integer: true, min: 1, max: 999 });
    if (!merged[id]) { merged[id] = 0; order.push(id); }
    merged[id] += q;
  });
  return order.map(function (id) { return { productId: id, quantity: merged[id] }; });
}

function vAddress_(a) {
  a = a || {};
  return {
    fullName: vStr_(a.fullName, 'Full name', { required: true, max: 80 }),
    mobile: vMobile_(a.mobile, 'Mobile number', true),
    line1: vStr_(a.line1, 'House / building', { required: true, max: 150 }),
    line2: vStr_(a.line2, 'Street / area', { required: true, max: 150 }),
    landmark: vStr_(a.landmark, 'Landmark', { max: 100 }),
    city: vStr_(a.city, 'City', { required: true, max: 60 }),
    district: vStr_(a.district, 'District', { required: true, max: 60 }),
    state: vOneOf_(a.state, INDIAN_STATES, 'state'),
    pin: vPin_(a.pin, true)
  };
}

var INDIAN_STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand',
  'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
  'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
