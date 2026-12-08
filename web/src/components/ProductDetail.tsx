'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Product } from '@/lib/types';
import { useCart, useCatalog, useToast } from './Providers';
import ProductImage from './ProductImage';
import ProductCard, { PriceBlock, StockBadge } from './ProductCard';
import Qty from './Qty';
import WhatsAppOrder from './WhatsAppOrder';
import RichText from './RichText';
import { IconCheck, IconTruck } from './Icons';

export default function ProductDetail({ initial, slug }: { initial?: Product; slug: string }) {
  const { catalog, live } = useCatalog();
  const p = catalog.products.find((x) => x.slug === slug) || (live ? undefined : initial);
  const { add } = useCart();
  const toast = useToast();
  const router = useRouter();
  const [img, setImg] = useState(0);
  const [qty, setQty] = useState(1);

  if (!p) {
    return (
      <div className="container-x py-20 text-center">
        <h1 className="h-display text-3xl">{live ? 'This product is not available' : 'Loading…'}</h1>
        {live && <><p className="mt-3 text-charcoal-700">It may have been removed or is temporarily unavailable.</p><Link href="/shop/" className="btn-primary mt-6">Browse all products</Link></>}
      </div>
    );
  }
  const out = p.stock === 'out';
  const max = Math.max(1, p.available || 1);
  const related = catalog.products.filter((x) => x.categoryId === p.categoryId && x.id !== p.id).slice(0, 4);
  const images = p.images.length ? p.images : [''];
  const shipping = catalog.settings.SHIPPING_NOTE;

  return (
    <div className="container-x py-6 sm:py-10">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-charcoal-500">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/" className="hover:text-forest-800">Home</Link></li><li aria-hidden>/</li>
          <li><Link href="/shop/" className="hover:text-forest-800">Shop</Link></li><li aria-hidden>/</li>
          {p.categorySlug && <><li><Link href={`/c/${p.categorySlug}/`} className="hover:text-forest-800">{p.categoryName}</Link></li><li aria-hidden>/</li></>}
          <li aria-current="page" className="text-charcoal-700">{p.name}</li>
        </ol>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
        <div>
          <div className="card relative aspect-square overflow-hidden bg-white">
            <ProductImage refStr={images[img]} alt={`${p.name}${images.length > 1 ? ` – photo ${img + 1}` : ''}`} priority sizes="(min-width:1024px) 50vw, 100vw" fit="contain" />
            {p.discountPct > 0 && <span className="chip absolute left-4 top-4 bg-forest-800 text-white">{p.discountPct}% OFF</span>}
          </div>
          {images.length > 1 && (
            <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto" role="tablist" aria-label="Product photos">
              {images.map((r, i) => (
                <button key={r + i} role="tab" aria-selected={i === img} onClick={() => setImg(i)} className={`h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-white ring-2 transition ${i === img ? 'ring-forest-700' : 'ring-transparent hover:ring-sage-300'}`}>
                  <ProductImage refStr={r} alt={`${p.name} thumbnail ${i + 1}`} sizes="80px" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:pt-2">
          <p className="eyebrow">{p.categoryName}</p>
          <h1 className="h-display mt-2 text-3xl leading-tight sm:text-4xl">{p.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-charcoal-500">
            {p.packageSize && <span>Pack size: <b className="font-semibold text-charcoal-700">{p.packageSize}</b></span>}
            {p.sku && <span>SKU: {p.sku}</span>}
          </div>
          {p.shortDescription && <p className="mt-4 text-lg leading-relaxed text-charcoal-700">{p.shortDescription}</p>}
          {p.comingSoon ? (
            <div className="mt-6 rounded-2xl bg-beige-100 p-5">
              <p className="text-xl font-semibold text-forest-900">Price coming soon</p>
              <p className="mt-1 text-sm text-charcoal-700">This product will be available to order shortly.</p>
            </div>
          ) : (<>
          <div className="mt-6">
            <PriceBlock p={p} large />
            {p.mrp > p.price && <p className="mt-1 text-sm text-charcoal-500">MRP {`₹${p.mrp}`} (inclusive of all taxes{catalog.settings.PRICES_INCLUDE_GST === 'FALSE' ? ' as applicable at checkout' : ''})</p>}
          </div>
          <div className="mt-4 flex items-center gap-2 text-sm">
            {out ? <StockBadge p={p} /> : p.stock === 'low' ? <StockBadge p={p} /> : <span className="inline-flex items-center gap-1.5 font-semibold text-forest-700"><IconCheck className="h-4 w-4" /> In stock</span>}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Qty value={qty} onChange={setQty} max={out ? 1 : max} />
            <button className="btn-outline flex-1 py-3 sm:flex-none sm:px-8" disabled={out} onClick={() => { add(p.id, qty); toast(`${qty} × ${p.name} added to cart`); }}>Add to Cart</button>
            <button className="btn-primary flex-1 py-3 sm:flex-none sm:px-8" disabled={out} onClick={() => { add(p.id, qty); router.push('/checkout/'); }}>Buy Now</button>
          </div>
          <div className="mt-3"><WhatsAppOrder items={[{ productId: p.id, quantity: qty }]} label="Order through WhatsApp" className="btn-whatsapp w-full py-3 sm:w-auto sm:px-8" /></div>
          </>)}

          {(shipping || !p.shipsNationwide) && (
            <div className="mt-6 flex gap-3 rounded-2xl bg-sage-100 p-4 text-sm text-charcoal-700">
              <IconTruck className="h-5 w-5 shrink-0 text-forest-700" />
              <div>{shipping && <p>{shipping}</p>}{!p.shipsNationwide && <p className="font-medium">This product is delivered to selected local areas only. Enter your PIN code at checkout or ask us on WhatsApp.</p>}</div>
            </div>
          )}

          <div className="mt-8 divide-y divide-sage-200 border-y border-sage-200">
            {p.description && <Details title="Description" open><RichText text={p.description} /></Details>}
            {p.usage && <Details title="How to use"><RichText text={p.usage} /></Details>}
            {p.ingredients && <Details title="Ingredients"><RichText text={p.ingredients} /></Details>}
            {p.safety && <Details title="Safety information"><RichText text={p.safety} /></Details>}
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-16">
          <h2 className="h-display mb-6 text-2xl">More from {p.categoryName}</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}
    </div>
  );
}

function Details({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group py-4">
      <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-forest-900">{title}<span className="text-xl transition group-open:rotate-45">+</span></summary>
      <div className="mt-3 text-[15px]">{children}</div>
    </details>
  );
}
