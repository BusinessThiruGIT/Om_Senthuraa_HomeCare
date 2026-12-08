import { artFor } from '@/lib/images';

/**
 * Decorative background art (scripts/build-art.mjs) filling its positioned parent.
 * Renders nothing until the art exists, so callers keep their current look as the fallback.
 * `mobile` is an optional different crop used below the lg breakpoint.
 */
export default function ArtBg({ name, mobile, priority = false, sizes = '100vw', className = '' }:
  { name: string; mobile?: string; priority?: boolean; sizes?: string; className?: string }) {
  const desk = artFor(name);
  const mob = mobile ? artFor(mobile) : null;
  const base = mob || desk;
  if (!base) return null;
  const split = !!(desk && mob);
  return (
    <picture aria-hidden="true" className="pointer-events-none absolute inset-0">
      {split && <source media="(min-width:1024px)" type="image/webp" srcSet={desk!.srcSet} sizes={sizes} />}
      {split && <source media="(min-width:1024px)" type="image/jpeg" srcSet={desk!.jpgSrcSet} sizes={sizes} />}
      <source type="image/webp" srcSet={base.srcSet} sizes={sizes} />
      <source type="image/jpeg" srcSet={base.jpgSrcSet} sizes={sizes} />
      <img src={base.src} alt="" width={base.width} height={base.height} loading={priority ? 'eager' : 'lazy'} decoding="async"
        fetchPriority={priority ? 'high' : 'auto'} className={`h-full w-full object-cover ${className}`} />
    </picture>
  );
}
