'use client';
import { imageFor } from '@/lib/images';
import { useCatalog } from './Providers';

/**
 * Uses the company logo once it is set in Settings (LOGO_URL), keeping its proportions.
 * Until then a text wordmark of the business name is shown (no invented logo artwork).
 */
export default function Logo({ light = false }: { light?: boolean }) {
  const { catalog } = useCatalog();
  const name = catalog.settings.BUSINESS_NAME || 'Om Senthuraa Homecare Products';
  const img = imageFor(catalog.settings.LOGO_URL);
  if (img) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={img.src} srcSet={img.srcSet} alt={name} className="h-10 w-auto max-w-[180px] object-contain sm:h-12" />;
  }
  const [first, ...rest] = name.split(' ');
  const main = name.replace(/\s*Homecare Products$/i, '') === name ? first : name.replace(/\s*Homecare Products$/i, '');
  const sub = main === first ? rest.join(' ') : 'Homecare Products';
  return (
    <span className="flex flex-col leading-none">
      <span className={`font-display text-lg font-semibold tracking-tight sm:text-xl ${light ? 'text-white' : 'text-forest-900'}`}>{main}</span>
      <span className={`mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] ${light ? 'text-sage-300' : 'text-sage-600'}`}>{sub}</span>
    </span>
  );
}
