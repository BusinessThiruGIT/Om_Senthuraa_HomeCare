'use client';
import Link from 'next/link';
import { productPath } from '@/lib/catalog';
import { inr } from '@/lib/format';
import type { Product } from '@/lib/types';
import ProductImage from './ProductImage';
import { useCart, useToast } from './Providers';
import WhatsAppOrder from './WhatsAppOrder';
import { useRouter } from 'next/navigation';

export function StockBadge({ p }: { p: Pick<Product, 'stock' | 'available' | 'comingSoon'> }) {
  if (p.comingSoon) return <span className="chip bg-white/90 text-forest-800">Coming soon</span>;
  if (p.stock === 'out') return <span className="chip bg-charcoal-900/80 text-white">Out of stock</span>;
  if (p.stock === 'low') return <span className="chip bg-gold-500/15 text-[#8a6420]">Only {p.available} left</span>;
  return null;
}

export function PriceBlock({ p, large = false }: { p: Pick<Product, 'price' | 'mrp' | 'discountPct'>; large?: boolean }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={`font-semibold text-forest-900 ${large ? 'text-3xl' : 'text-lg'}`}>{inr(p.price)}</span>
      {p.mrp > p.price && (
        <>
          <span className={`text-charcoal-500 line-through ${large ? 'text-base' : 'text-sm'}`}><span className="sr-only">MRP </span>{inr(p.mrp)}</span>
          <span className={`font-semibold text-forest-600 ${large ? 'text-base' : 'text-sm'}`}>{p.discountPct}% off</span>
        </>
      )}
    </div>
  );
}

export default function ProductCard({ p, priority = false }: { p: Product; priority?: boolean }) {
  const { add } = useCart();
  const toast = useToast();
  const router = useRouter();
  const href = productPath(p);
  const out = p.stock === 'out';
  return (
    <article className="group card flex flex-col overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
      <Link href={href} className="relative block aspect-square overflow-hidden bg-beige-100" aria-label={p.name}>
        <div className="h-full w-full transition duration-500 group-hover:scale-[1.03]"><ProductImage refStr={p.images[0]} alt={p.name} priority={priority} /></div>
        <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {p.discountPct > 0 && <span className="chip bg-forest-800 text-white">{p.discountPct}% OFF</span>}
          {p.newArrival && <span className="chip bg-white/90 text-forest-800">New</span>}
        </div>
        <div className="absolute bottom-3 left-3"><StockBadge p={p} /></div>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xs font-medium uppercase tracking-wider text-sage-600">{p.categoryName}</p>
        <h3 className="font-display text-base font-semibold leading-snug text-forest-900 sm:text-lg"><Link href={href} className="hover:underline hover:underline-offset-4">{p.name}</Link></h3>
        {p.packageSize && <p className="text-sm text-charcoal-500">{p.packageSize}</p>}
        {p.comingSoon ? (
          <div className="mt-auto pt-1"><p className="text-sm font-semibold text-forest-700">Price coming soon</p><Link href={href} className="btn-outline mt-3 w-full px-3 py-2 text-[13px]">View product</Link></div>
        ) : (<>
        <div className="mt-auto pt-1"><PriceBlock p={p} /></div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button className="btn-outline px-3 py-2 text-[13px]" disabled={out} onClick={() => { add(p.id); toast(p.name + ' added to cart'); }}>Add to Cart</button>
          <button className="btn-primary px-3 py-2 text-[13px]" disabled={out} onClick={() => { add(p.id); router.push('/checkout/'); }}>Buy Now</button>
        </div>
        <WhatsAppOrder items={[{ productId: p.id, quantity: 1 }]} label="Order on WhatsApp" compact className="btn mt-1 w-full border border-[#1f9d55]/30 py-2 text-[13px] text-[#167a42] hover:bg-[#1f9d55]/5" />
        </>)}
      </div>
    </article>
  );
}
