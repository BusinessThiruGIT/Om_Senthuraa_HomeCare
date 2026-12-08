// Build step 1: downloads the public catalogue from the Apps Script API into src/data/catalog.json.
// The static pages (one per product/category) and the sitemap are generated from it.
// If the API is unreachable the build continues with an EMPTY catalogue (never invented products).
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from './env.mjs';

loadEnv();
const OUT = path.resolve('src/data/catalog.json');
const IMAGES = path.resolve('src/data/images.json');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
if (!fs.existsSync(IMAGES)) fs.writeFileSync(IMAGES, '{}');

const api = process.env.NEXT_PUBLIC_API_URL;
const empty = {
  generatedAt: '', settings: { BUSINESS_NAME: 'Om Senthuraa Homecare Products' }, categories: [], products: [], bestSellers: [], content: {}, states: [],
  features: { onlineCheckout: false, whatsapp: false, newsletter: false, razorpayKeyId: '' }
};

async function main() {
  if (!api) { console.warn('[catalog] NEXT_PUBLIC_API_URL not set: building with an empty catalogue.'); fs.writeFileSync(OUT, JSON.stringify(empty)); return; }
  try {
    const res = await fetch(api.replace(/\/$/, '') + (api.includes('/exec') ? '' : '/') + '?action=catalog', { redirect: 'follow' });
    const json = await res.json();
    if (!json.ok) throw new Error(JSON.stringify(json.error));
    fs.writeFileSync(OUT, JSON.stringify(json.data));
    console.log(`[catalog] ${json.data.products.length} active products, ${json.data.categories.length} categories.`);
  } catch (e) {
    if (fs.existsSync(OUT)) { console.warn('[catalog] API unreachable, keeping the previous catalog.json: ' + e.message); return; }
    console.warn('[catalog] API unreachable, building with an empty catalogue: ' + e.message);
    fs.writeFileSync(OUT, JSON.stringify(empty));
  }
}
main();
