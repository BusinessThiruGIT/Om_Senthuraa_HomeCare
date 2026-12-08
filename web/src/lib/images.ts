// Turns stored image references into responsive <img> sources.
//   drive:<id>  -> /img/d/<id>-<w>.webp (made at build time by scripts/sync-images.mjs)
//   https://... or /path -> used as is
import manifestRaw from '@/data/images.json';
import artRaw from '@/data/art.json';

type Entry = { w: number; h: number | null; sizes: number[]; name?: string };
const manifest = manifestRaw as Record<string, Entry>;
const art = artRaw as Record<string, Entry>;

export interface ImgSrc { src: string; srcSet?: string; jpgSrcSet?: string; width?: number; height?: number }

export function imageFor(ref: string | undefined): ImgSrc | null {
  if (!ref) return null;
  if (ref.startsWith('drive:')) {
    const e = manifest[ref];
    if (!e || !e.sizes.length) return null;
    const id = ref.slice(6);
    const mid = e.sizes.includes(800) ? 800 : e.sizes[e.sizes.length - 1];
    return {
      src: `/img/d/${id}-${mid}.jpg`,
      srcSet: e.sizes.map((w) => `/img/d/${id}-${w}.webp ${w}w`).join(', '),
      jpgSrcSet: e.sizes.map((w) => `/img/d/${id}-${w}.jpg ${w}w`).join(', '),
      width: e.w, height: e.h || undefined
    };
  }
  if (ref.startsWith('art:')) return artFor(ref.slice(4));
  if (/^https:\/\//.test(ref) || ref.startsWith('/')) return { src: ref };
  return null;
}

export const hasImage = (ref?: string) => !!imageFor(ref);

// Decorative banner/hero art made by scripts/build-art.mjs (public/img/art/<name>-<w>.webp|jpg).
export function artFor(name: string | undefined): ImgSrc | null {
  const e = name ? art[name] : undefined;
  if (!e || !e.sizes.length) return null;
  const mid = e.sizes.includes(1600) ? 1600 : e.sizes[e.sizes.length - 1];
  return {
    src: `/img/art/${name}-${mid}.jpg`,
    srcSet: e.sizes.map((w) => `/img/art/${name}-${w}.webp ${w}w`).join(', '),
    jpgSrcSet: e.sizes.map((w) => `/img/art/${name}-${w}.jpg ${w}w`).join(', '),
    width: e.w, height: e.h || undefined
  };
}

export const hasArt = (name?: string) => !!artFor(name);
