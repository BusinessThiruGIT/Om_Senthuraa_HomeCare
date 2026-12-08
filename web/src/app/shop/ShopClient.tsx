'use client';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useCatalog } from '@/components/Providers';
import ProductCard from '@/components/ProductCard';
import { IconSearch } from '@/components/Icons';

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
  useEffect(() => { setQ(params.get('q') || ''); }, [params]);
  useEffect(() => setShown(PAGE), [q, cat, min, max, inStock, sort]);

  const list = useMemo(() => {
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
  }, [catalog.products, q, cat, min, max, inStock, sort]);

  const activeCat = catalog.categories.find((c) => c.slug === cat);
  return (
    <div className="container-x py-8 sm:py-12">
      <header className="mb-8">
        <p className="eyebrow mb-2">{categorySlug ? 'Category' : 'Shop'}</p>
        <h1 className="h-display text-3xl sm:text-4xl">{title || activeCat?.name || 'All products'}</h1>
        {(description || activeCat?.description) && <p className="mt-3 max-w-2xl text-charcoal-700">{description || activeCat?.description}</p>}
      </header>

      <div className="card mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_auto_1fr] lg:items-end">
        <label className="relative block">
          <span className="label">Search</span>
          <IconSearch className="pointer-events-none absolute bottom-3 left-3.5 h-4 w-4 text-charcoal-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Product name or SKU" className="input pl-10" type="search" />
        </label>
        {!categorySlug && (
          <label><span className="label">Category</span>
            <select value={cat} onChange={(e) => setCat(e.target.value)} className="input">
              <option value="">All categories</option>
              {catalog.categories.map((c) => <option key={c.id} value={c.slug}>{c.name} ({c.count})</option>)}
            </select>
          </label>
        )}
        <div><span className="label">Price (₹)</span>
          <div className="flex items-center gap-2">
            <input value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="Min" className="input" aria-label="Minimum price" />
            <span className="text-charcoal-500">–</span>
            <input value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="Max" className="input" aria-label="Maximum price" />
          </div>
        </div>
        <label className="flex h-[46px] items-center gap-2 text-sm font-medium text-charcoal-700">
          <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} className="h-4 w-4 accent-forest-800" /> In stock only
        </label>
        <label><span className="label">Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="input">
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>

      <p className="mb-4 text-sm text-charcoal-500" aria-live="polite">{list.length} product{list.length === 1 ? '' : 's'}</p>
      {list.length === 0 ? (
        <div className="card px-6 py-16 text-center">
          <h2 className="h-display text-xl">No products found</h2>
          <p className="mt-2 text-charcoal-700">{catalog.products.length ? 'Try a different search or clear the filters.' : 'Our online catalogue is being prepared. Please check back soon.'}</p>
          {catalog.products.length > 0 && <button className="btn-outline mt-5" onClick={() => { setQ(''); setMin(''); setMax(''); setInStock(false); if (!categorySlug) setCat(''); }}>Clear filters</button>}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">{list.slice(0, shown).map((p, i) => <ProductCard key={p.id} p={p} priority={i < 4} />)}</div>
          {shown < list.length && <div className="mt-8 text-center"><button className="btn-outline px-8" onClick={() => setShown((n) => n + PAGE)}>Show more ({list.length - shown} more)</button></div>}
        </>
      )}
    </div>
  );
}
