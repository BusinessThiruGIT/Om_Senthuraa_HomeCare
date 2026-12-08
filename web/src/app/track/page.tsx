'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { isMobile } from '@/lib/format';
import type { OrderView } from '@/lib/types';
import OrderDetails from '@/components/OrderDetails';

export default function TrackPage() {
  const [id, setId] = useState('');
  const [mobile, setMobile] = useState('');
  const [o, setO] = useState<OrderView | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setO(null);
    if (!/^OS\d{7}$/i.test(id.trim())) return setErr('Enter the order ID exactly as shown on your confirmation (for example OS2600001).');
    if (!isMobile(mobile)) return setErr('Enter the 10-digit mobile number used on the order.');
    setBusy(true);
    try { setO(await api<OrderView>('order.track', { orderId: id.trim().toUpperCase(), mobile })); }
    catch (ex) { setErr((ex as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="container-x py-8 sm:py-12">
      <h1 className="h-display text-3xl sm:text-4xl">Track your order</h1>
      <p className="mt-2 text-charcoal-700">Enter your order ID and the mobile number you used when ordering.</p>
      <form onSubmit={go} className="card mt-6 grid max-w-2xl gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-6" noValidate>
        <div><label htmlFor="t-id" className="label">Order ID</label><input id="t-id" className="input uppercase" value={id} onChange={(e) => setId(e.target.value)} placeholder="OS2600001" autoComplete="off" /></div>
        <div><label htmlFor="t-m" className="label">Mobile number</label><input id="t-m" className="input" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} autoComplete="tel-national" /></div>
        <button className="btn-primary py-3" disabled={busy}>{busy ? 'Checking…' : 'Track'}</button>
      </form>
      {err && <p role="alert" className="mt-4 max-w-2xl rounded-xl bg-red-50 px-4 py-3 text-red-800">{err}</p>}
      {o && <div className="mt-8"><OrderDetails o={o} /></div>}
    </div>
  );
}
