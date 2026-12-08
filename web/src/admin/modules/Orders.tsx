'use client';
import { useState } from 'react';
import type { OrderView } from '@/lib/types';
import { Badge, Check, downloadCsv, ErrorBox, Field, H1, Loading, Modal, money, Page, Pager, statusTone, Table, useAction, useAdmin, useLoad, when } from '../shared';

type Summary = { orderId: string; date: string; customer: string; mobile: string; source: string; total: number; paymentMethod: string; paymentStatus: string; status: string };
type Pay = { id: string; gateway: string; gatewayOrderId: string; gatewayPaymentId: string; amount: number; status: string; signatureVerified: boolean; reference: string; date: string; method: string; refundAmount: number; refundReference: string; notes: string };
type Ship = { courier: string; shipmentId: string; trackingNumber: string; trackingUrl: string; status: string; dispatchDate: string; deliveryDate: string; notes: string };
type Full = OrderView & { customerId: string; adminNotes: string; stockDeducted: boolean; enquiryId: string; payments: Pay[]; shippingRecord: Ship | null; allowedStatuses: string[] };

const ORDER_STATUSES = ['', 'Order Placed', 'Payment Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Refunded', 'On Hold'];
const PAY_STATUSES = ['', 'Pending', 'Paid', 'Failed', 'Expired', 'Refunded', 'Partially Refunded'];
const SHIP_STATUSES = ['Pending', 'Packed', 'Shipped', 'In Transit', 'Out for Delivery', 'Delivered', 'Returned', 'Cancelled'];
const OFFLINE = ['UPI', 'Bank Transfer', 'Cash on Delivery', 'Cash', 'Other'];

