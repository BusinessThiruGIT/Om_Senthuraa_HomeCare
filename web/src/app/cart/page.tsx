'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { inr2 } from '@/lib/format';
import type { Quote, QuoteLine } from '@/lib/types';
import { useCart, useCatalog } from '@/components/Providers';
import ProductImage from '@/components/ProductImage';
import Qty from '@/components/Qty';
import Summary from '@/components/Summary';
import WhatsAppOrder from '@/components/WhatsAppOrder';
import { IconArrow, IconCart, IconCheck, IconShield, IconTrash, IconTruck } from '@/components/Icons';
import { productPath } from '@/lib/catalog';

export default function CartPage() {
  const { items, ready, setQty, remove } = useCart();
  const { catalog } = useCatalog();
  const [q, setQ] = useState<Quote | null>(null);
  const [err, setErr] = useState('');
  const key = JSON.stringify(items);

  useEffect(() => {
    if (!ready || !items.length) { setQ(null); return; }
    let alive = true;
    const t = setTimeout(() => {
      api<Quote>('checkout.quote', { items }).then((r) => { if (alive) { setQ(r); setErr(''); } })
        .catch((e: ApiError) => { if (alive) setErr(e.message); });
    }, 250);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);

  if (!ready) return <div className="container-x py-20" />;
  if (!items.length) {
    return (
      <div className="container-x py-20 text-center">
        <IconCart className="mx-auto h-12 w-12 text-sage-500" />
        <h1 className="h-display mt-4 text-3xl">Your cart is empty</h1>
        <p className="mt-2 text-charcoal-700">Browse our products and add what you need.</p>
        <Link href="/shop/" className="btn-primary mt-6">Shop now</Link>
      </div>
    );
  }
  const slugOf = (id: string) => catalog.products.find((p) => p.id === id)?.slug;

  const count = items.reduce((a, i) => a + i.quantity, 0);
  const gap = q?.shipping.freeShippingGap || 0;
  const pct = q && gap ? Math.min(100, Math.round((q.subtotal / (q.subtotal + gap)) * 100)) : 0;
  const canCheckout = !!q && q.online.enabled && q.ok;

  return (
    <div className="container-x pb-28 pt-8 sm:pt-10 lg:pb-20">
      <h1 className="h-display text-[32px] sm:text-[44px]">Your cart</h1>
      <p className="mt-1 text-charcoal-500">{count} item{count === 1 ? '' : 's'}</p>
      {err && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-red-800">{err}</p>}
      <div className="mt-6 grid gap-8 lg:mt-8 lg:grid-cols-[1fr_400px] lg:gap-10">
        <div>
          {q && gap > 0 && (
            <div className="mb-5 rounded-[18px] bg-gold-50 px-5 py-4 ring-1 ring-gold-100">
              <p className="flex items-center gap-2.5 text-[15px] text-forest-900"><IconTruck className="h-5 w-5 shrink-0 text-gold-600" />Add <b>{inr2(gap)}</b> more for <b>free delivery</b></p>
              <div className="mt-3 h-2 rounded-full bg-white" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to free delivery"><div className="h-2 rounded-full bg-gold-500 transition-all" style={{ width: pct + '%' }} /></div>
            </div>
          )}
          {q?.shipping.free && <p className="mb-5 flex items-center gap-2.5 rounded-[18px] bg-sage-100 px-5 py-4 text-[15px] font-medium text-forest-800"><IconCheck className="h-5 w-5" />Your order qualifies for free delivery</p>}
          <ul className="card divide-y divide-beige-200 px-4 sm:px-6">
            {(q?.lines || items.map((i): QuoteLine => ({ productId: i.productId, quantity: i.quantity, name: catalog.products.find((p) => p.id === i.productId)?.name || 'Loading…', ok: true, issue: '', unitPrice: 0, lineTotal: 0, lineSubtotal: 0, discount: 0, tax: 0 }))).map((l) => {
              const slug = l.slug || slugOf(l.productId);
              const prod = catalog.products.find((p) => p.id === l.productId);
              return (
                <li key={l.productId} className="flex gap-3 py-4 sm:gap-5 sm:py-5">
                  <div className="aspect-[4/5] w-[76px] shrink-0 overflow-hidden rounded-[14px] bg-beige-100 sm:w-24">
                    <ProductImage refStr={l.image || prod?.images[0]} alt={l.name} sizes="96px" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        {prod?.categoryName && <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gold-600 sm:text-[11px]">{prod.categoryName}</p>}
                        {slug ? <Link href={productPath({ slug })} className="font-display text-base font-semibold text-forest-900 hover:underline sm:text-[19px]">{l.name}</Link> : <span className="font-display font-semibold">{l.name}</span>}
                        {l.packageSize && <p className="text-[13px] text-charcoal-500">{l.packageSize}</p>}
                      </div>
                      {q && l.ok && <div className="shrink-0 text-right"><p className="font-bold text-forest-900 sm:text-lg">{inr2(l.lineSubtotal)}</p><p className="text-xs text-charcoal-500">{inr2(l.unitPrice)} each</p></div>}
                    </div>
                    {!l.ok && <p className="mt-1 text-sm font-medium text-red-700">{l.issue}</p>}
                    <div className="mt-auto flex flex-wrap items-center gap-3 pt-3">
                      <Qty value={l.quantity} onChange={(n) => setQty(l.productId, n)} max={l.available || 999} />
                      <button onClick={() => remove(l.productId)} className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-[13px] text-charcoal-500 hover:bg-red-50 hover:text-red-700" aria-label={`Remove ${l.name}`}><IconTrash className="h-4 w-4" /> Remove</button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <Link href="/shop/" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-forest-800 hover:gap-2.5"><IconArrow className="h-4 w-4 rotate-180" /> Continue shopping</Link>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
          {q ? (
            <Summary q={q} showGap={false}>
              <p className="mt-3 text-xs text-charcoal-500">Coupons and delivery to your PIN code are checked at checkout.</p>
              {q.issues.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-700">{q.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
              <div className="mt-5 space-y-2.5">
                {q.online.enabled
                  ? <Link href="/checkout/" className={`btn-primary w-full py-3.5 text-base ${q.ok ? '' : 'pointer-events-none opacity-50'}`} aria-disabled={!q.ok}>Proceed to checkout <IconArrow className="h-4 w-4" /></Link>
                  : <p className="rounded-xl bg-beige-100 px-3 py-2 text-sm text-charcoal-700">Online payment is not available yet. Please send your order on WhatsApp and we will confirm it.</p>}
                {catalog.features.whatsapp && q.online.enabled && <p className="text-center text-xs uppercase tracking-wider text-charcoal-500">or</p>}
                <WhatsAppOrder items={items} label="Send this cart on WhatsApp" className={q.online.enabled ? 'btn-wa-outline w-full py-3.5' : 'btn-whatsapp w-full py-3.5'} />
              </div>
              {catalog.features.onlineCheckout && <p className="mt-4 flex items-center justify-center gap-2 text-xs text-charcoal-500"><IconShield className="h-4 w-4 text-forest-600" />Payments secured by Razorpay</p>}
            </Summary>
          ) : <div className="card h-64 animate-pulse" />}
        </aside>
      </div>

      {/* Mobile sticky checkout bar */}
      {q && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-beige-200 bg-white/95 px-4 py-3 shadow-[0_-6px_20px_rgba(20,53,40,0.08)] backdrop-blur lg:hidden">
          <div className="flex-1"><p className="text-xs text-charcoal-500">Total</p><p className="text-lg font-bold text-forest-900">{inr2(q.total)}</p></div>
          {q.online.enabled
            ? <Link href="/checkout/" className={`btn-primary px-6 py-3 ${canCheckout ? '' : 'pointer-events-none opacity-50'}`} aria-disabled={!canCheckout}>Checkout <IconArrow className="h-4 w-4" /></Link>
            : <WhatsAppOrder items={items} label="Send on WhatsApp" className="btn-whatsapp px-5 py-3" />}
        </div>
      )}
    </div>
  );
}
