// Makes web sizes of the decorative banner/hero art.
//   ../design/art-src/<name>.png|jpg|jpeg|webp  ->  public/img/art/<name>-<w>.webp|jpg
//   and src/data/art.json  { "<name>": { w, h, sizes:[...] } }
// Run by hand after adding or replacing art: npm run art. Output is committed, so builds don't need it.
// Names in use: hero-desktop, hero-mobile, band-forest, festive, cat-<category slug>.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SRC_DIR = path.resolve('../design/art-src');
const OUT_DIR = path.resolve('public/img/art');
const MANIFEST = path.resolve('src/data/art.json');
const widthsFor = (name) => (name.startsWith('hero-') ? [800, 1600, 2400] : [800, 1600]);

async function main() {
  const manifest = {};
  if (!fs.existsSync(SRC_DIR)) { fs.writeFileSync(MANIFEST, '{}\n'); console.log('[art] no design/art-src folder: nothing to do.'); return; }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const file of fs.readdirSync(SRC_DIR).sort()) {
    const m = /^([a-z0-9-]+)\.(png|jpe?g|webp)$/i.exec(file);
    if (!m) continue;
    const name = m[1].toLowerCase();
    const input = path.join(SRC_DIR, file);
    const meta = await sharp(input).metadata();
    const sizes = [];
    for (const w of widthsFor(name)) {
      if (meta.width && w > meta.width && sizes.length) continue;
      const pipe = sharp(input).rotate().resize({ width: w, withoutEnlargement: true });
      await pipe.clone().webp({ quality: 78 }).toFile(path.join(OUT_DIR, `${name}-${w}.webp`));
      await pipe.clone().jpeg({ quality: 80, mozjpeg: true }).toFile(path.join(OUT_DIR, `${name}-${w}.jpg`));
      sizes.push(w);
    }
    const w = Math.min(sizes[sizes.length - 1], meta.width || sizes[sizes.length - 1]);
    manifest[name] = { w, h: meta.width && meta.height ? Math.round((meta.height * w) / meta.width) : null, sizes };
    console.log(`[art] ${name} -> ${sizes.join('/')}px`);
  }
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n');
  console.log(`[art] ${Object.keys(manifest).length} images.`);
}
main();