export default function Orders({ arg }: { arg?: string }) {
  const { call } = useAdmin();
  const [f, setF] = useState({ q: '', status: '', paymentStatus: '', source: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(arg && /^OS\d+$/.test(arg) ? arg : null);
  const list = useLoad(() => call<Page<Summary>>('orders.list', { ...f, page, pageSize: 50 }), [JSON.stringify(f), page]);
  const { busy, run } = useAction();
  const setFilter = (k: keyof typeof f) => (v: string) => { setF({ ...f, [k]: v }); setPage(1); };

  return (
    <div>
      <H1 actions={<button className="btn-outline px-4 py-2 text-sm" disabled={busy} onClick={() => run(async () => { const r = await call<{ filename: string; csv: string }>('orders.csv', f); downloadCsv(r.filename, r.csv); })}>Export CSV</button>}>Orders</H1>
      <div className="mb-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <input className="input" placeholder="Order ID, name, mobile" value={f.q} onChange={(e) => setFilter('q')(e.target.value)} aria-label="Search orders" />
        <select className="input" value={f.status} onChange={(e) => setFilter('status')(e.target.value)} aria-label="Order status">{ORDER_STATUSES.map((s) => <option key={s} value={s}>{s || 'All statuses'}</option>)}</select>
        <select className="input" value={f.paymentStatus} onChange={(e) => setFilter('paymentStatus')(e.target.value)} aria-label="Payment status">{PAY_STATUSES.map((s) => <option key={s} value={s}>{s || 'All payments'}</option>)}</select>
        <select className="input" value={f.source} onChange={(e) => setFilter('source')(e.target.value)} aria-label="Source"><option value="">All sources</option><option>Website</option><option>WhatsApp</option></select>
        <input type="date" className="input" value={f.from} onChange={(e) => setFilter('from')(e.target.value)} aria-label="From date" />
        <input type="date" className="input" value={f.to} onChange={(e) => setFilter('to')(e.target.value)} aria-label="To date" />
      </div>
      <ErrorBox text={list.error} />
      {!list.data ? <Loading /> : <>
        <Table rows={list.data.rows} onRow={(r) => setOpen(r.orderId)} empty="No orders match." cols={[
          { key: 'orderId', label: 'Order', render: (r) => <span className="font-mono">{r.orderId}</span> },
          { key: 'date', label: 'Date', render: (r) => when(r.date) },
          { key: 'customer', label: 'Customer', render: (r) => <>{r.customer}<br /><span className="text-xs text-charcoal-500">{r.mobile}</span></> },
          { key: 'source', label: 'Source' },
          { key: 'total', label: 'Total', render: (r) => money(r.total) },
          { key: 'paymentStatus', label: 'Payment', render: (r) => <><Badge tone={statusTone(r.paymentStatus)}>{r.paymentStatus}</Badge><br /><span className="text-xs text-charcoal-500">{r.paymentMethod}</span></> },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }
        ]} />
        <Pager page={list.data.page} total={list.data.total} pageSize={list.data.pageSize} onPage={setPage} />
      </>}
      {open && <OrderModal id={open} onClose={() => setOpen(null)} onChanged={list.reload} />}
    </div>
  );
}

function OrderModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { call, can } = useAdmin();
  const o = useLoad(() => call<Full>('orders.get', { orderId: id }), [id]);
  const { busy, run } = useAction();
  const [statusTo, setStatusTo] = useState(''); const [statusNote, setStatusNote] = useState('');
  const [note, setNote] = useState('');
  const [panel, setPanel] = useState<'' | 'ship' | 'shiprocket' | 'refund' | 'paid'>('');
  const [ship, setShip] = useState<Ship>({ courier: '', shipmentId: '', trackingNumber: '', trackingUrl: '', status: 'Shipped', dispatchDate: '', deliveryDate: '', notes: '' });
  const [sr, setSr] = useState({ weightKg: '', lengthCm: '', breadthCm: '', heightCm: '', pickupLocation: '' });
  const [refund, setRefund] = useState({ amount: '', reason: '', reference: '', viaGateway: true, restock: false });
  const [paid, setPaid] = useState({ method: 'UPI', reference: '' });

  const done = async (fn: () => Promise<unknown>, msg: string) => { if (await run(async () => { await fn(); return true; }, msg)) { setPanel(''); o.reload(); onChanged(); } };
  if (o.error) return <Modal title={id} onClose={onClose}><ErrorBox text={o.error} /></Modal>;
  if (!o.data) return <Modal title={id} onClose={onClose}><Loading /></Modal>;
  const d = o.data;
  const paidPay = d.payments.find((p) => p.status === 'Paid' || p.status === 'Partially Refunded');

  return (
    <Modal title={`Order ${d.orderId}`} onClose={onClose} wide>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={statusTone(d.status)}>{d.status}</Badge><Badge tone={statusTone(d.paymentStatus)}>Payment: {d.paymentStatus}</Badge>
        <span className="text-charcoal-500">{when(d.date)} · {d.source} · {d.paymentMethod}{d.enquiryId && ` · from ${d.enquiryId}`} · stock {d.stockDeducted ? 'deducted' : 'not deducted'}</span>
      </div>
      {d.status === 'On Hold' && <p className="mt-3 rounded-xl bg-gold-500/15 px-3 py-2 text-sm text-[#7a5518]">On hold: payment was received but stock or amount needs checking. Read the admin notes, then either fulfil (move to Processing) or refund.</p>}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-sage-200 p-4 text-sm">
          <p className="font-semibold">{d.customer.name} · {d.customer.mobile}{d.customer.email && ` · ${d.customer.email}`}</p>
          <p className="mt-1 text-charcoal-700">{[d.address.line1, d.address.line2, d.address.landmark, d.address.city, d.address.district, d.address.state, d.address.pin].filter(Boolean).join(', ')}</p>
          {d.notes && <p className="mt-2"><b>Customer note:</b> {d.notes}</p>}
        </div>
        <div className="rounded-xl border border-sage-200 p-4 text-sm">
          {d.items.map((it, i) => <p key={i} className="flex justify-between gap-2"><span>{it.name} {it.packageSize} × {it.quantity}</span><span>{money(it.lineTotal)}</span></p>)}
          <p className="mt-2 flex justify-between border-t border-sage-200 pt-2"><span>Discount / delivery / GST</span><span>−{money(d.discount)} / {money(d.shipping)} / {money(d.tax)}{d.pricesIncludeTax ? ' incl.' : ''}</span></p>
          <p className="flex justify-between font-semibold"><span>Total</span><span>{money(d.total)}</span></p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-xl bg-sage-50 p-4">
          <p className="label">Change status</p>
          {d.allowedStatuses.length ? <>
            <div className="flex gap-2"><select className="input" value={statusTo} onChange={(e) => setStatusTo(e.target.value)} aria-label="New status"><option value="">Choose…</option>{d.allowedStatuses.map((s) => <option key={s}>{s}</option>)}</select>
              <button className="btn-primary px-4" disabled={busy || !statusTo} onClick={() => done(async () => { await call('orders.updateStatus', { orderId: d.orderId, status: statusTo, note: statusNote }, true); setStatusTo(''); setStatusNote(''); }, `Status changed to ${statusTo}.`)}>Update</button></div>
            <input className="input mt-2" placeholder="Note (optional, saved to the order)" value={statusNote} onChange={(e) => setStatusNote(e.target.value)} />
            {statusTo === 'Cancelled' && <p className="mt-1 text-xs text-charcoal-500">Cancelling returns deducted stock automatically. Record any refund under Payments → Refund.</p>}
          </> : <p className="text-sm text-charcoal-500">No further status changes are possible.</p>}
        </div>
        <div className="rounded-xl bg-sage-50 p-4">
          <p className="label">Internal note</p>
          <div className="flex gap-2"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Internal note" /><button className="btn-outline px-4" disabled={busy || !note.trim()} onClick={() => done(async () => { await call('orders.note', { orderId: d.orderId, note }, true); setNote(''); }, 'Note added.')}>Add</button></div>
          {d.adminNotes && <pre className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap text-xs text-charcoal-700">{d.adminNotes}</pre>}
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-sage-200 p-4 text-sm">
        <p className="font-semibold text-forest-900">Shipping</p>
        {d.shippingRecord ? <p className="mt-1">{d.shippingRecord.courier} · {d.shippingRecord.status}{d.shippingRecord.trackingNumber && ` · ${d.shippingRecord.trackingNumber}`}{d.shippingRecord.dispatchDate && ` · dispatched ${d.shippingRecord.dispatchDate}`}</p> : <p className="mt-1 text-charcoal-500">Not shipped yet.</p>}
        {can('shipping') && <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn-outline px-3 py-1.5" onClick={() => { setShip(d.shippingRecord || ship); setPanel('ship'); }}>{d.shippingRecord ? 'Update shipment' : 'Add shipment (manual)'}</button>
          <button className="btn-outline px-3 py-1.5" onClick={() => setPanel('shiprocket')}>Create in Shiprocket</button>
        </div>}
      </div>

      <div className="mt-4 rounded-xl border border-sage-200 p-4 text-sm">
        <p className="font-semibold text-forest-900">Payments</p>
        {d.payments.map((p) => (
          <p key={p.id} className="mt-1">{p.gateway} · {money(p.amount)} · <Badge tone={statusTone(p.status)}>{p.status}</Badge>{p.gatewayPaymentId && ` · ${p.gatewayPaymentId}`}{p.reference && ` · ref ${p.reference}`}{p.signatureVerified ? ' · signature verified' : ''}{p.refundAmount ? ` · refunded ${money(p.refundAmount)}` : ''}{p.notes && <span className="block text-xs text-charcoal-500">{p.notes}</span>}</p>
        ))}
        {can('payments') && <div className="mt-2 flex flex-wrap gap-2">
          {paidPay && <button className="btn-outline px-3 py-1.5" onClick={() => setPanel('refund')}>Refund</button>}
          {d.paymentStatus !== 'Paid' && d.status !== 'Cancelled' && d.source === 'WhatsApp' && <button className="btn-outline px-3 py-1.5" onClick={() => setPanel('paid')}>Mark paid (offline)</button>}
        </div>}
      </div>

      {panel === 'ship' && <div className="mt-4 grid gap-3 rounded-xl bg-sage-50 p-4 sm:grid-cols-2">
        <Field label="Courier" required value={ship.courier} onChange={(v) => setShip({ ...ship, courier: v })} />
        <Field label="Status" value={ship.status} onChange={(v) => setShip({ ...ship, status: v })} options={SHIP_STATUSES} />
        <Field label="Tracking number" value={ship.trackingNumber} onChange={(v) => setShip({ ...ship, trackingNumber: v })} />
        <Field label="Tracking URL" value={ship.trackingUrl} onChange={(v) => setShip({ ...ship, trackingUrl: v })} placeholder="https://" />
        <Field label="Shipment ID" value={ship.shipmentId} onChange={(v) => setShip({ ...ship, shipmentId: v })} />
        <Field label="Dispatch date" type="date" value={ship.dispatchDate} onChange={(v) => setShip({ ...ship, dispatchDate: v })} />
        <Field label="Delivery date" type="date" value={ship.deliveryDate} onChange={(v) => setShip({ ...ship, deliveryDate: v })} />
        <Field label="Notes" value={ship.notes} onChange={(v) => setShip({ ...ship, notes: v })} />
        <div className="sm:col-span-2 flex justify-end"><button className="btn-primary px-5 py-2" disabled={busy} onClick={() => done(() => call('shipping.save', { orderId: d.orderId, ...ship }, true), 'Shipment saved.')}>Save shipment</button></div>
      </div>}
      {panel === 'shiprocket' && <div className="mt-4 grid gap-3 rounded-xl bg-sage-50 p-4 sm:grid-cols-3">
        <p className="text-xs text-charcoal-500 sm:col-span-3">Needs Shiprocket credentials in Script Properties. Enter the packed parcel size; confirm your courier accepts liquids before shipping oils, gels or shampoo.</p>
        <Field label="Weight (kg)" type="number" value={sr.weightKg} onChange={(v) => setSr({ ...sr, weightKg: v })} />
        <Field label="Length (cm)" type="number" value={sr.lengthCm} onChange={(v) => setSr({ ...sr, lengthCm: v })} />
        <Field label="Breadth (cm)" type="number" value={sr.breadthCm} onChange={(v) => setSr({ ...sr, breadthCm: v })} />
        <Field label="Height (cm)" type="number" value={sr.heightCm} onChange={(v) => setSr({ ...sr, heightCm: v })} />
        <Field label="Pickup location name" value={sr.pickupLocation} onChange={(v) => setSr({ ...sr, pickupLocation: v })} className="sm:col-span-2" />
        <div className="sm:col-span-3 flex justify-end"><button className="btn-primary px-5 py-2" disabled={busy} onClick={() => done(() => call('shipping.shiprocket', { orderId: d.orderId, ...sr }, true), 'Shipment created in Shiprocket.')}>Create shipment</button></div>
      </div>}
      {panel === 'refund' && paidPay && <div className="mt-4 grid gap-3 rounded-xl bg-sage-50 p-4 sm:grid-cols-2">
        <Field label={`Amount (paid ${money(paidPay.amount)}${paidPay.refundAmount ? `, already refunded ${money(paidPay.refundAmount)}` : ''})`} type="number" value={refund.amount} onChange={(v) => setRefund({ ...refund, amount: v })} required />
        <Field label="Reason" value={refund.reason} onChange={(v) => setRefund({ ...refund, reason: v })} required />
        {paidPay.gateway === 'Razorpay' && <Check label="Refund through Razorpay now" checked={refund.viaGateway} onChange={(v) => setRefund({ ...refund, viaGateway: v })} />}
        {(!refund.viaGateway || paidPay.gateway !== 'Razorpay') && <Field label="Refund reference (UPI / bank)" value={refund.reference} onChange={(v) => setRefund({ ...refund, reference: v })} />}
        <Check label="Return items to stock" checked={refund.restock} onChange={(v) => setRefund({ ...refund, restock: v })} />
        <div className="sm:col-span-2 flex justify-end"><button className="btn-primary bg-red-700 px-5 py-2 hover:bg-red-800" disabled={busy} onClick={() => { if (confirm(`Refund ${money(Number(refund.amount))} for ${d.orderId}? This cannot be undone.`)) done(() => call('payments.refund', { orderId: d.orderId, ...refund, viaGateway: paidPay.gateway === 'Razorpay' && refund.viaGateway }, true), 'Refund recorded.'); }}>Record refund</button></div>
      </div>}
      {panel === 'paid' && <div className="mt-4 grid gap-3 rounded-xl bg-sage-50 p-4 sm:grid-cols-2">
        <Field label="Method" value={paid.method} onChange={(v) => setPaid({ ...paid, method: v })} options={OFFLINE} />
        <Field label="Payment reference" value={paid.reference} onChange={(v) => setPaid({ ...paid, reference: v })} hint="UPI transaction ID or bank reference. Not needed for cash." />
        <div className="sm:col-span-2 flex justify-end"><button className="btn-primary px-5 py-2" disabled={busy} onClick={() => done(() => call('payments.markPaid', { orderId: d.orderId, ...paid }, true), 'Marked as paid.')}>Confirm payment received</button></div>
      </div>}
    </Modal>
  );
}
