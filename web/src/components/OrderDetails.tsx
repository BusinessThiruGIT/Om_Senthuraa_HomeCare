import { dateLabel, inr2 } from '@/lib/format';
import type { OrderView } from '@/lib/types';
import { IconCheck } from './Icons';

export function PaymentBadge({ status }: { status: string }) {
  const tone = status === 'Paid' ? 'bg-forest-100 text-forest-800' : status === 'Failed' ? 'bg-red-100 text-red-800' : status.includes('Refund') ? 'bg-beige-200 text-charcoal-700' : 'bg-gold-500/15 text-[#8a6420]';
  return <span className={`chip ${tone}`}>Payment: {status}</span>;
}

export default function OrderDetails({ o }: { o: OrderView }) {
  const cancelled = o.status === 'Cancelled' || o.status === 'Refunded';
  return (
    <div className="space-y-6">
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-charcoal-500">Order ID</p>
            <p className="font-mono text-lg font-semibold text-forest-900">{o.orderId}</p>
            <p className="text-sm text-charcoal-500">{dateLabel(o.date)} · {o.source}</p>
          </div>
          <div className="flex flex-wrap gap-2"><span className="chip bg-sage-100 text-forest-800">{o.status}</span><PaymentBadge status={o.paymentStatus} /></div>
        </div>
        {!cancelled && (
          <ol className="mt-6 grid gap-3 sm:grid-cols-7" aria-label="Order progress">
            {o.timeline.map((s) => (
              <li key={s.label} className="flex items-center gap-2 sm:flex-col sm:text-center">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${s.done ? 'bg-forest-700 text-white' : 'bg-sage-100 text-sage-500'}`}>{s.done ? <IconCheck className="h-4 w-4" /> : <span className="h-2 w-2 rounded-full bg-current" />}</span>
                <span className={`text-sm ${s.done ? 'font-semibold text-forest-900' : 'text-charcoal-500'}`}>{s.label}</span>
              </li>
            ))}
          </ol>
        )}
        {o.shipment && (
          <div className="mt-6 rounded-2xl bg-sage-100 p-4 text-sm">
            <p className="font-semibold text-forest-900">Shipment: {o.shipment.status}</p>
            {o.shipment.courier && <p>Courier: {o.shipment.courier}{o.shipment.trackingNumber && ` · Tracking no. ${o.shipment.trackingNumber}`}</p>}
            {o.shipment.dispatchDate && <p>Dispatched: {dateLabel(o.shipment.dispatchDate)}</p>}
            {o.shipment.trackingUrl && <a href={o.shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-semibold text-forest-700 underline">Track with courier</a>}
          </div>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="card p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-forest-900">Items</h2>
          <ul className="mt-3 divide-y divide-sage-200 text-sm">
            {o.items.map((it, i) => (
              <li key={i} className="flex justify-between gap-3 py-2.5">
                <span>{it.name}{it.packageSize && <span className="text-charcoal-500"> · {it.packageSize}</span>}<br /><span className="text-charcoal-500">{it.quantity} × {inr2(it.unitPrice)}</span></span>
                <span className="font-medium">{inr2(it.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1.5 border-t border-sage-200 pt-3 text-sm">
            <div className="flex justify-between"><dt>Items</dt><dd>{inr2(o.subtotal)}</dd></div>
            {o.discount > 0 && <div className="flex justify-between text-forest-700"><dt>Discount{o.couponCode && ` (${o.couponCode})`}</dt><dd>− {inr2(o.discount)}</dd></div>}
            <div className="flex justify-between"><dt>Delivery</dt><dd>{o.shipping > 0 ? inr2(o.shipping) : 'Free'}</dd></div>
            {o.tax > 0 && <div className="flex justify-between text-charcoal-500"><dt>GST{o.pricesIncludeTax ? ' (included)' : ''}</dt><dd>{inr2(o.tax)}</dd></div>}
            <div className="flex justify-between pt-1 text-base font-semibold text-forest-900"><dt>Total</dt><dd>{inr2(o.total)}</dd></div>
          </dl>
        </div>
        <div className="card p-5 sm:p-6 text-sm">
          <h2 className="font-display text-lg font-semibold text-forest-900">Delivery</h2>
          <p className="mt-3 font-medium">{o.customer.name}</p>
          <p className="text-charcoal-700">{o.customer.mobile}</p>
          <address className="mt-2 not-italic text-charcoal-700">
            {[o.address.line1, o.address.line2, o.address.landmark].filter(Boolean).map((l) => <span key={l}>{l}<br /></span>)}
            {[o.address.city, o.address.district].filter(Boolean).join(', ')}<br />{o.address.state} {o.address.pin}
          </address>
          <p className="mt-3 text-charcoal-500">Payment method: {o.paymentMethod || '—'}</p>
        </div>
      </div>
    </div>
  );
}
