'use client';
import { useState } from 'react';
import { useCatalog } from '@/components/Providers';
import { Badge, Check, ErrorBox, Field, H1, Loading, Modal, money, Page, Pager, statusTone, Table, useAction, useAdmin, useLoad, when } from '../shared';

type Enq = { id: string; at: string; items: { productId: string; name?: string; quantity: number; unitPrice?: number }[]; subtotal: number; name: string; mobile: string; request: string; status: string; orderId: string };
const OFFLINE = ['UPI', 'Bank Transfer', 'Cash on Delivery', 'Cash', 'Other'];

export default function Enquiries() {
  const { call, go } = useAdmin();
  const [status, setStatus] = useState('Open'); const [page, setPage] = useState(1);
  const list = useLoad(() => call<Page<Enq>>('enquiries.list', { status, page, pageSize: 50 }), [status, page]);
  const [open, setOpen] = useState<Enq | null>(null);
  const [manual, setManual] = useState(false);
  return (
    <div>
      <H1 actions={<button className="btn-primary px-4 py-2 text-sm" onClick={() => setManual(true)}>New WhatsApp / phone order</button>}>WhatsApp enquiries</H1>
      <p className="mb-4 max-w-3xl text-sm text-charcoal-700">An enquiry is not an order. Stock is only reserved and deducted after you confirm it here, once you have agreed the items, delivery charge and payment with the customer.</p>
      <div className="mb-4 flex gap-2">{['Open', 'Confirmed', 'Closed', ''].map((s) => <button key={s} className={s === status ? 'btn-primary px-4 py-1.5 text-sm' : 'btn-outline px-4 py-1.5 text-sm'} onClick={() => { setStatus(s); setPage(1); }}>{s || 'All'}</button>)}</div>
      <ErrorBox text={list.error} />
      {!list.data ? <Loading /> : <>
        <Table rows={list.data.rows} onRow={(r) => (r.orderId ? go('orders', r.orderId) : setOpen(r))} empty="No enquiries." cols={[
          { key: 'id', label: 'Ref', render: (r) => <span className="font-mono">{r.id}</span> }, { key: 'at', label: 'When', render: (r) => when(r.at) },
          { key: 'name', label: 'Customer', render: (r) => <>{r.name || '—'}<br /><span className="text-xs text-charcoal-500">{r.mobile}</span></> },
          { key: 'items', label: 'Items', render: (r) => r.items.map((i) => `${i.name || i.productId} × ${i.quantity}`).join(', ') },
          { key: 'subtotal', label: 'Items total', render: (r) => money(r.subtotal) },
          { key: 'status', label: 'Status', render: (r) => <><Badge tone={statusTone(r.status)}>{r.status}</Badge>{r.orderId && <span className="block font-mono text-xs">{r.orderId}</span>}</> }
        ]} />
        <Pager page={list.data.page} total={list.data.total} pageSize={list.data.pageSize} onPage={setPage} />
      </>}
      {(open || manual) && <ConfirmModal enq={open} onClose={() => { setOpen(null); setManual(false); }} onDone={(orderId) => { setOpen(null); setManual(false); list.reload(); if (orderId) go('orders', orderId); }} />}
    </div>
  );
}

