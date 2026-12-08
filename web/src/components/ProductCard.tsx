'use client';
import Link from 'next/link';
import { memo, useEffect, useRef, useState } from 'react';
import { productPath } from '@/lib/catalog';
import { inr } from '@/lib/format';
import type { Product } from '@/lib/types';
import ProductImage from './ProductImage';
import { useCartActions, useToast } from './Providers';
import WhatsAppOrder from './WhatsAppOrder';
import { IconCart, IconCheck } from './Icons';

export function StockBadge({ p }: { p: Pick<Product, 'stock' | 'available' | 'comingSoon'> }) {
  if (p.comingSoon) return <span className="chip chip-soon">Coming soon</span>;
  if (p.stock === 'out') return <span className="chip bg-charcoal-900/85 text-white">Out of stock</span>;
  if (p.stock === 'low') return <span className="chip bg-[#fff3dc] text-gold-700">Only {p.available} left</span>;
  return null;
}

export function PriceBlock({ p, large = false }: { p: Pick<Product, 'price' | 'mrp' | 'discountPct'>; large?: boolean }) {
  const saving = p.mrp > p.price ? p.mrp - p.price : 0;
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={`font-bold text-forest-900 ${large ? 'text-3xl sm:text-[34px]' : 'text-lg'}`}>{inr(p.price)}</span>
      {saving > 0 && (
        <>
          <span className={`text-charcoal-500 line-through ${large ? 'text-base' : 'text-[13px]'}`}><span className="sr-only">MRP </span>{inr(p.mrp)}</span>
          {large ? <span className="chip chip-off">{p.discountPct}% OFF</span> : <span className="text-xs font-bold text-kumkum-600">Save {inr(saving)}</span>}
        </>
      )}
    </div>
  );
}

/** Product card (UI upgrade v1): whole 4:5 poster, gold eyebrow, serif name, price with saving, Add + WhatsApp. */
function ProductCard({ p, priority = false }: { p: Product; priority?: boolean }) {
  const { add } = useCartActions();
  const toast = useToast();
  const href = productPath(p);
  const out = p.stock === 'out';
  // Completion feedback where the tap happened: the button briefly reads "Added".
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onAdd = () => {
    add(p.id); toast(p.name + ' added to cart');
    setAdded(true); clearTimeout(timer.current); timer.current = setTimeout(() => setAdded(false), 1400);
  };
  return (
    <article className="group flex flex-col overflow-hidden rounded-[18px] bg-white shadow-soft ring-1 ring-forest-900/5">
      <Link href={href} className="relative block aspect-[4/5] overflow-hidden bg-beige-100" aria-label={p.name}>
        <div className="h-full w-full transition-transform duration-500 ease-out [@media(hover:hover)]:group-hover:scale-[1.03]"><ProductImage refStr={p.images[0]} alt={p.name} priority={priority} /></div>
        <div className="absolute left-2.5 top-2.5 flex flex-wrap items-start gap-1.5 sm:left-3 sm:top-3">
          {!p.comingSoon && p.discountPct > 0 && <span className="chip chip-off">{p.discountPct}% OFF</span>}
          {p.newArrival && <span className="chip chip-new">New</span>}
          {p.comingSoon && <span className="chip chip-soon">Coming soon</span>}
        </div>
        {!p.comingSoon && <div className="absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3"><StockBadge p={p} /></div>}
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        <p className="text-xs font-medium text-gold-700 sm:text-[13px]">{p.categoryName}</p>
        <h3 className="font-display text-[15px] font-semibold leading-snug text-forest-900 sm:text-lg"><Link href={href} className="hover:underline hover:underline-offset-4">{p.name}</Link></h3>
        {p.comingSoon ? (
          <div className="mt-auto pt-1">
            <p className="text-[13px] text-charcoal-500">Price coming soon</p>
            <Link href={href} className="btn-outline mt-3 w-full px-3 py-2 text-[13px]">View product</Link>
          </div>
        ) : (
          <>
            {p.packageSize && <p className="text-[13px] text-charcoal-500">{p.packageSize}</p>}
            <div className="mt-auto pt-1.5"><PriceBlock p={p} /></div>
            <div className="mt-3 flex gap-2">
              <button className={`btn-primary flex-1 px-3 py-2.5 text-[13px] ${added ? '!bg-forest-700' : ''}`} disabled={out} onClick={onAdd}>
                {added
                  ? <><IconCheck className="h-4 w-4" />Added</>
                  : <><IconCart className="h-4 w-4" />{out ? 'Out of stock' : <><span className="sm:hidden">Add</span><span className="hidden sm:inline">Add to cart</span></>}</>}
              </button>
              <WhatsAppOrder items={[{ productId: p.id, quantity: 1 }]} label={`Order ${p.name} on WhatsApp`} iconOnly compact className="btn-wa-outline hidden h-[42px] w-[42px] shrink-0 p-0 sm:inline-flex" />
            </div>
          </>
        )}
      </div>
    </article>
  );
}

// Grids re-render on every filter keystroke; cards only need to update when their product changes.
export default memo(ProductCard);
