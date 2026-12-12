// Post-deploy smoke test. Read-only: it only loads pages and the public catalogue, never writes.
// Usage:  npm run smoke -- https://omsenthuraa.in
//         (API URL comes from --api=<url>, or NEXT_PUBLIC_API_URL in the environment / .env.local)
// Exit code 0 = all checks passed, 1 = something failed.
import { loadEnv } from './env.mjs';

loadEnv();
const args = process.argv.slice(2);
const site = (args.find((a) => !a.startsWith('--')) || process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '');
const api = (args.find((a) => a.startsWith('--api='))?.slice(6) || process.env.NEXT_PUBLIC_API_URL || '').trim();
if (!/^https?:\/\//.test(site)) { console.error('Usage: npm run smoke -- <site-url> [--api=<apps-script-url>]'); process.exit(2); }

const results = [];
const check = (name, pass, detail = '') => results.push({ name, pass: !!pass, detail });
const get = async (path, init) => {
  const res = await fetch(site + path, { redirect: 'follow', signal: AbortSignal.timeout(20000), ...init });
  return { status: res.status, headers: res.headers, text: await res.text() };
};
const safely = async (name, fn) => { try { await fn(); } catch (e) { check(name, false, e.message); } };

// 1. Catalogue API (public, read-only)
let catalog = null;
if (!api) check('catalogue API reachable', false, 'no API URL: pass --api=<url> or set NEXT_PUBLIC_API_URL');
else await safely('catalogue API reachable', async () => {
  const res = await fetch(api.replace(/\/$/, '') + (api.includes('/exec') ? '' : '/') + '?action=catalog', { redirect: 'follow', signal: AbortSignal.timeout(30000) });
  const json = await res.json();
  check('catalogue API reachable', json.ok, json.ok ? '' : JSON.stringify(json.error));
  if (!json.ok) return;
  catalog = json.data;
  const raw = JSON.stringify(catalog);
  check('catalogue has categories', catalog.categories.length > 0, `${catalog.categories.length} categories`);
  check('catalogue has no secret or admin fields', !/"[^"]*(secret|password|passhash|token|access_key|cost_price)[^"]*"\s*:/i.test(raw));
  const live = catalog.products.filter((p) => !p.comingSoon);
  const bad = live.filter((p) => !(p.price > 0 && p.price <= p.mrp));
  check('every live product has price > 0 and price ≤ MRP', bad.length === 0, bad.map((p) => p.slug).join(', ') || `${live.length} live`);
  const leak = catalog.products.filter((p) => p.comingSoon && (p.price || p.mrp || p.available));
  check('coming-soon products show no price or stock', leak.length === 0, leak.map((p) => p.slug).join(', '));
});

// 2. Pages
const product = catalog?.products?.[0]?.slug;
const category = catalog?.categories?.[0]?.slug;
const pages = ['/', '/shop/', '/cart/', '/checkout/', '/track/', '/about/', '/contact/', '/faq/'];
if (category) pages.push(`/c/${category}/`);
if (product) pages.push(`/p/${product}/`);
for (const p of pages) await safely(`page ${p} loads`, async () => {
  const r = await get(p);
  check(`page ${p} loads`, r.status === 200 && /<\/html>/i.test(r.text), `HTTP ${r.status}`);
});
await safely('unknown page returns 404', async () => {
  const r = await get('/this-page-does-not-exist-' + Date.now() + '/');
  check('unknown page returns 404', r.status === 404, `HTTP ${r.status}`);
});

// 3. Home page content and the deployed site URL
await safely('home page', async () => {
  const r = await get('/');
  check('home page has the business name', /Om Senthuraa/.test(r.text));
  check('home page is not the local test build', !/LOCAL TEST BUILD/.test(r.text));
  const css = r.text.match(/\/_next\/static\/css\/[^"']+\.css/)?.[0];
  check('stylesheet loads', css && (await get(css)).status === 200, css || 'no stylesheet link');
  const canon = r.text.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/)?.[1];
  check('canonical link present', !!canon, canon || '');
});
await safely('robots.txt', async () => {
  const r = await get('/robots.txt');
  const sm = r.text.match(/Sitemap:\s*(\S+)/i)?.[1] || '';
  check('robots.txt lists the sitemap', r.status === 200 && sm, sm);
  check('robots.txt blocks /admin/', /Disallow:\s*\/admin/i.test(r.text));
});
await safely('sitemap.xml', async () => {
  const r = await get('/sitemap.xml');
  const locs = [...r.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const hosts = [...new Set(locs.map((l) => new URL(l).host))];
  check('sitemap.xml lists pages on one host', r.status === 200 && locs.length > 0 && hosts.length === 1, `${locs.length} URLs on ${hosts.join(', ')}`);
});

// 4. Security headers (from public/_headers)
await safely('security headers', async () => {
  const r = await get('/');
  for (const [h, re] of [['x-content-type-options', /nosniff/i], ['x-frame-options', /sameorigin/i], ['referrer-policy', /strict-origin/i], ['strict-transport-security', /max-age=\d+/]])
    check(`header ${h}`, re.test(r.headers.get(h) || ''), r.headers.get(h) || 'missing');
  const a = await get('/admin/');
  check('admin page is not indexed', /noindex/i.test(a.headers.get('x-robots-tag') || ''), a.headers.get('x-robots-tag') || 'missing');
});

// 5. Admin API stays closed without a sign-in (read-only action, no token)
if (api) await safely('admin API refuses calls without sign-in', async () => {
  const res = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'products.list', payload: {} }), redirect: 'follow', signal: AbortSignal.timeout(30000) });
  const json = await res.json();
  check('admin API refuses calls without sign-in', json.ok === false && json.error?.code === 'AUTH', json.error?.code || 'ok:true');
});

// Report
const failed = results.filter((r) => !r.pass);
for (const r of results) console.log(`${r.pass ? '  ok  ' : '  FAIL'} ${r.name}${r.detail ? '  (' + r.detail + ')' : ''}`);
console.log(`\n${failed.length ? 'FAILED' : 'ALL PASSED'}: ${results.length - failed.length} passed, ${failed.length} failed  [${site}]`);
process.exit(failed.length ? 1 : 0);
