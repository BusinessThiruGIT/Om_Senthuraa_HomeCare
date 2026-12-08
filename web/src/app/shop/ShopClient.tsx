'use client';
import Link from 'next/link';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useCatalog } from '@/components/Providers';
import ProductCard from '@/components/ProductCard';
import ArtBg from '@/components/ArtBg';
import { hasArt } from '@/lib/images';
import { IconClose, IconSearch, IconWhatsApp } from '@/components/Icons';

const SORTS = { popular: 'Popularity', price_asc: 'Price: low to high', price_desc: 'Price: high to low', newest: 'Newest', name: 'Name' } as const;
type SortKey = keyof typeof SORTS;
const PAGE = 12;

export default function ShopClient({ categorySlug, title, description }: { categorySlug?: string; title?: string; description?: string }) {
  const { catalog } = useCatalog();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [cat, setCat] = useState(categorySlug || params.get('c') || '');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [inStock, setInStock] = useState(false);
  const [sort, setSort] = useState<SortKey>((params.get('sort') as SortKey) in SORTS ? (params.get('sort') as SortKey) : 'popular');
  const [shown, setShown] = useState(PAGE);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sheetClosing, setSheetClosing] = useState(false);
  const closeFilters = () => { if (sheetClosing) return; setSheetClosing(true); setTimeout(() => { setFiltersOpen(false); setSheetClosing(false); }, 220); };
  useEffect(() => { setQ(params.get('q') || ''); }, [params]);
  useEffect(() => setShown(PAGE), [q, cat, min, max, inStock, sort]);

  // Filtering uses deferred copies so the inputs stay responsive while the grid catches up.
  const dq = useDeferredValue(q), dMin = useDeferredValue(min), dMax = useDeferredValue(max);
  const list = useMemo(() => {
    const q = dq, min = dMin, max = dMax;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const lo = Number(min) || 0, hi = Number(max) || Infinity;
    const r = catalog.products.filter((p) => {
      if (cat && p.categorySlug !== cat) return false;
      if (inStock && p.stock === 'out') return false;
      if ((min || max) && (p.comingSoon || p.price < lo || p.price > hi)) return false;
      const hay = (p.name + ' ' + p.categoryName + ' ' + p.sku + ' ' + p.shortDescription).toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    const by: Record<SortKey, (a: typeof r[0], b: typeof r[0]) => number> = {
      popular: (a, b) => b.sold - a.sold || a.sortOrder - b.sortOrder,
      price_asc: (a, b) => Number(!!a.comingSoon) - Number(!!b.comingSoon) || a.price - b.price,
      price_desc: (a, b) => Number(!!a.comingSoon) - Number(!!b.comingSoon) || b.price - a.price,
      newest: (a, b) => b.createdAt.localeCompare(a.createdAt), name: (a, b) => a.name.localeCompare(b.name)
    };
    return r.sort(by[sort]);
  }, [catalog.products, dq, cat, dMin, dMax, inStock, sort]);

  const activeCat = catalog.categories.find((c) => c.slug === cat);
  const catArt = categorySlug && hasArt(`cat-${categorySlug}`) ? `cat-${categorySlug}` : '';
  const cats = catalog.categories.filter((c) => c.count > 0);
  const filterCount = (q ? 1 : 0) + (cat && !categorySlug ? 1 : 0) + (min || max ? 1 : 0) + (inStock ? 1 : 0);
  const clearAll = () => { setQ(''); setMin(''); setMax(''); setInStock(false); if (!categorySlug) setCat(''); };
  const wa = catalog.features.whatsapp ? `https://wa.me/${catalog.settings.WHATSAPP_NUMBER}?text=${encodeURIComponent('Hello, I am looking for a product: ')}` : '';

  const chip = (label: string, n: number, on: boolean, onClick?: () => void, href?: string) => {
    const cls = `inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${on ? 'bg-forest-800 text-white' : 'bg-white text-forest-900 ring-1 ring-beige-300 hover:ring-forest-700'}`;
    const inner = <>{label} <span className="font-medium opacity-70">{n}</span></>;
    return href ? <Link key={label} href={href} className={cls} aria-current={on ? 'page' : undefined}>{inner}</Link>
      : <button key={label} type="button" onClick={onClick} className={cls} aria-pressed={on}>{inner}</button>;
  };

  const filters = (
    <div className="space-y-5">
      <label className="relative block">
        <span className="label">Search</span>
        <IconSearch className="pointer-events-none absolute bottom-3 left-3.5 h-4 w-4 text-charcoal-500" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Product name or SKU" className="input pl-10" type="search" />
      </label>
      {!categorySlug && cats.length > 0 && (
        <fieldset className="border-t border-beige-200 pt-5">
          <legend className="label mb-2">Category</legend>
          {cats.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2.5 py-1.5 text-[15px] text-charcoal-900">
              <input type="radio" name="cat" checked={cat === c.slug} onChange={() => setCat(c.slug)} className="h-4 w-4 accent-forest-800" />
              {c.name}<span className="ml-auto text-xs text-charcoal-500">{c.count}</span>
            </label>
          ))}
          <label className="flex cursor-pointer items-center gap-2.5 py-1.5 text-[15px] text-charcoal-900">
            <input type="radio" name="cat" checked={!cat} onChange={() => setCat('')} className="h-4 w-4 accent-forest-800" /> All categories
          </label>
        </fieldset>
      )}
      <div className="border-t border-beige-200 pt-5"><span className="label">Price (₹)</span>
        <div className="flex items-center gap-2">
          <input value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="Min" className="input" aria-label="Minimum price" />
          <span className="text-charcoal-500">–</span>
          <input value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="Max" className="input" aria-label="Maximum price" />
        </div>
      </div>
      <label className="flex cursor-pointer items-center justify-between border-t border-beige-200 pt-5 text-[15px] text-charcoal-900">
        In stock only
        <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} className="h-5 w-5 accent-forest-800" />
      </label>
      {wa && (
        <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-[14px] bg-sage-100 p-3.5 text-[13px] leading-snug text-forest-700 hover:bg-sage-200">
          <IconWhatsApp className="h-7 w-7 shrink-0 text-wa-500" /><span>Can’t find something? <b>Ask us on WhatsApp</b></span>
        </a>
      )}
    </div>
  );

  return (
    <div className="container-x pb-16 pt-6 sm:pb-20 sm:pt-8">
      <div className={catArt ? 'relative overflow-hidden rounded-[22px] px-5 py-6 shadow-soft sm:px-8 sm:py-9' : ''}>
      {catArt && (
        <>
          <ArtBg name={catArt} sizes="(min-width:1280px) 1200px, 100vw" />
          <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(243,237,226,.9),rgba(243,237,226,.8))] lg:bg-[linear-gradient(90deg,rgba(243,237,226,.96),rgba(243,237,226,.85)_45%,rgba(243,237,226,.35))]" />
        </>
      )}
      <nav aria-label="Breadcrumb" className="relative text-sm text-charcoal-500">
        <Link href="/" className="hover:text-forest-800">Home</Link> / {categorySlug ? <><Link href="/shop/" className="hover:text-forest-800">Shop</Link> / <span className="text-charcoal-700">{title || activeCat?.name}</span></> : <span className="text-charcoal-700">Shop</span>}
      </nav>
      <header className="relative mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="h-display text-[32px] sm:text-[44px]">{title || activeCat?.name || 'All products'}</h1>
          {(description || activeCat?.description)
            ? <p className="mt-2 max-w-2xl text-charcoal-700">{description || activeCat?.description}</p>
            : !categorySlug && <p className="mt-1.5 text-charcoal-500">{catalog.products.length} products across {cats.length} categor{cats.length === 1 ? 'y' : 'ies'}</p>}
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button type="button" onClick={() => setFiltersOpen(true)} className="btn-outline flex-1 py-2.5 lg:hidden">Filters{filterCount ? ` (${filterCount})` : ''}</button>
          <label className="flex flex-1 items-center gap-2 sm:flex-none"><span className="hidden text-sm text-charcoal-500 sm:inline">Sort by</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="input h-11 py-2 sm:w-56" aria-label="Sort by">
              {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
      </header>
      </div>

      {cats.length > 1 && (
        <div className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {categorySlug
            ? [chip('All', catalog.products.length, false, undefined, '/shop/'), ...cats.map((c) => chip(c.name, c.count, c.slug === categorySlug, undefined, `/c/${c.slug}/`))]
            : [chip('All', catalog.products.length, !cat, () => setCat('')), ...cats.map((c) => chip(c.name, c.count, c.slug === cat, () => setCat(c.slug)))]}
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:mt-8 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block">
          <div className="card sticky top-28 p-6">
            <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-lg font-semibold text-forest-900">Filters</h2>{filterCount > 0 && <button className="text-sm font-semibold text-forest-800 hover:underline" onClick={clearAll}>Clear all</button>}</div>
            {filters}
          </div>
        </aside>

        {filtersOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
            <div data-closing={sheetClosing || undefined} className="scrim absolute inset-0 bg-forest-950/40" onClick={closeFilters} />
            <div data-closing={sheetClosing || undefined} className="sheet-bottom absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-[22px] bg-white p-5 pb-[max(2rem,env(safe-area-inset-bottom))] shadow-lift">
              <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-xl font-semibold text-forest-900">Filters</h2><button onClick={closeFilters} className="rounded-full p-2 hover:bg-beige-100" aria-label="Close filters"><IconClose className="h-5 w-5" /></button></div>
              {filters}
              <div className="mt-6 flex gap-3"><button className="btn-outline flex-1" onClick={clearAll}>Clear all</button><button className="btn-primary flex-1" onClick={closeFilters}>Show {list.length} product{list.length === 1 ? '' : 's'}</button></div>
            </div>
          </div>
        )}

        <div>
          <p className="mb-4 text-sm text-charcoal-500" aria-live="polite">Showing {Math.min(shown, list.length)} of {list.length}{activeCat && !categorySlug ? ` · ${activeCat.name}` : ''}</p>
          {list.length === 0 ? (
            <div className="card px-6 py-16 text-center">
              <h2 className="h-display text-xl">No products found</h2>
              <p className="mt-2 text-charcoal-700">{catalog.products.length ? 'Try a different search or clear the filters.' : 'Our online catalogue is being prepared. Please check back soon.'}</p>
              {catalog.products.length > 0 && <button className="btn-outline mt-5" onClick={clearAll}>Clear filters</button>}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">{list.slice(0, shown).map((p, i) => <ProductCard key={p.id} p={p} priority={i < 4} />)}</div>
              <div className="mt-9 text-center">
                {shown < list.length
                  ? <button className="btn-outline px-8" onClick={() => setShown((n) => n + PAGE)}>Show more ({list.length - shown} more)</button>
                  : (categorySlug || cat) && cats.length > 1 && <Link href="/categories/" className="btn-outline px-8">You’ve seen all {list.length} · Browse other categories</Link>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
