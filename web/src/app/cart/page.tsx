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
import { IconCart, IconTrash } from '@/components/Icons';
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

  return (
    <div className="container-x py-8 sm:py-12">
      <h1 className="h-display text-3xl sm:text-4xl">Your cart</h1>
      {err && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-red-800">{err}</p>}
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]">
        <ul className="space-y-3">
          {(q?.lines || items.map((i): QuoteLine => ({ productId: i.productId, quantity: i.quantity, name: catalog.products.find((p) => p.id === i.productId)?.name || 'Loading…', ok: true, issue: '', unitPrice: 0, lineTotal: 0, lineSubtotal: 0, discount: 0, tax: 0 }))).map((l) => {
            const slug = l.slug || slugOf(l.productId);
            return (
              <li key={l.productId} className="card flex gap-4 p-3 sm:p-4">
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-beige-100">
                  <ProductImage refStr={l.image || catalog.products.find((p) => p.id === l.productId)?.images[0]} alt={l.name} sizes="96px" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {slug ? <Link href={productPath({ slug })} className="font-semibold text-forest-900 hover:underline">{l.name}</Link> : <span className="font-semibold">{l.name}</span>}
                      {l.packageSize && <p className="text-sm text-charcoal-500">{l.packageSize}</p>}
                    </div>
                    <button onClick={() => remove(l.productId)} className="rounded-full p-2 text-charcoal-500 hover:bg-red-50 hover:text-red-700" aria-label={`Remove ${l.name}`}><IconTrash className="h-5 w-5" /></button>
                  </div>
                  {!l.ok && <p className="text-sm font-medium text-red-700">{l.issue}</p>}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                    <Qty value={l.quantity} onChange={(n) => setQty(l.productId, n)} max={l.available || 999} />
                    {q && l.ok && <div className="text-right"><p className="font-semibold text-forest-900">{inr2(l.lineSubtotal)}</p><p className="text-xs text-charcoal-500">{inr2(l.unitPrice)} each</p></div>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {q ? (
            <Summary q={q}>
              <p className="mt-3 text-xs text-charcoal-500">Coupons and delivery to your PIN code are checked at checkout.</p>
              {q.issues.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-700">{q.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
              <div className="mt-5 space-y-2.5">
                {q.online.enabled
                  ? <Link href="/checkout/" className={`btn-primary w-full py-3 ${q.ok ? '' : 'pointer-events-none opacity-50'}`} aria-disabled={!q.ok}>Proceed to checkout</Link>
                  : <p className="rounded-xl bg-beige-100 px-3 py-2 text-sm text-charcoal-700">Online payment is not available yet. Please send your order on WhatsApp and we will confirm it.</p>}
                <WhatsAppOrder items={items} label="Send this cart on WhatsApp" className="btn-whatsapp w-full py-3" />
              </div>
            </Summary>
          ) : <div className="card h-64 animate-pulse" />}
        </aside>
      </div>
    </div>
  );
}
