// Local development API: serves the REAL backend (.gs) through the in-memory Apps Script shim.
//   npm run dev                -> http://localhost:8787  (state kept in test/.devdb.json)
//   npm run dev -- --reset     -> start from a fresh database
// The 16 products are seeded from the real Drive layout as DRAFTS (like production).
// With --demo, products get clearly-labelled LOCAL TEST prices/stock so checkout can be exercised.
// Razorpay is replaced by a local mock (key rzp_test_LOCALDEV...), never the real gateway.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createGas, installRazorpayMock, realDriveLayout } from './gas-shim.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DB = path.join(HERE, '.devdb.json');
const PORT = Number(process.env.PORT || 8787);
const args = process.argv.slice(2);
if (args.includes('--reset') && fs.existsSync(DB)) fs.unlinkSync(DB);

const saved = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB, 'utf8')) : null;
const gas = createGas({ db: saved?.db, props: saved?.props, drive: saved?.drive || realDriveLayout(), quiet: false, ownerEmail: 'owner@local.dev' });
const rzp = installRazorpayMock(gas);
if (saved?.rzp) { Object.assign(rzp.orders, saved.rzp.orders); Object.assign(rzp.payments, saved.rzp.payments); }
const persist = () => fs.writeFileSync(DB, JSON.stringify({ db: gas.spreadsheets, props: gas.props, drive: gas.drive, rzp: { orders: rzp.orders, payments: rzp.payments } }));

const DEV_PASSWORD = 'LocalDevOwner2026';
if (!saved) {
  gas.g.setup();
  gas.g.seedFromDrive();
  const temp = gas.logs.find((l) => l.includes('temporary password')).match(/temporary password: (\S+)/)[1];
  const t = gas.call('auth.login', { email: 'owner@local.dev', password: temp }).data.token;
  gas.call('auth.changePassword', { currentPassword: temp, newPassword: DEV_PASSWORD }, { token: t, requestId: crypto.randomUUID() });
  if (args.includes('--demo')) {
    const admin = (a, p) => { const r = gas.call(a, p, { token: t, requestId: crypto.randomUUID() }); if (!r.ok) console.warn(a, r.error); return r.data; };
    admin('settings.save', { values: { SHIPPING_FLAT_RATE: '60', FREE_SHIPPING_ABOVE: '599', WHATSAPP_NUMBER: '910000000000', ONLINE_PAYMENTS_ENABLED: 'TRUE', ANNOUNCEMENT_ACTIVE: 'TRUE', ANNOUNCEMENT_TEXT: 'LOCAL TEST BUILD – prices and stock are placeholders' } });
    const list = admin('products.list', { pageSize: 100 }).rows;
    list.forEach((p, i) => {
      const mrp = 100 + (i % 5) * 40, price = i % 3 === 0 ? mrp - 20 : mrp;
      admin('products.save', { ...admin('products.get', { id: p.id }), mrp, price, packageSize: 'TEST SIZE', shortDescription: 'Local test data – not real pricing or product details.', lowStock: 3, featured: i % 4 === 0, newArrival: i % 5 === 1 });
      admin('products.setStatus', { id: p.id, status: 'Active' });
      admin('inventory.adjust', { productId: p.id, type: 'ADJUST_IN', quantity: i === 2 ? 2 : 25, reason: 'local test stock' });
    });
  }
  persist();
}

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const parameter = Object.fromEntries(url.searchParams);
  if (req.method === 'OPTIONS') return send(res, 204, '');
  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 12e6) req.destroy(); });
  req.on('end', () => {
    try {
      gas.g.clearMemo_();
      if (url.pathname === '/__dev/pay' && req.method === 'POST') {
        // Simulates the customer finishing the Razorpay window (local only).
        const { rzpOrderId, status } = JSON.parse(body || '{}');
        if (!rzp.orders[rzpOrderId]) return send(res, 404, { error: 'unknown order' });
        const out = rzp.pay(rzpOrderId, { status: status || 'captured' });
        persist();
        return send(res, 200, out);
      }
      if (url.pathname === '/__dev/reconcile') { const r = gas.g.reconcilePendingPayments_(); persist(); return send(res, 200, r); }
      const out = req.method === 'GET' ? gas.g.doGet({ parameter }) : gas.g.doPost({ parameter, postData: { contents: body } });
      persist();
      send(res, 200, out.getContent());
    } catch (e) {
      console.error(e);
      send(res, 500, { ok: false, error: { code: 'SERVER', message: String(e) } });
    }
  });
}).listen(PORT, () => {
  console.log(`Local API on http://localhost:${PORT}  (admin: owner@local.dev / ${DEV_PASSWORD})`);
  console.log('Build token (for image sync tests): ' + gas.props.BUILD_TOKEN.slice(0, 6) + '…');
});
