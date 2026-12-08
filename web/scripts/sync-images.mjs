// Build step 2: exports the product/category photos from Google Drive and makes web sizes.
//   Drive original (never modified) -> Apps Script returns a <=1600px copy -> sharp -> WebP + JPEG at 400/800/1600px
// Output: public/img/d/<fileId>-<w>.webp|jpg  and  src/data/images.json  { "drive:<id>": { w, h, sizes:[...] } }
// Needs BUILD_TOKEN (Script Property) in the build environment. Already-exported images are skipped.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { loadEnv } from './env.mjs';

loadEnv();
const API = process.env.NEXT_PUBLIC_API_URL;
const TOKEN = process.env.BUILD_TOKEN;
const OUT_DIR = path.resolve('public/img/d');
const MANIFEST = path.resolve('src/data/images.json');
const WIDTHS = [400, 800, 1600];

async function call(action, payload) {
  const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, payload, token: TOKEN }), redirect: 'follow' });
  const json = await res.json();
  if (!json.ok) throw new Error(action + ': ' + json.error.message);
  return json.data;
}

async function main() {
  const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
  if (!API || !TOKEN) { console.warn('[images] NEXT_PUBLIC_API_URL or BUILD_TOKEN missing: skipping photo export (placeholders will show).'); fs.writeFileSync(MANIFEST, JSON.stringify(manifest)); return; }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let list;
  try { list = await call('build.images', {}); } catch (e) { console.warn('[images] ' + e.message); fs.writeFileSync(MANIFEST, JSON.stringify(manifest)); return; }
  let done = 0, skipped = 0, failed = 0;
  for (const { ref, fileId } of list) {
    const last = path.join(OUT_DIR, `${fileId}-${WIDTHS[WIDTHS.length - 1]}.webp`);
    if (manifest[ref] && fs.existsSync(last)) { skipped++; continue; }
    try {
      const img = await call('build.imageExport', { fileId, size: 1600 });
      const buf = Buffer.from(img.base64, 'base64');
      const base = sharp(buf).rotate(); // respect EXIF orientation
      const meta = await base.metadata();
      const sizes = [];
      for (const w of WIDTHS) {
        if (meta.width && w > meta.width && sizes.length) continue;
        const pipe = sharp(buf).rotate().resize({ width: w, withoutEnlargement: true });
        await pipe.clone().webp({ quality: 80 }).toFile(path.join(OUT_DIR, `${fileId}-${w}.webp`));
        await pipe.clone().jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(OUT_DIR, `${fileId}-${w}.jpg`));
        sizes.push(w);
      }
      const h = meta.width && meta.height ? Math.round(meta.height * Math.min(1600, meta.width) / meta.width) : null;
      manifest[ref] = { w: Math.min(1600, meta.width || 1600), h, sizes, name: img.name };
      done++;
      console.log(`[images] ${img.name} -> ${sizes.join('/')}px`);
    } catch (e) { failed++; console.warn(`[images] ${ref} failed: ${e.message}`); }
  }
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1));
  console.log(`[images] exported ${done}, already up to date ${skipped}, failed ${failed}.`);
}
main();
