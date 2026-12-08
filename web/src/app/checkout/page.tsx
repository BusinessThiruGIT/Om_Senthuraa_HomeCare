'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, API_URL, ApiError, newRequestId } from '@/lib/api';
import { inr2, isEmail, isMobile, isPin } from '@/lib/format';
import type { Address, Quote } from '@/lib/types';
import { useCart, useCatalog, useToast } from '@/components/Providers';
import Summary from '@/components/Summary';
import WhatsAppOrder from '@/components/WhatsAppOrder';
import { IconShield } from '@/components/Icons';

type CreateRes = { orderId: string; accessKey: string; total: number; expiresAt: string;
  razorpay: { keyId: string; orderId: string; amount: number; currency: string; name: string; description: string; prefill: Record<string, string> } };
type RzpResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };

declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: { error?: { description?: string } }) => void) => void } } }

const MOCK = process.env.NEXT_PUBLIC_DEV_MOCK_PAY === '1';
const SAVED = 'oms_checkout_v1';
const blank: Address = { fullName: '', mobile: '', line1: '', line2: '', landmark: '', city: '', district: '', state: '', pin: '' };

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load the payment window. Check your connection and try again.'));
    document.body.appendChild(s);
  });
}

export default function CheckoutPage() {
  const { items, ready, clear } = useCart();
  const { catalog } = useCatalog();
  const toast = useToast();
  const router = useRouter();
  const [addr, setAddr] = useState<Address>(blank);
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [coupon, setCoupon] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [q, setQ] = useState<Quote | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState('');
  const pending = useRef<CreateRes | null>(null);
  const requestId = useRef(newRequestId());

  useEffect(() => { try { const s = JSON.parse(localStorage.getItem(SAVED) || 'null'); if (s) { setAddr({ ...blank, ...s.addr }); setEmail(s.email || ''); } } catch { /* ignore */ } }, []);

  const pin = isPin(addr.pin) ? addr.pin : '';
  const key = JSON.stringify([items, appliedCoupon, pin]);
  useEffect(() => {
    if (!ready || !items.length) return;
    let alive = true;
    api<Quote>('checkout.quote', { items, couponCode: appliedCoupon, pin }).then((r) => { if (alive) setQ(r); }).catch((e: ApiError) => alive && setBanner(e.message));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);

  if (!ready) return <div className="container-x py-20" />;
  if (!items.length && !busy) {
    return <div className="container-x py-20 text-center"><h1 className="h-display text-3xl">Your cart is empty</h1><Link href="/shop/" className="btn-primary mt-6">Shop now</Link></div>;
  }

  const set = (k: keyof Address) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setAddr((a) => ({ ...a, [k]: e.target.value })); if (errors[k]) setErrors((x) => ({ ...x, [k]: '' })); };

  function validate() {
    const e: Record<string, string> = {};
    if (!addr.fullName.trim()) e.fullName = 'Enter your full name.';
    if (!isMobile(addr.mobile)) e.mobile = 'Enter a valid 10-digit Indian mobile number.';
    if (!isEmail(email)) e.email = 'Enter a valid email address or leave it blank.';
    if (!addr.line1.trim()) e.line1 = 'Enter house / building details.';
    if (!addr.line2.trim()) e.line2 = 'Enter street / area.';
    if (!addr.city.trim()) e.city = 'Enter your city.';
    if (!addr.district.trim()) e.district = 'Enter your district.';
    if (!addr.state) e.state = 'Choose your state.';
    if (!isPin(addr.pin)) e.pin = 'Enter a valid 6-digit PIN code.';
    setErrors(e);
    if (Object.keys(e).length) document.getElementById('f-' + Object.keys(e)[0])?.focus();
    return !Object.keys(e).length;
  }

  async function verify(order: CreateRes, r: RzpResult) {
    const out = await api<{ state: string }>('payment.verify', { orderId: order.orderId, accessKey: order.accessKey, ...r }, { mutating: true });
    clear();
    router.push(`/order/?id=${encodeURIComponent(order.orderId)}&k=${encodeURIComponent(order.accessKey)}${out.state !== 'paid' ? '&p=1' : ''}`);
  }

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    setBanner('');
    if (!validate() || !q) return;
    setBusy(true);
    try {
      try { localStorage.setItem(SAVED, JSON.stringify({ addr: { ...addr }, email })); } catch { /* ignore */ }
      let order = pending.current;
      if (!order) {
        order = await api<CreateRes>('order.create', {
          items, couponCode: appliedCoupon, notes, expectedTotal: q.total,
          customer: { name: addr.fullName, mobile: addr.mobile, email }, address: addr
        }, { mutating: true, requestId: requestId.current });
        pending.current = order;
      }
      if (MOCK) {
        const r = await fetch(new URL('/__dev/pay', API_URL), { method: 'POST', body: JSON.stringify({ rzpOrderId: order.razorpay.orderId, status: 'captured' }) }).then((x) => x.json()) as RzpResult;
        await verify(order, r);
        return;
      }
      await loadRazorpay();
      const o = order;
      const rzp = new window.Razorpay!({
        key: o.razorpay.keyId, order_id: o.razorpay.orderId, amount: o.razorpay.amount, currency: o.razorpay.currency,
        name: o.razorpay.name || catalog.settings.BUSINESS_NAME, description: o.razorpay.description, prefill: o.razorpay.prefill,
        theme: { color: '#1f4d3a' },
        handler: (r: RzpResult) => { verify(o, r).catch((err: Error) => { setBusy(false); setBanner(err.message); }); },
        modal: { ondismiss: () => { setBusy(false); api('payment.failed', { orderId: o.orderId, accessKey: o.accessKey, reason: 'closed payment window' }).catch(() => {}); setBanner('Payment was not completed. Your items are held for a few minutes. You can try again.'); } }
      });
      rzp.on('payment.failed', (r) => { api('payment.failed', { orderId: o.orderId, accessKey: o.accessKey, reason: r.error?.description || 'failed' }).catch(() => {}); });
      rzp.open();
    } catch (err) {
      const ex = err as ApiError;
      setBusy(false);
      if (ex.code === 'PRICE_CHANGED' || ex.code === 'CART_CHANGED') {
        if (ex.data.quote) setQ(ex.data.quote as Quote);
        requestId.current = newRequestId();
      }
      setBanner(ex.message);
      toast(ex.message, 'error');
    }
  }

  const field = (k: keyof Address, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, span = '') => (
    <div className={span}>
      <label htmlFor={'f-' + k} className="label">{label}{props.required !== false && <span className="text-red-700"> *</span>}</label>
      <input id={'f-' + k} className="input" value={addr[k]} onChange={set(k)} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? 'e-' + k : undefined} {...props} required={props.required !== false} />
      {errors[k] && <p id={'e-' + k} className="mt-1 text-sm text-red-700">{errors[k]}</p>}
    </div>
  );

  const online = q?.online.enabled;
  return (
    <div className="container-x py-8 sm:py-12">
      <h1 className="h-display text-3xl sm:text-4xl">Checkout</h1>
      {banner && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-red-800">{banner}</p>}
      {q && !online && (
        <div className="mt-4 rounded-2xl bg-beige-100 p-4 text-charcoal-700">
          <p className="font-semibold text-forest-900">Online payment is not available yet.</p>
          <p className="mt-1 text-sm">Send your cart on WhatsApp. This is an enquiry: we will confirm stock, the delivery charge and the final total before your order is placed.</p>
          <div className="mt-3"><WhatsAppOrder items={items} label="Send order enquiry on WhatsApp" className="btn-whatsapp" /></div>
        </div>
      )}
      <form onSubmit={pay} noValidate className="mt-6 grid gap-8 lg:grid-cols-[1fr_400px]">
        <div className="space-y-8">
          <fieldset className="card p-5 sm:p-6" disabled={busy}>
            <legend className="sr-only">Contact details</legend>
            <h2 className="font-display text-xl font-semibold text-forest-900">Contact details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {field('fullName', 'Full name', { autoComplete: 'name' }, 'sm:col-span-2')}
              {field('mobile', 'Mobile number', { inputMode: 'tel', autoComplete: 'tel-national', placeholder: '10-digit mobile' })}
              <div>
                <label htmlFor="f-email" className="label">Email (for order updates)</label>
                <input id="f-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-invalid={!!errors.email} />
                {errors.email && <p className="mt-1 text-sm text-red-700">{errors.email}</p>}
              </div>
            </div>
          </fieldset>
          <fieldset className="card p-5 sm:p-6" disabled={busy}>
            <legend className="sr-only">Delivery address</legend>
            <h2 className="font-display text-xl font-semibold text-forest-900">Delivery address</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {field('line1', 'House / flat / building', { autoComplete: 'address-line1' }, 'sm:col-span-2')}
              {field('line2', 'Street / area', { autoComplete: 'address-line2' }, 'sm:col-span-2')}
              {field('landmark', 'Landmark', { required: false })}
              {field('city', 'City / town', { autoComplete: 'address-level2' })}
              {field('district', 'District')}
              <div>
                <label htmlFor="f-state" className="label">State<span className="text-red-700"> *</span></label>
                <select id="f-state" className="input" value={addr.state} onChange={set('state')} aria-invalid={!!errors.state} required>
                  <option value="">Choose state</option>
                  {catalog.states.map((s) => <option key={s}>{s}</option>)}
                </select>
                {errors.state && <p className="mt-1 text-sm text-red-700">{errors.state}</p>}
              </div>
              {field('pin', 'PIN code', { inputMode: 'numeric', maxLength: 6, autoComplete: 'postal-code' })}
            </div>
            <div className="mt-4">
              <label htmlFor="f-notes" className="label">Order notes (optional)</label>
              <textarea id="f-notes" className="input min-h-20" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </fieldset>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {q ? (
            <Summary q={q}>
              <ul className="mt-4 space-y-1.5 border-t border-sage-200 pt-4 text-sm text-charcoal-700">
                {q.lines.map((l) => <li key={l.productId} className="flex justify-between gap-3"><span className={l.ok ? '' : 'text-red-700'}>{l.name} × {l.quantity}{!l.ok && ` – ${l.issue}`}</span><span>{inr2(l.lineSubtotal)}</span></li>)}
              </ul>
              <div className="mt-4 flex gap-2">
                <label htmlFor="f-coupon" className="sr-only">Coupon code</label>
                <input id="f-coupon" className="input flex-1 uppercase" placeholder="Coupon code" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
                <button type="button" className="btn-outline px-4" onClick={() => setAppliedCoupon(coupon.trim())} disabled={busy}>Apply</button>
              </div>
              {appliedCoupon && q.coupon.message && <p className={`mt-2 text-sm ${q.coupon.applied ? 'text-forest-700' : 'text-red-700'}`}>{q.coupon.message}</p>}
              {q.issues.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-700">{q.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
              {online && (
                <>
                  <button type="submit" className="btn-primary mt-5 w-full py-3.5 text-base" disabled={busy || !q.ok}>{busy ? 'Processing…' : `Pay ${inr2(q.total)} securely`}</button>
                  <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-charcoal-500"><IconShield className="h-4 w-4" /> Payments by Razorpay: UPI, cards, net banking, wallets{MOCK ? ' (LOCAL TEST MODE)' : ''}</p>
                </>
              )}
            </Summary>
          ) : <div className="card h-72 animate-pulse" />}
        </aside>
      </form>
    </div>
  );
}
