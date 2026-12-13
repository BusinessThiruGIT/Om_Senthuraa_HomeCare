'use client';
import { imageFor } from '@/lib/images';
import { useCatalog } from './Providers';
import { IconLeaf } from './Icons';

/**
 * Uses the company logo once it is set in Settings (LOGO_URL), keeping its proportions.
 * Until then: a simple leaf mark (decorative, not a brand logo) plus a text wordmark of the business name.
 */
export default function Logo({ light = false, small = false }: { light?: boolean; small?: boolean }) {
  const { catalog } = useCatalog();
  const name = catalog.settings.BUSINESS_NAME || 'Om Senthuraa Homecare Products';
  const img = imageFor(catalog.settings.LOGO_URL);
  if (img) {
    // eslint-disable-next-line @next/next/no-img-element
    const el = <img src={img.src} srcSet={img.srcSet} sizes="160px" alt={name} className={`w-auto object-contain ${small ? 'h-10' : light ? 'h-16' : 'h-12 sm:h-14'}`} />;
    // The logo's purple and green need a light background: on dark areas (footer) show it on a white card.
    return light ? <span className="inline-flex rounded-xl bg-white p-2">{el}</span> : el;
  }
  const [first, ...rest] = name.split(' ');
  const main = name.replace(/\s*Homecare Products$/i, '') === name ? first : name.replace(/\s*Homecare Products$/i, '');
  const sub = main === first ? rest.join(' ') : 'Homecare Products';
  return (
    <span className="flex items-center gap-2.5">
      <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-forest-700 to-forest-950 ring-[1.5px] ring-gold-500 ring-offset-2 ${light ? 'ring-offset-forest-900' : 'ring-offset-beige-50'} ${small ? 'h-8 w-8' : 'h-9 w-9 sm:h-10 sm:w-10'}`}>
        <IconLeaf className={`${small ? 'h-4 w-4' : 'h-5 w-5'} text-gold-100`} />
      </span>
      <span className="flex flex-col leading-none">
        <span className={`font-display font-semibold tracking-tight ${small ? 'text-base' : 'text-lg sm:text-xl'} ${light ? 'text-white' : 'text-forest-900'}`}>{main}</span>
        <span className={`mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] sm:text-[10px] ${light ? 'text-gold-500' : 'text-gold-600'}`}>{sub}</span>
      </span>
    </span>
  );
}
