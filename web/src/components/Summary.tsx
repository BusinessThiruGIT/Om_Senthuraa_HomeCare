'use client';
import { inr2 } from '@/lib/format';
import type { Quote } from '@/lib/types';

/** Price breakdown. Every figure comes from the server quote, never from the browser. */
export default function Summary({ q, children }: { q: Quote; children?: React.ReactNode }) {
  const row = (label: React.ReactNode, value: React.ReactNode, cls = '') => (
    <div className={`flex justify-between gap-4 ${cls}`}><dt>{label}</dt><dd className="text-right">{value}</dd></div>
  );
  return (
    <div className="card p-5 sm:p-6">
      <h2 className="font-display text-xl font-semibold text-forest-900">Order summary</h2>
      <dl className="mt-4 space-y-2.5 text-[15px] text-charcoal-700">
        {row('Items', inr2(q.subtotal))}
        {q.discount > 0 && row(<>Discount{q.coupon.applied ? ` (${q.coupon.code})` : ''}</>, <span className="text-forest-700">− {inr2(q.discount)}</span>)}
        {row('Delivery', !q.shipping.configured ? <span className="text-charcoal-500">Confirmed with your order</span> : q.shipping.free ? <span className="font-semibold text-forest-700">Free</span> : inr2(q.shipping.charge))}
        {q.tax > 0 && row(q.pricesIncludeTax ? 'GST (included in prices)' : 'GST', inr2(q.tax), q.pricesIncludeTax ? 'text-sm text-charcoal-500' : '')}
        <div className="border-t border-sage-200 pt-3">{row(<span className="font-semibold text-forest-900">Total</span>, <span className="text-xl font-semibold text-forest-900">{inr2(q.total)}</span>)}</div>
      </dl>
      {q.shipping.freeShippingGap ? <p className="mt-3 rounded-xl bg-sage-100 px-3 py-2 text-sm text-forest-800">Add {inr2(q.shipping.freeShippingGap)} more for free delivery.</p> : null}
      {q.shipping.message && !q.shipping.serviceable && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{q.shipping.message}</p>}
      {children}
    </div>
  );
}
