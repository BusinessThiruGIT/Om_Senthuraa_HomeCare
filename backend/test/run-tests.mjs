// Acceptance tests: run the REAL .gs backend in the in-memory Apps Script shim.
//   npm test            (from backend/)
// Covers master-prompt section 19: checkout, payments, WhatsApp, inventory, admin & security.
import crypto from 'node:crypto';
import { createGas, installRazorpayMock, realDriveLayout } from './gas-shim.mjs';

let passed = 0, failed = 0;
const results = [];
function check(name, cond, detail = '') {
  if (cond) { passed++; results.push(['PASS', name]); }
  else { failed++; results.push(['FAIL', name + (detail ? ' :: ' + detail : '')]); }
}
const rid = () => crypto.randomUUID();
const ok = (r, label) => { if (!r.ok) throw new Error(label + ' failed: ' + JSON.stringify(r.error)); return r.data; };
const code = (r) => (r.ok ? 'OK' : r.error.code);

const OWNER_PW = 'Senthuraa2026secure';
const ADDRESS = { fullName: 'Test Customer', mobile: '9876543210', line1: '12, Test Street', line2: 'Gandhi Nagar', landmark: '', city: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', pin: '641001' };
const CUSTOMER = { name: 'Test Customer', mobile: '+91 98765 43210', email: 'buyer@test.local' };

/** Fresh store: setup + seed from the real Drive layout + owner signed in. */
function fresh(opts = {}) {
  const gas = createGas({ drive: realDriveLayout(), quiet: true });
  gas.g.setup();
  gas.g.seedFromDrive();
  const line = gas.logs.find((l) => l.includes('temporary password'));
  const temp = line.match(/temporary password: (\S+)/)[1];
  let t = ok(gas.call('auth.login', { email: 'owner@test.local', password: temp }), 'login').token;
  ok(gas.call('auth.changePassword', { currentPassword: temp, newPassword: OWNER_PW }, { token: t, requestId: rid() }), 'change pw');
  const admin = (action, payload = {}) => gas.call(action, payload, { token: t, requestId: rid() });
  // Most tests check the strict catalogue; the coming-soon preview has its own tests.
  if (!opts.comingSoon) ok(admin('settings.save', { values: { SHOW_COMING_SOON: 'FALSE' } }), 'coming soon off');
  return { gas, admin, temp };
}

function productBySlug(gas, slug) { return gas.sheetRows('Products').find((p) => p.Slug === slug); }

/** Fill in the fields the owner must supply, activate, add stock. Values here are TEST fixtures only. */
function completeProduct(admin, id, { price, mrp, size = '100 g', stock = 0, gst = 0, nationwide = true, lowStock = 2 }) {
  const p = ok(admin('products.get', { id }), 'get');
  ok(admin('products.save', { ...p, id, price, mrp, packageSize: size, gstRate: gst, shipsNationwide: nationwide, lowStock }), 'save ' + id);
  ok(admin('products.setStatus', { id, status: 'Active' }), 'activate ' + id);
  if (stock) ok(admin('inventory.adjust', { productId: id, type: 'ADJUST_IN', quantity: stock, reason: 'test stock' }), 'stock');
}

function configureShop(admin, extra = {}) {
  ok(admin('settings.save', { values: { SHIPPING_FLAT_RATE: '50', FREE_SHIPPING_ABOVE: '500', WHATSAPP_NUMBER: '9000000001', ALERT_EMAIL: 'alerts@test.local', ...extra } }), 'settings');
}

function enableOnline(gas, admin) {
  const rzp = installRazorpayMock(gas);
  ok(admin('settings.save', { values: { ONLINE_PAYMENTS_ENABLED: 'TRUE' } }), 'enable online');
  return rzp;
}

function placeOrder(gas, items, extra = {}) {
  return gas.call('order.create', { items, customer: CUSTOMER, address: ADDRESS, ...extra }, { requestId: rid() });
}

/* ======================================================================= */

// ---------- Setup & seed ----------
{
  const { gas, admin } = fresh();
  const sheets = Object.keys(gas.spreadsheets[gas.props.SHEET_ID].sheets);
  const required = ['Products', 'Categories', 'Customers', 'Addresses', 'Orders', 'Order_Items', 'Payments', 'Inventory_Log', 'Coupons', 'Shipping', 'Settings'];
  check('setup creates the 11 required sheets', required.every((s) => sheets.includes(s)), sheets.join(','));
  check('setup leaves business details blank (no invented data)', ['PHONE', 'WHATSAPP_NUMBER', 'EMAIL', 'ADDRESS', 'GSTIN', 'SHIPPING_FLAT_RATE'].every((k) => gas.sheetRows('Settings').find((s) => s.Setting_Key === k).Setting_Value === ''));
  const cats = gas.sheetRows('Categories'), prods = gas.sheetRows('Products');
  check('seed: 4 categories from Drive folders', cats.length === 4, cats.map((c) => c.Category_Name).join(','));
  check('seed: 16 products, all Draft', prods.length === 16 && prods.every((p) => p.Product_Status === 'Draft'), prods.length + '');
  check('seed: prices blank (0) and SKU blank', prods.every((p) => !p.MRP && !p.Selling_Price && !p.SKU));
  check('seed: group shots used as category images, not products',
    !prods.some((p) => /flavour|herbal soaps/i.test(p.Product_Name)) && cats.find((c) => c.Category_Name === 'Agarbatti').Category_Image === 'drive:1E3dv1ztrDw0Kf7Xx75lugXvr9s-Swzzj' && cats.find((c) => c.Category_Name === 'Soap').Category_Image.startsWith('drive:'));
  check('seed: names cleaned from file names', ['Dheep Cone (Saambarani)', 'Panja Kavya Vilakku', 'Potato with Aloevera', 'Dish Wash Gel', 'Herbal Wonder Oil'].every((n) => prods.some((p) => p.Product_Name === n)), prods.map((p) => p.Product_Name).join(' | '));
  check('seed: each product mapped to its own Drive photo', prods.every((p) => /^drive:/.test(p.Main_Image_URL)) && new Set(prods.map((p) => p.Main_Image_URL)).size === 16);
  gas.g.seedFromDrive();
  check('seed is idempotent', gas.sheetRows('Products').length === 16 && gas.sheetRows('Categories').length === 4);
  const cat = ok(gas.call('catalog.get', {}), 'catalog');
  check('draft products are not public', cat.products.length === 0 && cat.categories.length === 0);
  const jas = productBySlug(gas, 'jasmine');
  check('activating an incomplete product is refused', code(admin('products.setStatus', { id: jas.Product_ID, status: 'Active' })) === 'INCOMPLETE');
}

// ---------- Coming-soon preview (drafts with photos) ----------
{
  const { gas, admin } = fresh({ comingSoon: true });
  let cat = ok(gas.call('catalog.get', {}), 'catalog');
  check('coming soon: drafts with a photo are listed', cat.products.length === 16 && cat.products.every((p) => p.comingSoon === true) && cat.categories.length === 4);
  check('coming soon: no price, stock or invented data', cat.products.every((p) => p.price === 0 && p.mrp === 0 && p.stock === 'out' && p.available === 0 && !p.sku));
  const jas = productBySlug(gas, 'jasmine');
  check('coming soon: cannot be quoted or ordered', (() => { const q = gas.call('checkout.quote', { items: [{ productId: jas.Product_ID, quantity: 1 }] }); return !(q.ok && q.data.ok); })());
  check('coming soon: photos included in the build export', ok(gas.call('build.images', {}, { token: gas.props.BUILD_TOKEN }), 'imgs').some((x) => x.ref === jas.Main_Image_URL));
  completeProduct(admin, jas.Product_ID, { price: 90, mrp: 100, stock: 20 });
  cat = ok(gas.call('catalog.get', {}), 'catalog');
  const pj = cat.products.find((p) => p.slug === 'jasmine');
  check('coming soon: an activated product shows normally', pj.comingSoon === false && pj.price === 90 && cat.products.length === 16);
  ok(admin('settings.save', { values: { SHOW_COMING_SOON: 'FALSE' } }), 'off');
  cat = ok(gas.call('catalog.get', {}), 'catalog');
  check('coming soon: switching it off hides drafts', cat.products.length === 1 && cat.products[0].slug === 'jasmine');
}

// ---------- Suggested content drafts ----------
{
  const { gas, admin } = fresh();
  ok(admin('content.save', { key: 'about_intro', title: 'About', body: 'Owner text', approved: true }), 'own text');
  const r = ok(admin('content.loadDrafts'), 'drafts');
  const rows = Object.fromEntries(gas.sheetRows('Content').map((c) => [c.Content_Key, c]));
  check('drafts: fill empty blocks, never overwrite owner text', rows.about_intro.Body === 'Owner text' && rows.about_intro.Approved === true && !r.filled.includes('about_intro') && rows.policy_privacy.Body.length > 200);
  check('drafts: never approved automatically', r.filled.every((k) => rows[k].Approved === false));
  check('drafts: no invented testimonials or offers', !rows.home_testimonials.Body && !rows.home_offers.Body);
  const cat = ok(gas.call('catalog.get', {}), 'cat');
  check('drafts: policies/FAQ public with draft notice, home/about hidden until approved', cat.content.policy_terms && cat.content.policy_terms.approved === false && cat.content.faq && !cat.content.home_hero_title && !cat.content.about_story);
  check('drafts: second load changes nothing', ok(admin('content.loadDrafts'), 'again').filled.length === 0);
}

// ---------- Admin security ----------
{
  const { gas, admin, temp } = fresh();
  check('old temp password no longer works', code(gas.call('auth.login', { email: 'owner@test.local', password: temp })) === 'AUTH_FAILED');
  check('admin API without a session is refused', code(gas.call('products.list', {})) === 'AUTH');
  check('forged token is refused', code(gas.call('orders.list', {}, { token: 'a'.repeat(64) })) === 'AUTH');
  const st = ok(admin('users.save', { name: 'Staff One', email: 'staff@test.local', role: 'Staff' }), 'staff');
  let stTok = ok(gas.call('auth.login', { email: 'staff@test.local', password: st.tempPassword }), 'staff login').token;
  check('temporary password must be changed first', code(gas.call('products.list', {}, { token: stTok })) === 'MUST_CHANGE');
  ok(gas.call('auth.changePassword', { currentPassword: st.tempPassword, newPassword: 'StaffPass12345' }, { token: stTok, requestId: rid() }), 'staff pw');
  check('staff can list products', code(gas.call('products.list', {}, { token: stTok })) === 'OK');
  check('staff cannot change settings (role check on server)', code(gas.call('settings.save', { values: { PHONE: '1' } }, { token: stTok, requestId: rid() })) === 'FORBIDDEN');
  check('staff cannot see payments', code(gas.call('payments.list', {}, { token: stTok })) === 'FORBIDDEN');
  for (let i = 0; i < 5; i++) gas.call('auth.login', { email: 'staff@test.local', password: 'wrong-password-1' });
  check('account locks after 5 failed sign-ins', code(gas.call('auth.login', { email: 'staff@test.local', password: 'StaffPass12345' })) === 'LOCKED');
  ok(admin('users.save', { id: st.id, name: 'Staff One', email: 'staff@test.local', role: 'Staff', status: 'Inactive' }), 'deactivate');
  check('deactivated user session stops working immediately', code(gas.call('products.list', {}, { token: stTok })) === 'AUTH');
  check('mutating call without requestId is refused', code(gas.call('settings.save', { values: {} }, { token: 'x' })) === 'AUTH' && code(admin('settings.get')) === 'OK');
  check('unknown action is refused', code(gas.call('setup', {})) === 'BAD_REQUEST');
  check('audit log records admin actions', gas.sheetRows('Audit_Log').some((a) => a.Action === 'USER_CREATED') && gas.sheetRows('Audit_Log').some((a) => a.Action === 'ACCESS_DENIED'));
  check('admin cannot deactivate themselves', code(admin('users.save', { id: 'USR001', name: 'Store Owner', email: 'owner@test.local', role: 'Owner', status: 'Inactive' })) === 'VALIDATION');
}

// ---------- Catalogue, pricing, coupons, shipping, tax ----------
{
  const { gas, admin } = fresh();
  const jas = productBySlug(gas, 'jasmine'), rose = productBySlug(gas, 'rose'), oil = productBySlug(gas, 'herbal-wonder-oil');
  check('selling price above MRP is refused', code(admin('products.save', { ...ok(admin('products.get', { id: jas.Product_ID }), 'g'), price: 120, mrp: 100 })) === 'VALIDATION');
  completeProduct(admin, jas.Product_ID, { price: 90, mrp: 100, stock: 20 });
  completeProduct(admin, rose.Product_ID, { price: 45, mrp: 50, stock: 5, gst: 18 });
  completeProduct(admin, oil.Product_ID, { price: 200, mrp: 200, stock: 3, gst: 12, nationwide: false });
  let cat = ok(gas.call('catalog.get', {}), 'catalog');
  check('active complete products appear in catalogue', cat.products.length === 3 && cat.categories.length === 2);
  const pj = cat.products.find((p) => p.slug === 'jasmine');
  check('discount % computed on server', pj.discountPct === 10 && pj.price === 90 && pj.mrp === 100);
  check('catalogue never contains secrets or cost/admin fields', !JSON.stringify(cat).match(/SECRET|Password|Access_Key|Admin_Notes|local_dev_secret/i));
  check('best sellers empty without real sales', cat.bestSellers.length === 0);
  check('duplicate SKU refused', (() => {
    ok(admin('products.save', { ...ok(admin('products.get', { id: jas.Product_ID }), 'g'), sku: 'AG-JAS' }), 'sku1');
    return code(admin('products.save', { ...ok(admin('products.get', { id: rose.Product_ID }), 'g'), sku: 'ag-jas' })) === 'VALIDATION';
  })());

  const items = [{ productId: jas.Product_ID, quantity: 2, price: 1 }, { productId: rose.Product_ID, quantity: 2, unitPrice: 0.01 }];
  let q = ok(gas.call('checkout.quote', { items }), 'quote');
  check('server ignores browser prices', q.subtotal === 270, 'subtotal ' + q.subtotal);
  check('shipping not configured -> online checkout not ok', q.ok === false && q.shipping.configured === false);
  configureShop(admin);
  q = ok(gas.call('checkout.quote', { items }), 'quote2');
  check('GST inclusive: total = items + shipping (tax shown inside)', q.total === 320 && q.tax === round(90 * 18 / 118), JSON.stringify({ t: q.total, tax: q.tax }));
  ok(admin('settings.save', { values: { PRICES_INCLUDE_GST: 'FALSE' } }), 'excl');
  q = ok(gas.call('checkout.quote', { items }), 'quote3');
  check('GST exclusive: tax added on top', q.tax === 16.2 && q.total === round(180 + 90 + 16.2 + 50), JSON.stringify({ t: q.total, tax: q.tax }));
  ok(admin('settings.save', { values: { PRICES_INCLUDE_GST: 'TRUE' } }), 'incl');
  q = ok(gas.call('checkout.quote', { items: [{ productId: jas.Product_ID, quantity: 6 }] }), 'free');
  check('free shipping above threshold', q.shipping.charge === 0 && q.total === 540);

  ok(admin('coupons.save', { code: 'SAVE10', type: 'Percent', value: 10, maxDiscount: 20, minOrder: 200 }), 'coupon');
  ok(admin('coupons.save', { code: 'OLD', type: 'Flat', value: 30, end: '2020-01-01' }), 'coupon2');
  ok(admin('coupons.save', { code: 'ONCE', type: 'Flat', value: 30, usageLimit: 1 }), 'coupon3');
  q = ok(gas.call('checkout.quote', { items, couponCode: 'save10' }), 'c1');
  check('percent coupon with max cap', q.discount === 20 && q.coupon.applied, JSON.stringify(q.coupon));
  check('coupon discount spread across lines exactly', round(q.lines.reduce((a, l) => a + l.discount, 0)) === 20);
  q = ok(gas.call('checkout.quote', { items: [{ productId: jas.Product_ID, quantity: 1 }], couponCode: 'SAVE10' }), 'c2');
  check('coupon minimum order enforced', !q.coupon.applied && /more/.test(q.coupon.message));
  q = ok(gas.call('checkout.quote', { items, couponCode: 'OLD' }), 'c3');
  check('expired coupon refused', !q.coupon.applied && /expired/.test(q.coupon.message));
  q = ok(gas.call('checkout.quote', { items, couponCode: 'NOPE' }), 'c4');
  check('unknown coupon refused', !q.coupon.applied && q.ok === false);

  check('invalid PIN refused', code(gas.call('checkout.quote', { items, pin: '04100' })) === 'VALIDATION');
  ok(admin('settings.save', { values: { PIN_DENY_LIST: '641002', PIN_ALLOW_PREFIXES: '641,600' } }), 'pins');
  check('PIN deny list', ok(gas.call('pin.check', { pin: '641002' }), 'p').serviceable === false);
  check('PIN outside allowed prefixes', ok(gas.call('pin.check', { pin: '110001' }), 'p').serviceable === false);
  check('PIN inside allowed prefixes', ok(gas.call('pin.check', { pin: '641001' }), 'p').serviceable === true);
  check('local-only product blocked outside local PINs', ok(gas.call('pin.check', { pin: '600001', items: [{ productId: oil.Product_ID, quantity: 1 }] }), 'p').serviceable === false);
  ok(admin('settings.save', { values: { LOCAL_PIN_PREFIXES: '641' } }), 'local');
  check('local-only product allowed in local PINs', ok(gas.call('pin.check', { pin: '641001', items: [{ productId: oil.Product_ID, quantity: 1 }] }), 'p').serviceable === true);
  q = ok(gas.call('checkout.quote', { items: [{ productId: rose.Product_ID, quantity: 6 }] }), 'oos');
  check('quantity above stock flagged', q.ok === false && /Only 5 left/.test(q.lines[0].issue));
  check('inactive product cannot be bought', (() => {
    ok(admin('products.setStatus', { id: rose.Product_ID, status: 'Inactive' }), 'inact');
    const r = ok(gas.call('checkout.quote', { items: [{ productId: rose.Product_ID, quantity: 1 }] }), 'q');
    return r.ok === false && /no longer available/.test(r.lines[0].issue);
  })());
  check('empty cart refused', code(gas.call('checkout.quote', { items: [] })) === 'EMPTY_CART');
  check('cart validate reports lines', ok(gas.call('cart.validate', { items: [{ productId: jas.Product_ID, quantity: 1 }] }), 'cv').lines[0].unitPrice === 90);
}

// ---------- Orders & Razorpay ----------
{
  const { gas, admin } = fresh();
  const jas = productBySlug(gas, 'jasmine'), rose = productBySlug(gas, 'rose');
  completeProduct(admin, jas.Product_ID, { price: 90, mrp: 100, stock: 10, lowStock: 8 });
  completeProduct(admin, rose.Product_ID, { price: 45, mrp: 50, stock: 1 });
  configureShop(admin);
  const items = [{ productId: jas.Product_ID, quantity: 2 }];
  check('online checkout off until Razorpay is enabled', code(placeOrder(gas, items)) === 'ONLINE_DISABLED');
  check('cannot enable online payments without keys', code(admin('settings.save', { values: { ONLINE_PAYMENTS_ENABLED: 'TRUE' } })) === 'VALIDATION');
  const rzp = enableOnline(gas, admin);

  check('invalid mobile number refused', code(gas.call('order.create', { items, customer: { ...CUSTOMER, mobile: '12345' }, address: ADDRESS }, { requestId: rid() })) === 'VALIDATION');
  check('invalid PIN refused at order', code(gas.call('order.create', { items, customer: CUSTOMER, address: { ...ADDRESS, pin: '999' } }, { requestId: rid() })) === 'VALIDATION');
  check('price changed between cart and checkout', (() => {
    const r = placeOrder(gas, items, { expectedTotal: 150 });
    return code(r) === 'PRICE_CHANGED' && r.error.quote.total === 230;
  })());

  const reqId = rid();
  const o1 = ok(gas.call('order.create', { items, customer: CUSTOMER, address: ADDRESS, expectedTotal: 230 }, { requestId: reqId }), 'order');
  const again = gas.call('order.create', { items, customer: CUSTOMER, address: ADDRESS, expectedTotal: 230 }, { requestId: reqId });
  check('same requestId never creates a second order', again.ok && again.duplicate && again.data.orderId === o1.orderId && gas.sheetRows('Orders').length === 1);
  check('pending order created with Razorpay order (amount in paise)', o1.razorpay.amount === 23000 && gas.sheetRows('Orders')[0].Payment_Status === 'Pending');
  check('stock not deducted before payment', productBySlug(gas, 'jasmine').Stock_Quantity === 10);
  check('stock reserved while paying', ok(gas.call('product.live', { ids: [jas.Product_ID] }), 'live')[jas.Product_ID].available === 8);
  check('mobile normalised to 10 digits', gas.sheetRows('Orders')[0].Customer_Mobile === '9876543210');

  const forged = rzp.pay(o1.razorpay.orderId);
  check('invalid signature refused, order stays unpaid', code(gas.call('payment.verify', { orderId: o1.orderId, accessKey: o1.accessKey, ...forged, razorpay_signature: 'f'.repeat(64) }, { requestId: rid() })) === 'INVALID_SIGNATURE' && gas.sheetRows('Orders')[0].Payment_Status === 'Pending');
  check('wrong access key refused', code(gas.call('payment.verify', { orderId: o1.orderId, accessKey: 'nope', ...forged }, { requestId: rid() })) === 'NOT_FOUND');

  const v = ok(gas.call('payment.verify', { orderId: o1.orderId, accessKey: o1.accessKey, ...forged }, { requestId: rid() }), 'verify');
  check('verified payment confirms order', v.state === 'paid' && v.order.paymentStatus === 'Paid' && v.order.status === 'Payment Confirmed');
  check('stock deducted once on payment', productBySlug(gas, 'jasmine').Stock_Quantity === 8 && gas.sheetRows('Inventory_Log').filter((l) => l.Order_ID === o1.orderId).length === 1);
  const pay = gas.sheetRows('Payments').find((p) => p.Order_ID === o1.orderId);
  check('payment record has gateway IDs and verified signature', pay.Gateway_Payment_ID === forged.razorpay_payment_id && pay.Signature_Verified === true && pay.Amount === 230);
  ok(gas.call('payment.verify', { orderId: o1.orderId, accessKey: o1.accessKey, ...forged }, { requestId: rid() }), 'verify again');
  const hook = (body) => gas.g.razorpayWebhook_(gas.props.RAZORPAY_WEBHOOK_TOKEN, JSON.stringify(body));
  const evt = { event: 'payment.captured', payload: { payment: { entity: { id: forged.razorpay_payment_id, order_id: o1.razorpay.orderId } } } };
  hook(evt); hook(evt);
  check('duplicate verify + duplicate webhooks never deduct twice', productBySlug(gas, 'jasmine').Stock_Quantity === 8 && gas.sheetRows('Inventory_Log').filter((l) => l.Order_ID === o1.orderId).length === 1);
  check('webhook with wrong token ignored', gas.g.razorpayWebhook_('bad', JSON.stringify(evt)).ok === false);
  const second = rzp.pay(o1.razorpay.orderId);
  ok(gas.call('payment.verify', { orderId: o1.orderId, accessKey: o1.accessKey, ...second }, { requestId: rid() }), 'second pay');
  check('a second payment for a paid order is flagged for refund, no stock change', productBySlug(gas, 'jasmine').Stock_Quantity === 8 && gas.sheetRows('Payments').some((p) => /DUPLICATE/.test(p.Notes)));
  check('low-stock alert email sent once when crossing threshold', gas.mail.filter((m) => /Stock alert/.test(m.subject)).length === 1);
  check('customer confirmation email sent', gas.mail.some((m) => m.to === 'buyer@test.local' && /confirmed/.test(m.subject)));

  // order access isolation
  check('order view needs the access key', code(gas.call('order.get', { orderId: o1.orderId, accessKey: 'x'.repeat(24) })) === 'NOT_FOUND');
  check('tracking with wrong mobile refused', code(gas.call('order.track', { orderId: o1.orderId, mobile: '9123456789' })) === 'NOT_FOUND');
  const tr = ok(gas.call('order.track', { orderId: o1.orderId, mobile: '9876543210' }), 'track');
  check('tracking masks the mobile and hides the street address', tr.customer.mobile === '******3210' && !tr.address.line1 && tr.status === 'Payment Confirmed');

  // concurrency: last unit of rose
  const a = ok(placeOrder(gas, [{ productId: rose.Product_ID, quantity: 1 }]), 'A');
  const b = placeOrder(gas, [{ productId: rose.Product_ID, quantity: 1 }]);
  check('two buyers for the last unit: only one gets it', a.orderId && code(b) === 'CART_CHANGED');
  gas.lockState.forceBusy = true;
  check('busy lock returns BUSY, never a partial write', code(placeOrder(gas, items)) === 'BUSY');
  gas.lockState.forceBusy = false;

  // delayed payment: gateway still processing
  const o2 = ok(placeOrder(gas, [{ productId: jas.Product_ID, quantity: 1 }]), 'o2');
  const pending = rzp.pay(o2.razorpay.orderId, { status: 'created' });
  const v2 = ok(gas.call('payment.verify', { orderId: o2.orderId, accessKey: o2.accessKey, ...pending }, { requestId: rid() }), 'v2');
  check('delayed payment stays pending', v2.state === 'pending' && v2.order.paymentStatus === 'Pending');
  rzp.payments[pending.razorpay_payment_id].status = 'captured';
  hook({ event: 'payment.captured', payload: { payment: { entity: { id: pending.razorpay_payment_id, order_id: o2.razorpay.orderId } } } });
  check('webhook later confirms the delayed payment', gas.sheetRows('Orders').find((o) => o.Order_ID === o2.orderId).Payment_Status === 'Paid');

  // failed payment then expiry
  const o3 = ok(placeOrder(gas, [{ productId: jas.Product_ID, quantity: 2 }]), 'o3');
  const failedPay = rzp.pay(o3.razorpay.orderId, { status: 'failed' });
  const v3 = ok(gas.call('payment.verify', { orderId: o3.orderId, accessKey: o3.accessKey, ...failedPay }, { requestId: rid() }), 'v3');
  check('failed payment does not confirm or deduct', v3.state === 'failed' && productBySlug(gas, 'jasmine').Stock_Quantity === 7);
  ok(gas.call('payment.failed', { orderId: o3.orderId, accessKey: o3.accessKey, reason: 'closed' }), 'pf');
  gas.advance(25 * 60000);
  gas.g.clearMemo_();
  const rec = gas.g.reconcilePendingPayments_();
  const o3row = gas.sheetRows('Orders').find((o) => o.Order_ID === o3.orderId);
  check('unpaid order auto-cancelled after the hold expires', rec.expired >= 1 && o3row.Order_Status === 'Cancelled' && o3row.Payment_Status === 'Expired');
  check('expired hold releases stock', ok(gas.call('product.live', { ids: [jas.Product_ID] }), 'l')[jas.Product_ID].available === 7);
  // late payment after expiry, stock still there -> revived
  const late = rzp.pay(o3.razorpay.orderId);
  hook({ event: 'payment.captured', payload: { payment: { entity: { id: late.razorpay_payment_id, order_id: o3.razorpay.orderId } } } });
  const o3b = gas.sheetRows('Orders').find((o) => o.Order_ID === o3.orderId);
  check('late payment with stock available confirms the order', o3b.Payment_Status === 'Paid' && o3b.Order_Status === 'Payment Confirmed' && productBySlug(gas, 'jasmine').Stock_Quantity === 5);
  // amount mismatch
  const o4 = ok(placeOrder(gas, [{ productId: jas.Product_ID, quantity: 1 }]), 'o4');
  const cheap = rzp.pay(o4.razorpay.orderId, { amount: 100 });
  ok(gas.call('payment.verify', { orderId: o4.orderId, accessKey: o4.accessKey, ...cheap }, { requestId: rid() }), 'v4');
  check('amount mismatch puts order on hold, no stock deducted', gas.sheetRows('Orders').find((o) => o.Order_ID === o4.orderId).Order_Status === 'On Hold' && productBySlug(gas, 'jasmine').Stock_Quantity === 5);

  // cancel + refund
  check('cannot ship an unpaid order', code(admin('orders.updateStatus', { orderId: o4.orderId, status: 'Shipped' })) === 'VALIDATION');
  ok(admin('orders.updateStatus', { orderId: o1.orderId, status: 'Cancelled', note: 'customer asked' }), 'cancel');
  check('cancelling a paid order restores stock', productBySlug(gas, 'jasmine').Stock_Quantity === 7);
  check('cancelled order cannot be cancelled twice', code(admin('orders.updateStatus', { orderId: o1.orderId, status: 'Cancelled' })) === 'VALIDATION');
  check('Refunded status needs a recorded refund', code(admin('orders.updateStatus', { orderId: o1.orderId, status: 'Refunded' })) === 'VALIDATION');
  check('refund cannot exceed amount paid', code(admin('payments.refund', { orderId: o1.orderId, amount: 1000, reason: 'x', viaGateway: true })) === 'VALIDATION');
  ok(admin('payments.refund', { orderId: o1.orderId, amount: 230, reason: 'cancelled', viaGateway: true }), 'refund');
  const o1row = gas.sheetRows('Orders').find((o) => o.Order_ID === o1.orderId);
  check('full refund through Razorpay marks order Refunded', o1row.Payment_Status === 'Refunded' && o1row.Order_Status === 'Refunded' && gas.fetchLog.some((f) => /\/refund$/.test(f.url)));
  check('refund does not restore stock twice', productBySlug(gas, 'jasmine').Stock_Quantity === 7);

  // shipping workflow
  ok(admin('shipping.save', { orderId: o2.orderId, courier: 'DTDC', trackingNumber: 'D123456', trackingUrl: 'https://www.dtdc.in/track', status: 'Shipped' }), 'ship');
  const o2v = ok(gas.call('order.track', { orderId: o2.orderId, mobile: '9876543210' }), 't2');
  check('courier + tracking shown to customer, order moves to Shipped', o2v.status === 'Shipped' && o2v.shipment.trackingNumber === 'D123456');
  check('shipped order cannot be cancelled', code(admin('orders.updateStatus', { orderId: o2.orderId, status: 'Cancelled' })) === 'VALIDATION');
  ok(admin('shipping.save', { orderId: o2.orderId, courier: 'DTDC', trackingNumber: 'D123456', status: 'Delivered' }), 'deliv');
  check('delivery updates order status', gas.sheetRows('Orders').find((o) => o.Order_ID === o2.orderId).Order_Status === 'Delivered');

  // reports
  const daily = ok(admin('reports.run', { type: 'daily' }), 'daily');
  const prodRep = ok(admin('reports.run', { type: 'product' }), 'prod');
  const counted = gas.sheetRows('Orders').filter((o) => o.Stock_Deducted === true && !['Cancelled', 'Refunded'].includes(o.Order_Status));
  check('daily report total equals confirmed orders', round(daily.rows.reduce((a, r) => a + r[2], 0)) === round(counted.reduce((a, o) => a + o.Total_Amount, 0)));
  check('product report has units sold', prodRep.rows.length >= 1 && prodRep.rows[0][3] > 0);
  for (const t of ['weekly', 'monthly', 'category', 'status', 'payment_method', 'inventory', 'low_stock', 'stock_movement']) check('report ' + t + ' runs', code(admin('reports.run', { type: t })) === 'OK');
  check('orders CSV export', /Order ID/.test(ok(admin('orders.csv', {}), 'csv').csv));
  const dash = ok(admin('dashboard.get'), 'dash');
  check('dashboard metrics', dash.totalOrders === gas.sheetRows('Orders').length && dash.series.length === 30 && Array.isArray(dash.setup));
  const cat = ok(gas.call('catalog.get', {}), 'cat');
  check('best sellers come from real confirmed sales', cat.bestSellers[0] === jas.Product_ID || cat.bestSellers.length >= 1);
}

// ---------- WhatsApp ----------
{
  const { gas, admin } = fresh();
  const jas = productBySlug(gas, 'jasmine'), dc = productBySlug(gas, 'dheep-cone-saambarani');
  completeProduct(admin, jas.Product_ID, { price: 90, mrp: 100, stock: 10 });
  completeProduct(admin, dc.Product_ID, { price: 60, mrp: 60, stock: 4, size: '12 cones' });
  ok(admin('products.save', { ...ok(admin('products.get', { id: jas.Product_ID }), 'g'), sku: 'AG-JAS' }), 'sku');
  check('WhatsApp disabled until the official number is set', code(gas.call('enquiry.create', { items: [{ productId: jas.Product_ID, quantity: 1 }] }, { requestId: rid() })) === 'WHATSAPP_DISABLED');
  check('catalogue hides WhatsApp until configured', ok(gas.call('catalog.get', {}), 'c').features.whatsapp === false);
  configureShop(admin, { WHATSAPP_NUMBER: '98765 00001' });
  check('10-digit WhatsApp number stored with 91 prefix', gas.sheetRows('Settings').find((s) => s.Setting_Key === 'WHATSAPP_NUMBER').Setting_Value === '919876500001');
  const e = ok(gas.call('enquiry.create', { items: [{ productId: jas.Product_ID, quantity: 2 }, { productId: dc.Product_ID, quantity: 3 }], name: 'Priya', request: 'Deliver on Sunday' }, { requestId: rid() }), 'enq');
  const msg = decodeURIComponent(e.url.split('?text=')[1]);
  check('WhatsApp link uses the configured number', e.url.startsWith('https://wa.me/919876500001?text='));
  check('message has business name, items, SKU, size, qty, prices, reference', /Om Senthuraa Homecare Products/.test(msg) && /Jasmine - 100 g \(SKU: AG-JAS\)/.test(msg) &&
    /Qty: 2 x ₹90\.00 = ₹180\.00/.test(msg) && /Dheep Cone \(Saambarani\) - 12 cones/.test(msg) && /Qty: 3 x ₹60\.00 = ₹180\.00/.test(msg) && msg.includes('Enquiry ref: ' + e.enquiryId) && /Deliver on Sunday/.test(msg), msg);
  check('enquiry does not move stock', productBySlug(gas, 'jasmine').Stock_Quantity === 10 && !gas.sheetRows('Orders').length);
  const conf = ok(admin('enquiries.confirm', { enquiryId: e.enquiryId, items: [{ productId: jas.Product_ID, quantity: 2 }, { productId: dc.Product_ID, quantity: 3 }], customer: { name: 'Priya', mobile: '9123456780' }, address: ADDRESS, paymentMethod: 'UPI', paid: true, paymentReference: 'UPI123' }), 'confirm');
  const ord = gas.sheetRows('Orders').find((o) => o.Order_ID === conf.orderId);
  check('admin confirmation creates a WhatsApp order and deducts stock', ord.Order_Source === 'WhatsApp' && ord.Stock_Deducted === true && productBySlug(gas, 'jasmine').Stock_Quantity === 8 && productBySlug(gas, 'dheep-cone-saambarani').Stock_Quantity === 1);
  check('WhatsApp order totals computed on server', ord.Total_Amount === 410 && ord.Shipping_Charge === 50);
  check('enquiry cannot be confirmed twice', code(admin('enquiries.confirm', { enquiryId: e.enquiryId, items: [{ productId: jas.Product_ID, quantity: 1 }], customer: { name: 'Priya', mobile: '9123456780' }, address: ADDRESS, paymentMethod: 'UPI', paid: false })) === 'VALIDATION');
  check('order items keep snapshots after product edits', (() => {
    ok(admin('products.save', { ...ok(admin('products.get', { id: jas.Product_ID }), 'g'), name: 'Jasmine Renamed', price: 95 }), 'edit');
    const it = gas.sheetRows('Order_Items').find((i) => i.Order_ID === conf.orderId && i.Product_ID === jas.Product_ID);
    return it.Product_Name === 'Jasmine' && it.Unit_Price === 90;
  })());
  check('confirming more than stock is refused', code(admin('enquiries.confirm', { items: [{ productId: dc.Product_ID, quantity: 5 }], customer: { name: 'A', mobile: '9123456780' }, address: ADDRESS, paymentMethod: 'Cash on Delivery', paid: false })) === 'CART_CHANGED');
}

// ---------- Robustness ----------
{
  const { gas, admin } = fresh();
  const jas = productBySlug(gas, 'jasmine');
  completeProduct(admin, jas.Product_ID, { price: 90, mrp: 100, stock: 10 });
  configureShop(admin);
  const rzp = enableOnline(gas, admin);
  gas.mailState.fail = true;
  const o = ok(placeOrder(gas, [{ productId: jas.Product_ID, quantity: 1 }]), 'o');
  const p = rzp.pay(o.razorpay.orderId);
  const v = gas.call('payment.verify', { orderId: o.orderId, accessKey: o.accessKey, ...p }, { requestId: rid() });
  check('email failure does not break or undo a paid order', v.ok && gas.sheetRows('Orders')[0].Payment_Status === 'Paid' && productBySlug(gas, 'jasmine').Stock_Quantity === 9);
  gas.mailState.fail = false;
  check('contact form honeypot silently drops bots', ok(gas.call('contact.submit', { name: 'Bot', mobile: '9876543210', message: 'spam', website: 'x', startedAt: Date.now() - 10000 }, { requestId: rid() }), 'h').ok && !gas.sheetRows('Contact_Messages').length);
  check('contact form too-fast submission refused', code(gas.call('contact.submit', { name: 'A', mobile: '9876543210', message: 'hi', startedAt: Date.now() }, { requestId: rid() })) === 'SPAM');
  check('contact form saves a genuine message', ok(gas.call('contact.submit', { name: 'Anu', mobile: '9876543210', message: 'Do you deliver to Salem?', startedAt: Date.now() - 10000 }, { requestId: rid() }), 'c').ok && gas.sheetRows('Contact_Messages').length === 1);
  let limited = false;
  for (let i = 0; i < 70 && !limited; i++) limited = code(gas.call('order.track', { orderId: 'OS2600001', mobile: '9876543210' })) === 'RATE_LIMIT';
  check('order tracking is rate-limited', limited);
  check('CSV export guards against formula injection', gas.g.csvCell_('=HYPERLINK("x")').includes("'=") && gas.g.csvCell_('+1').startsWith("'"));
  check('build endpoints need the build token', code(gas.call('build.images', {})) === 'FORBIDDEN' && code(gas.call('build.images', {}, { token: gas.props.BUILD_TOKEN })) === 'OK');
  check('image export refuses files the store does not use', code(gas.call('build.imageExport', { fileId: 'someone-elses-file-id' }, { token: gas.props.BUILD_TOKEN })) === 'FORBIDDEN');
  check('policies are not published as approved until reviewed', (() => {
    ok(admin('content.save', { key: 'policy_shipping', body: 'Draft shipping policy text', approved: false }), 'c');
    const c = ok(gas.call('catalog.get', {}), 'cat').content.policy_shipping;
    return c && c.approved === false;
  })());
  check('unapproved homepage text is hidden', (() => {
    ok(admin('content.save', { key: 'home_testimonials', body: 'Someone | great', approved: false }), 'c');
    return !ok(gas.call('catalog.get', {}), 'cat').content.home_testimonials;
  })());
  check('server errors return a reference, not a stack trace', (() => { const r = gas.call('orders.get', { orderId: 'OS2600001' }, { token: 'z' }); return r.ok === false && !/at /.test(r.error.message); })());
}

function round(n) { return Math.round(n * 100) / 100; }

/* ======================================================================= */
for (const [s, n] of results) console.log((s === 'PASS' ? '  ok   ' : '  FAIL ') + n);
console.log(`\n${failed ? 'FAILED' : 'ALL PASSED'}: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
