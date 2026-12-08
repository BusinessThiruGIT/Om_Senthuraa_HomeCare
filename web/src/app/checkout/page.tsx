'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { preload } from 'react-dom';
import { api, API_URL, ApiError, newRequestId } from '@/lib/api';
import { inr2, isEmail, isMobile, isPin } from '@/lib/format';
import type { Address, Quote } from '@/lib/types';
import { useCart, useCatalog, useToast } from '@/components/Providers';
import Summary from '@/components/Summary';
import WhatsAppOrder from '@/components/WhatsAppOrder';
import ProductImage from '@/components/ProductImage';
import { IconCart, IconCheck, IconShield } from '@/components/Icons';

type CreateRes = { orderId: string; accessKey: string; total: number; expiresAt: string;
  razorpay: { keyId: string; orderId: string; amount: number; currency: string; name: string; description: string; prefill: Record<string, string> } };
type RzpResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };

declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: { error?: { description?: string } }) => void) => void } } }

const MOCK = process.env.NEXT_PUBLIC_DEV_MOCK_PAY === '1';
const RZP_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
const SAVED = 'oms_checkout_v1';
const blank: Address = { fullName: '', mobile: '', line1: '', line2: '', landmark: '', city: '', district: '', state: '', pin: '' };

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = RZP_SRC;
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

  // Fetch the payment script while the customer fills the form, so "Pay" opens without a wait.
  useEffect(() => { if (q?.online.enabled && !MOCK) preload(RZP_SRC, { as: 'script' }); }, [q?.online.enabled]);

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
  const count = items.reduce((a, i) => a + i.quantity, 0);
  const imgOf = (id: string) => catalog.products.find((p) => p.id === id)?.images[0];
  const stepper = (
    <ol className="flex items-center gap-2 text-[13px] font-semibold" aria-label="Checkout steps">
      {['Cart', 'Details', 'Payment'].map((t, i) => (
        <li key={t} className="flex items-center gap-2">
          {i > 0 && <span className="h-px w-5 bg-beige-300 sm:w-8" aria-hidden />}
          <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${i === 0 ? 'bg-forest-800 text-white' : i === 1 ? 'bg-gold-500 text-forest-950' : 'bg-white text-charcoal-500 ring-1 ring-beige-300'}`}>{i === 0 ? <IconCheck className="h-3.5 w-3.5" /> : i + 1}</span>
          {i === 0 ? <Link href="/cart/" className="text-forest-800 hover:underline">{t}</Link> : <span className={i === 1 ? 'text-forest-900' : 'text-charcoal-500'} aria-current={i === 1 ? 'step' : undefined}>{t}</span>}
        </li>
      ))}
    </ol>
  );
  const heading = (n: number, t: string) => (
    <h2 className="flex items-center gap-3 font-display text-xl font-semibold text-forest-900"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-sage-100 font-sans text-sm font-bold text-forest-800">{n}</span>{t}</h2>
  );
  const lineList = q && (
    <ul className="space-y-1">
      {q.lines.map((l) => (
        <li key={l.productId} className="flex items-center gap-3.5 py-2">
          <div className="relative shrink-0">
            <div className="aspect-[4/5] w-14 overflow-hidden rounded-[10px] bg-beige-100"><ProductImage refStr={l.image || imgOf(l.productId)} alt="" sizes="56px" /></div>
            <span className="absolute -right-2 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-forest-800 px-1 text-[11px] font-bold text-white">{l.quantity}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className={`truncate text-[15px] font-semibold ${l.ok ? 'text-forest-900' : 'text-red-700'}`}>{l.name}</p>
            {(l.packageSize || !l.ok) && <p className={`text-[13px] ${l.ok ? 'text-charcoal-500' : 'text-red-700'}`}>{l.ok ? l.packageSize : l.issue}</p>}
          </div>
          <span className="font-semibold text-forest-900">{inr2(l.lineSubtotal)}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="bg-beige-100/60">
      <div className="container-x pb-36 pt-7 sm:pt-9 lg:pb-20">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="h-display text-[30px] sm:text-[40px]">Checkout</h1>
          <div className="hidden sm:block">{stepper}</div>
        </div>
        {banner && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-red-800">{banner}</p>}
        {q && !online && (
          <div className="mt-4 rounded-[18px] bg-white p-5 text-charcoal-700 ring-1 ring-beige-200">
            <p className="font-semibold text-forest-900">Online payment is not available yet.</p>
            <p className="mt-1 text-sm">Send your cart on WhatsApp. This is an enquiry: we will confirm stock, the delivery charge and the final total before your order is placed.</p>
            <div className="mt-3"><WhatsAppOrder items={items} label="Send order enquiry on WhatsApp" className="btn-whatsapp" /></div>
          </div>
        )}

        {/* Mobile: collapsible order summary */}
        {q && (
          <details className="card mt-5 lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-semibold text-forest-900">
              <span className="flex items-center gap-2"><IconCart className="h-[18px] w-[18px]" /> Order summary · {count} item{count === 1 ? '' : 's'}</span><span>{inr2(q.total)}</span>
            </summary>
            <div className="border-t border-beige-200 px-4 pb-4 pt-2">{lineList}</div>
          </details>
        )}

        <form id="checkout-form" onSubmit={pay} noValidate className="mt-5 grid gap-6 lg:mt-7 lg:grid-cols-[1fr_440px] lg:gap-10">
          <div className="space-y-5 sm:space-y-6">
            <fieldset className="card p-5 sm:p-7" disabled={busy}>
              <legend className="sr-only">Contact details</legend>
              {heading(1, 'Contact details')}
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {field('fullName', 'Full name', { autoComplete: 'name' }, 'sm:col-span-2')}
                {field('mobile', 'Mobile number', { inputMode: 'tel', autoComplete: 'tel-national', placeholder: '10-digit mobile' })}
                <div>
                  <label htmlFor="f-email" className="label">Email (for order updates)</label>
                  <input id="f-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-invalid={!!errors.email} />
                  {errors.email && <p className="mt-1 text-sm text-red-700">{errors.email}</p>}
                </div>
              </div>
            </fieldset>
            <fieldset className="card p-5 sm:p-7" disabled={busy}>
              <legend className="sr-only">Delivery address</legend>
              {heading(2, 'Delivery address')}
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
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
            {online && (
              <div className="card p-5 sm:p-7">
                {heading(3, 'Payment')}
                <p className="mt-3 flex items-start gap-3 rounded-[14px] bg-sage-100 p-4 text-sm text-forest-800"><IconShield className="h-5 w-5 shrink-0" />You will pay securely in the Razorpay window: UPI, cards, net banking or wallets.{MOCK ? ' (LOCAL TEST MODE)' : ''}</p>
              </div>
            )}
          </div>

          <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
            {q ? (<>
              <div className="card hidden px-6 py-4 lg:block">{lineList}</div>
              <Summary q={q}>
                <div className="mt-4 flex gap-2">
                  <label htmlFor="f-coupon" className="sr-only">Coupon code</label>
                  <input id="f-coupon" className="input flex-1 uppercase" placeholder="Coupon code" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
                  <button type="button" className="btn-outline px-4" onClick={() => setAppliedCoupon(coupon.trim())} disabled={busy}>Apply</button>
                </div>
                {appliedCoupon && q.coupon.message && <p className={`mt-2 text-sm ${q.coupon.applied ? 'text-forest-700' : 'text-red-700'}`}>{q.coupon.message}</p>}
                {q.issues.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-700">{q.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
                {online && (
                  <div className="hidden lg:block">
                    <button type="submit" className="btn-primary mt-5 w-full py-4 text-base" disabled={busy || !q.ok}><IconShield className="h-[18px] w-[18px]" />{busy ? 'Processing…' : `Pay ${inr2(q.total)} securely`}</button>
                    <p className="mt-3 text-center text-xs leading-relaxed text-charcoal-500">By placing this order you agree to our <Link href="/policies/terms/" className="underline">Terms</Link>, <Link href="/policies/shipping/" className="underline">Shipping</Link> and <Link href="/policies/returns/" className="underline">Return</Link> policies.</p>
                  </div>
                )}
              </Summary>
            </>) : <div className="card h-72 animate-pulse" />}
          </aside>
        </form>
      </div>

      {/* Mobile sticky pay bar */}
      {q && online && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-beige-200 bg-white/95 px-4 py-3 shadow-[0_-6px_20px_rgba(20,53,40,0.08)] backdrop-blur lg:hidden">
          <div className="flex items-center justify-between text-[13px]"><span className="text-charcoal-500">Total incl. delivery</span><b className="text-[17px] text-forest-900">{inr2(q.total)}</b></div>
          <button type="submit" form="checkout-form" className="btn-primary mt-2.5 w-full py-3.5" disabled={busy || !q.ok}><IconShield className="h-[18px] w-[18px]" />{busy ? 'Processing…' : 'Pay securely'}</button>
        </div>
      )}
    </div>
  );
}