function ConfirmModal({ enq, onClose, onDone }: { enq: Enq | null; onClose: () => void; onDone: (orderId?: string) => void }) {
  const { call } = useAdmin();
  const { catalog } = useCatalog();
  const products = useLoad(() => call<Page<{ id: string; name: string; packageSize: string; status: string; price: number | ''; available: number }>>('products.list', { status: 'Active', pageSize: 500 }), []);
  const { busy, run } = useAction();
  const [items, setItems] = useState(enq ? enq.items.map((i) => ({ productId: i.productId, quantity: i.quantity })) : [{ productId: '', quantity: 1 }]);
  const [c, setC] = useState({ name: enq?.name || '', mobile: enq?.mobile || '', email: '' });
  const [a, setA] = useState({ fullName: enq?.name || '', mobile: enq?.mobile || '', line1: '', line2: '', landmark: '', city: '', district: '', state: '', pin: '' });
  const [pay, setPay] = useState({ paymentMethod: 'UPI', paid: false, paymentReference: '', shippingCharge: '', couponCode: '', notes: enq?.request || '' });
  const [closeReason, setCloseReason] = useState('');
  const opts = products.data?.rows || [];

  const confirm = () => run(async () => {
    const r = await call<{ orderId: string }>('enquiries.confirm', { enquiryId: enq?.id, items: items.filter((i) => i.productId), customer: c, address: { ...a, fullName: a.fullName || c.name, mobile: a.mobile || c.mobile }, ...pay }, true);
    onDone(r.orderId);
  }, 'Order created and stock deducted.');
  const close = () => run(async () => { await call('enquiries.close', { enquiryId: enq!.id, reason: closeReason }, true); onDone(); }, 'Enquiry closed.');

  return (
    <Modal title={enq ? `Confirm enquiry ${enq.id}` : 'New WhatsApp / phone order'} onClose={onClose} wide>
      {enq?.request && <p className="mb-3 rounded-xl bg-sage-50 p-3 text-sm"><b>Customer request:</b> {enq.request}</p>}
      <p className="label">Items (prices are taken from the current catalogue)</p>
      {items.map((it, i) => (
        <div key={i} className="mb-2 flex gap-2">
          <select className="input" value={it.productId} onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, productId: e.target.value } : x))} aria-label="Product">
            <option value="">Choose product…</option>{opts.map((p) => <option key={p.id} value={p.id}>{p.name} {p.packageSize} · {p.price === '' ? 'no price' : money(p.price as number)} · {p.available} available</option>)}
          </select>
          <input type="number" min={1} className="input w-24" value={it.quantity} onChange={(e) => setItems(items.map((x, j) => j === i ? { ...x, quantity: Number(e.target.value) } : x))} aria-label="Quantity" />
          <button className="px-2 text-red-700" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Remove line">×</button>
        </div>
      ))}
      <button className="text-sm font-semibold text-forest-700 underline" onClick={() => setItems([...items, { productId: '', quantity: 1 }])}>+ Add item</button>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Field label="Customer name" required value={c.name} onChange={(v) => setC({ ...c, name: v })} />
        <Field label="Mobile" required value={c.mobile} onChange={(v) => setC({ ...c, mobile: v })} />
        <Field label="Email" value={c.email} onChange={(v) => setC({ ...c, email: v })} />
        <Field label="House / building" required value={a.line1} onChange={(v) => setA({ ...a, line1: v })} />
        <Field label="Street / area" required value={a.line2} onChange={(v) => setA({ ...a, line2: v })} />
        <Field label="Landmark" value={a.landmark} onChange={(v) => setA({ ...a, landmark: v })} />
        <Field label="City" required value={a.city} onChange={(v) => setA({ ...a, city: v })} />
        <Field label="District" required value={a.district} onChange={(v) => setA({ ...a, district: v })} />
        <Field label="State" required value={a.state} onChange={(v) => setA({ ...a, state: v })} options={['', ...catalog.states]} />
        <Field label="PIN code" required value={a.pin} onChange={(v) => setA({ ...a, pin: v })} />
        <Field label="Delivery charge (₹)" type="number" value={pay.shippingCharge} onChange={(v) => setPay({ ...pay, shippingCharge: v })} hint="Blank = the standard rule." />
        <Field label="Coupon" value={pay.couponCode} onChange={(v) => setPay({ ...pay, couponCode: v.toUpperCase() })} />
        <Field label="Payment method" value={pay.paymentMethod} onChange={(v) => setPay({ ...pay, paymentMethod: v })} options={OFFLINE} />
        <Field label="Payment reference" value={pay.paymentReference} onChange={(v) => setPay({ ...pay, paymentReference: v })} />
        <div className="flex items-end pb-2"><Check label="Payment already received" checked={pay.paid} onChange={(v) => setPay({ ...pay, paid: v })} /></div>
        <Field label="Notes" value={pay.notes} onChange={(v) => setPay({ ...pay, notes: v })} className="sm:col-span-3" />
      </div>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-sage-200 pt-4">
        {enq ? <div className="flex gap-2"><input className="input" placeholder="Reason for closing" value={closeReason} onChange={(e) => setCloseReason(e.target.value)} aria-label="Reason for closing" /><button className="btn-outline px-4 text-red-700" disabled={busy} onClick={close}>Close without order</button></div> : <span />}
        <button className="btn-primary px-5 py-2.5" disabled={busy} onClick={confirm}>Confirm order</button>
      </div>
    </Modal>
  );
}
