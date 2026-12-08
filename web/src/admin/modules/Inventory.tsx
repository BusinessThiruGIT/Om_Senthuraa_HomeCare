'use client';
import { useState } from 'react';
import { Badge, ErrorBox, Field, H1, Loading, Modal, money, Page, Pager, statusTone, Table, useAction, useAdmin, useLoad, when } from '../shared';

type Row = { id: string; sku: string; name: string; category: string; status: string; stock: number; reserved: number; available: number; threshold: number; state: string; value: number };
type Log = { id: string; product: string; type: string; quantity: number; previous: number; current: number; orderId: string; reason: string; at: string; by: string };
const TYPES = ['ADJUST_IN', 'ADJUST_OUT', 'DAMAGE', 'RETURN'];
const TYPE_LABEL: Record<string, string> = { ADJUST_IN: 'Add stock (received / correction up)', ADJUST_OUT: 'Remove stock (correction down)', DAMAGE: 'Damaged / expired', RETURN: 'Customer return (back to stock)' };

export default function Inventory() {
  const { call } = useAdmin();
  const [tab, setTab] = useState<'stock' | 'log'>('stock');
  const [q, setQ] = useState(''); const [state, setState] = useState('');
  const [adj, setAdj] = useState<Row | null>(null);
  const [form, setForm] = useState({ type: 'ADJUST_IN', quantity: '', reason: '' });
  const [page, setPage] = useState(1);
  const list = useLoad(() => call<Row[]>('inventory.list', { q, state }), [q, state]);
  const log = useLoad(() => (tab === 'log' ? call<Page<Log>>('inventory.log', { page, pageSize: 100 }) : Promise.resolve(null)), [tab, page]);
  const { busy, run } = useAction();

  const submit = async () => {
    const r = await run(() => call('inventory.adjust', { productId: adj!.id, ...form }, true), 'Stock updated and logged.');
    if (r) { setAdj(null); list.reload(); }
  };

  return (
    <div>
      <H1>Inventory</H1>
      <div className="mb-4 flex gap-2">{(['stock', 'log'] as const).map((t) => <button key={t} className={t === tab ? 'btn-primary px-4 py-1.5 text-sm' : 'btn-outline px-4 py-1.5 text-sm'} onClick={() => setTab(t)}>{t === 'stock' ? 'Stock levels' : 'Movement log'}</button>)}</div>
      {tab === 'stock' ? (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <input className="input max-w-xs" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search stock" />
            <select className="input w-auto" value={state} onChange={(e) => setState(e.target.value)} aria-label="Stock state"><option value="">All</option><option value="low">Low</option><option value="out">Out of stock</option><option value="in">In stock</option></select>
          </div>
          <ErrorBox text={list.error} />
          {!list.data ? <Loading /> : <Table rows={list.data} onRow={(r) => { setAdj(r); setForm({ type: 'ADJUST_IN', quantity: '', reason: '' }); }} cols={[
            { key: 'name', label: 'Product', render: (r) => <><p className="font-medium">{r.name}</p><p className="text-xs text-charcoal-500">{r.id}{r.sku && ` · ${r.sku}`} · {r.category}</p></> },
            { key: 'status', label: 'Status' },
            { key: 'stock', label: 'In stock' }, { key: 'reserved', label: 'Held for checkout' }, { key: 'available', label: 'Available' },
            { key: 'threshold', label: 'Alert at' },
            { key: 'state', label: 'State', render: (r) => <Badge tone={statusTone(r.state)}>{r.state === 'in' ? 'OK' : r.state === 'low' ? 'Low' : 'Out'}</Badge> },
            { key: 'value', label: 'Value', render: (r) => money(r.value) }
          ]} />}
          <p className="mt-2 text-xs text-charcoal-500">Click a product to add or remove stock. Sales, cancellations and refunds update stock automatically.</p>
        </>
      ) : (
        <>
          <ErrorBox text={log.error} />
          {!log.data ? <Loading /> : <>
            <Table rows={log.data.rows} cols={[
              { key: 'at', label: 'When', render: (r) => when(r.at) }, { key: 'product', label: 'Product' }, { key: 'type', label: 'Type' },
              { key: 'quantity', label: 'Change', render: (r) => <span className={r.quantity < 0 ? 'text-red-700' : 'text-forest-700'}>{r.quantity > 0 ? '+' : ''}{r.quantity}</span> },
              { key: 'previous', label: 'Before → after', render: (r) => `${r.previous} → ${r.current}` },
              { key: 'orderId', label: 'Order' }, { key: 'reason', label: 'Reason' }, { key: 'by', label: 'By' }
            ]} />
            <Pager page={log.data.page} total={log.data.total} pageSize={log.data.pageSize} onPage={setPage} />
          </>}
        </>
      )}
      {adj && (
        <Modal title={`Adjust stock: ${adj.name}`} onClose={() => setAdj(null)}>
          <p className="mb-4 text-sm text-charcoal-700">Current stock {adj.stock}, held {adj.reserved}, available {adj.available}.</p>
          <div className="grid gap-4">
            <Field label="Type" value={form.type} onChange={(v) => setForm({ ...form, type: v })} options={TYPES} hint={TYPE_LABEL[form.type]} />
            <Field label="Quantity" type="number" value={form.quantity} onChange={(v) => setForm({ ...form, quantity: v })} required />
            <Field label="Reason" value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} required placeholder="e.g. New batch received, invoice no." />
          </div>
          <div className="mt-5 flex justify-end"><button className="btn-primary px-5 py-2" disabled={busy} onClick={submit}>Save adjustment</button></div>
        </Modal>
      )}
    </div>
  );
}
