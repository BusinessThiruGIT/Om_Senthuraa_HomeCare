'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Product } from '@/lib/types';
import { useCartActions, useCatalog, useToast } from './Providers';
import ProductImage from './ProductImage';
import ProductCard, { PriceBlock, StockBadge } from './ProductCard';
import Qty from './Qty';
import WhatsAppOrder from './WhatsAppOrder';
import RichText from './RichText';
import { IconArrow, IconBox, IconCart, IconCheck, IconShield, IconTruck } from './Icons';

export default function ProductDetail({ initial, slug }: { initial?: Product; slug: string }) {
  const { catalog, live } = useCatalog();
  const p = catalog.products.find((x) => x.slug === slug) || (live ? undefined : initial);
  const { add } = useCartActions();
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
  const taxNote = catalog.settings.PRICES_INCLUDE_GST === 'FALSE' ? 'GST added at checkout' : 'Inclusive of all taxes';
  const buy = () => { add(p.id, qty); router.push('/checkout/'); };
  const [added, setAdded] = useState(false);
  const addedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(addedTimer.current), []);
  const addToCart = () => {
    add(p.id, qty); toast(`${qty} × ${p.name} added to cart`);
    setAdded(true); clearTimeout(addedTimer.current); addedTimer.current = setTimeout(() => setAdded(false), 1400);
  };
  const addLabel = added ? <><IconCheck className="h-[18px] w-[18px]" /> Added</> : null;

  return (
    <div className={`container-x pt-5 sm:pt-8 ${p.comingSoon ? 'pb-16' : 'pb-28 lg:pb-20'}`}>
      <nav aria-label="Breadcrumb" className="mb-5 text-sm text-charcoal-500 sm:mb-6">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li><Link href="/" className="hover:text-forest-800">Home</Link></li><li aria-hidden>/</li>
          <li><Link href="/shop/" className="hover:text-forest-800">Shop</Link></li><li aria-hidden>/</li>
          {p.categorySlug && <><li><Link href={`/c/${p.categorySlug}/`} className="hover:text-forest-800">{p.categoryName}</Link></li><li aria-hidden>/</li></>}
          <li aria-current="page" className="text-charcoal-700">{p.name}</li>
        </ol>
      </nav>

      <div className="grid gap-7 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16">
        {/* Gallery: whole 4:5 poster, vertical thumbnails on desktop */}
        <div className="flex gap-4 lg:sticky lg:top-28 lg:self-start">
          {images.length > 1 && (
            <div className="hidden flex-col gap-3 lg:flex" role="tablist" aria-label="Product photos">
              {images.map((r, i) => (
                <button key={r + i} role="tab" aria-selected={i === img} onClick={() => setImg(i)} className={`w-[84px] overflow-hidden rounded-xl bg-white transition ${i === img ? 'ring-[2.5px] ring-forest-800' : 'opacity-75 ring-1 ring-beige-200 hover:opacity-100'}`}>
                  <div className="aspect-[4/5]"><ProductImage refStr={r} alt={`${p.name} thumbnail ${i + 1}`} sizes="84px" /></div>
                </button>
              ))}
            </div>
          )}
          <div className="relative -mx-4 flex-1 sm:mx-0">
            <div className="relative aspect-[4/5] overflow-hidden bg-white sm:rounded-[24px] sm:shadow-soft sm:ring-1 sm:ring-forest-900/5">
              <ProductImage refStr={images[img]} alt={`${p.name}${images.length > 1 ? ` – photo ${img + 1}` : ''}`} priority sizes="(min-width:1024px) 45vw, 100vw" />
            </div>
            <div className="absolute left-4 top-4 flex gap-1.5">
              {!p.comingSoon && p.discountPct > 0 && <span className="chip chip-off">{p.discountPct}% OFF</span>}
              {p.newArrival && <span className="chip chip-new">New</span>}
              {p.comingSoon && <span className="chip chip-soon">Coming soon</span>}
            </div>
            {images.length > 1 && (
              <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5 lg:hidden">
                {images.map((_, i) => <button key={i} onClick={() => setImg(i)} aria-label={`Show photo ${i + 1}`} className={`h-1.5 rounded-full transition-all ${i === img ? 'w-5 bg-white' : 'w-1.5 bg-white/60'}`} />)}
              </div>
            )}
          </div>
        </div>

        <div className="lg:max-w-[560px] lg:pt-2">
          <p className="eyebrow">{p.categoryName}</p>
          <h1 className="h-display mt-2 text-[30px] leading-[1.1] sm:text-[44px]">{p.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-charcoal-500">
            {!p.comingSoon && (p.stock === 'in'
              ? <span className="chip bg-sage-100 text-forest-700"><IconCheck className="h-3.5 w-3.5" /> In stock</span>
              : <StockBadge p={p} />)}
            {p.packageSize && <span>Pack size: <b className="font-semibold text-charcoal-700">{p.packageSize}</b></span>}
            {p.sku && <span>SKU {p.sku}</span>}
          </div>
          {p.shortDescription && <p className="mt-4 text-[17px] leading-relaxed text-charcoal-700">{p.shortDescription}</p>}

          {p.comingSoon ? (
            <div className="mt-6 rounded-[18px] border border-gold-100 bg-gold-50 p-5">
              <p className="text-xl font-semibold text-forest-900">Price coming soon</p>
              <p className="mt-1 text-sm text-charcoal-700">This product will be available to order shortly.</p>
            </div>
          ) : (<>
            <div className="mt-5 sm:mt-6">
              <PriceBlock p={p} large />
              <p className="mt-1 text-[13px] text-charcoal-500">{taxNote} · Delivery charge shown in cart</p>
            </div>

            <div className="mt-6 hidden items-center gap-3 lg:flex">
              <Qty value={qty} onChange={setQty} max={out ? 1 : max} />
              <button className="btn-primary flex-1 py-3.5" disabled={out} onClick={addToCart}>{addLabel || <><IconCart className="h-[18px] w-[18px]" /> Add to cart</>}</button>
              <button className="btn-gold flex-1 py-3.5" disabled={out} onClick={buy}>Buy now</button>
            </div>
            <div className="mt-3 hidden lg:block"><WhatsAppOrder items={[{ productId: p.id, quantity: qty }]} label="Order through WhatsApp" className="btn-wa-outline w-full py-3.5" /></div>
            <div className="mt-5 flex items-center gap-3 lg:hidden">
              <span className="text-sm font-medium text-charcoal-700">Quantity</span>
              <Qty value={qty} onChange={setQty} max={out ? 1 : max} />
              <button className="btn-gold ml-auto px-5 py-2.5" disabled={out} onClick={buy}>Buy now</button>
            </div>
          </>)}

          {(shipping || !p.shipsNationwide) && (
            <div className="mt-6 flex gap-3 rounded-[18px] bg-sage-100 p-4 text-sm text-charcoal-700">
              <IconTruck className="h-5 w-5 shrink-0 text-forest-700" />
              <div>{shipping && <p>{shipping}</p>}{!p.shipsNationwide && <p className="font-medium">This product is delivered to selected local areas only. Enter your PIN code at checkout or ask us on WhatsApp.</p>}</div>
            </div>
          )}

          {!p.comingSoon && (
            <ul className="mt-5 grid grid-cols-2 gap-2.5 text-[13px] text-charcoal-700 sm:grid-cols-3">
              {catalog.features.onlineCheckout && <li className="flex items-center gap-2 rounded-[14px] bg-beige-100 p-3"><IconShield className="h-[18px] w-[18px] shrink-0 text-forest-600" />Secure payment</li>}
              <li className="flex items-center gap-2 rounded-[14px] bg-beige-100 p-3"><IconBox className="h-[18px] w-[18px] shrink-0 text-forest-600" />Order tracking</li>
              <li className="flex items-center gap-2 rounded-[14px] bg-beige-100 p-3"><IconCheck className="h-[18px] w-[18px] shrink-0 text-forest-600" />Clear pricing</li>
            </ul>
          )}

          {(p.description || p.usage || p.ingredients || p.safety) && (
            <div className="mt-7 divide-y divide-beige-200 border-y border-beige-200">
              {p.description && <Details title="Description" open><RichText text={p.description} /></Details>}
              {p.usage && <Details title="How to use"><RichText text={p.usage} /></Details>}
              {p.ingredients && <Details title="Ingredients"><RichText text={p.ingredients} /></Details>}
              {p.safety && <Details title="Safety information"><RichText text={p.safety} /></Details>}
            </div>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="section-y">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h2 className="h-display text-2xl sm:text-[30px]">You may also like</h2>
            {p.categorySlug && <Link href={`/c/${p.categorySlug}/`} className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-forest-800 hover:gap-2.5">More {p.categoryName} <IconArrow className="h-4 w-4" /></Link>}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div>
        </section>
      )}

      {/* Mobile sticky buy bar */}
      {!p.comingSoon && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-2.5 material-bottom px-4 py-3 lg:hidden">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-charcoal-500">{qty} × {p.name}</p>
            <p className="font-bold text-forest-900">₹{(p.price * qty).toLocaleString('en-IN')}</p>
          </div>
          <button className="btn-primary px-5 py-3" disabled={out} onClick={addToCart}>{addLabel || <><IconCart className="h-[18px] w-[18px]" />{out ? 'Out of stock' : 'Add to cart'}</>}</button>
          <WhatsAppOrder items={[{ productId: p.id, quantity: qty }]} label={`Order ${p.name} on WhatsApp`} iconOnly className="btn-wa-outline h-12 w-12 shrink-0 p-0" />
        </div>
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
