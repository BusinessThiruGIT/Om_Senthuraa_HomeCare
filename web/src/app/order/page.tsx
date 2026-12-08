'use client';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import type { OrderView } from '@/lib/types';
import OrderDetails from '@/components/OrderDetails';
import { IconCheck, IconClock } from '@/components/Icons';

function Inner() {
  const sp = useSearchParams();
  const id = sp.get('id') || '';
  const k = sp.get('k') || '';
  const [o, setO] = useState<OrderView | null>(null);
  const [err, setErr] = useState('');
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!id || !k) { setErr('This link is incomplete. Use “Track order” with your order ID and mobile number.'); return; }
    let alive = true;
    api<OrderView>('order.get', { orderId: id, accessKey: k }).then((r) => alive && setO(r)).catch((e: Error) => alive && setErr(e.message));
    return () => { alive = false; };
  }, [id, k, tries]);

  // Payment still being confirmed by the gateway: re-check a few times.
  useEffect(() => {
    if (o && o.paymentStatus === 'Pending' && o.paymentMethod === 'Razorpay' && tries < 6) {
      const t = setTimeout(() => setTries((n) => n + 1), 5000);
      return () => clearTimeout(t);
    }
  }, [o, tries]);

  if (err) return <div className="container-x py-16 text-center"><h1 className="h-display text-3xl">Order not found</h1><p className="mt-3 text-charcoal-700">{err}</p><Link href="/track/" className="btn-primary mt-6">Track order</Link></div>;
  if (!o) return <div className="container-x py-16"><div className="card h-64 animate-pulse" /></div>;

  const paid = o.paymentStatus === 'Paid';
  return (
    <div className="container-x py-8 sm:py-12">
      <div className="mb-8 flex items-start gap-4">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${paid ? 'bg-forest-700 text-white' : 'bg-gold-500/20 text-[#8a6420]'}`}>{paid ? <IconCheck className="h-6 w-6" /> : <IconClock className="h-6 w-6" />}</span>
        <div>
          <h1 className="h-display text-3xl">{paid ? 'Thank you! Your order is confirmed.' : o.status === 'Cancelled' ? 'This order was cancelled' : o.status === 'On Hold' ? 'Your order needs a quick check' : 'We are confirming your payment'}</h1>
          <p className="mt-2 max-w-2xl text-charcoal-700">
            {paid ? 'Payment received. Keep your order ID to track delivery. A confirmation email is sent if you gave an email address.'
              : o.status === 'On Hold' ? 'Your payment was received but we need to check stock or the amount. Our team will contact you. If we cannot fulfil it, the money will be refunded in full.'
              : o.status === 'Cancelled' ? 'No payment was received for this order before the hold expired. If money was debited, it will be refunded automatically or contact us with this order ID.'
              : 'This can take a minute. This page updates by itself. Your order is confirmed only after the payment shows as Paid.'}
          </p>
        </div>
      </div>
      <OrderDetails o={o} />
      <div className="mt-8 flex flex-wrap gap-3"><Link href="/shop/" className="btn-primary">Continue shopping</Link><Link href="/track/" className="btn-outline">Track an order</Link></div>
    </div>
  );
}

export default function OrderPage() { return <Suspense><Inner /></Suspense>; }
