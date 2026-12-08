'use client';
import { useState } from 'react';
import { Badge, ErrorBox, H1, Loading, money, Page, Pager, statusTone, Table, useAction, useAdmin, useLoad, when } from '../shared';

type Pay = { id: string; orderId: string; gateway: string; gatewayOrderId: string; gatewayPaymentId: string; amount: number; status: string; signatureVerified: boolean; reference: string; date: string; method: string; refundAmount: number; notes: string; createdAt: string };

export default function Payments() {
  const { call, go } = useAdmin();
  const [status, setStatus] = useState(''); const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  const list = useLoad(() => call<Page<Pay>>('payments.list', { status, q, page, pageSize: 50 }), [status, q, page]);
  const { busy, run } = useAction();
  return (
    <div>
      <H1 actions={<button className="btn-outline px-4 py-2 text-sm" disabled={busy} onClick={() => run(async () => { await call('payments.reconcile', {}, true); list.reload(); }, 'Checked pending payments with Razorpay and released expired holds.')}>Check pending payments now</button>}>Payments</H1>
      <p className="mb-4 max-w-3xl text-sm text-charcoal-700">This check also runs automatically every 10 minutes. Refunds are recorded from the order (Orders → open the order → Refund).</p>
      <div className="mb-4 flex flex-wrap gap-2">
        <input className="input max-w-xs" placeholder="Order ID or Razorpay ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search payments" />
        <select className="input w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Payment status">{['', 'Created', 'Pending', 'Paid', 'Failed', 'Expired', 'Refunded', 'Partially Refunded'].map((s) => <option key={s} value={s}>{s || 'All'}</option>)}</select>
      </div>
      <ErrorBox text={list.error} />
      {!list.data ? <Loading /> : <>
        <Table rows={list.data.rows} onRow={(r) => go('orders', r.orderId)} cols={[
          { key: 'createdAt', label: 'Created', render: (r) => when(r.createdAt) },
          { key: 'orderId', label: 'Order', render: (r) => <span className="font-mono">{r.orderId}</span> },
          { key: 'gateway', label: 'Gateway', render: (r) => <>{r.gateway}<br /><span className="text-xs text-charcoal-500">{r.method}</span></> },
          { key: 'gatewayPaymentId', label: 'Payment ID / ref', render: (r) => <span className="text-xs">{r.gatewayPaymentId || r.reference || r.gatewayOrderId}</span> },
          { key: 'amount', label: 'Amount', render: (r) => <>{money(r.amount)}{r.refundAmount ? <span className="block text-xs text-red-700">refunded {money(r.refundAmount)}</span> : null}</> },
          { key: 'status', label: 'Status', render: (r) => <><Badge tone={statusTone(r.status)}>{r.status}</Badge>{r.signatureVerified && <span className="block text-xs text-forest-700">signature ✓</span>}</> },
          { key: 'notes', label: 'Notes', render: (r) => <span className="text-xs text-charcoal-500">{r.notes}</span> }
        ]} />
        <Pager page={list.data.page} total={list.data.total} pageSize={list.data.pageSize} onPage={setPage} />
      </>}
    </div>
  );
}
