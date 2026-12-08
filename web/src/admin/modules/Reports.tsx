'use client';
import { useState } from 'react';
import { downloadCsv, ErrorBox, H1, Table, useAction, useAdmin } from '../shared';

const TYPES: [string, string][] = [['daily', 'Daily sales'], ['weekly', 'Weekly sales'], ['monthly', 'Monthly sales'], ['product', 'Sales by product'], ['category', 'Sales by category'], ['status', 'Orders by status'], ['payment_method', 'Payment methods'], ['inventory', 'Inventory'], ['low_stock', 'Low / out of stock'], ['stock_movement', 'Stock movement']];
type Rep = { columns: string[]; rows: (string | number)[][]; csv: string; filename: string };

export default function Reports() {
  const { call } = useAdmin();
  const [type, setType] = useState('daily'); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [rep, setRep] = useState<Rep | null>(null);
  const [err, setErr] = useState('');
  const { busy, run } = useAction();
  const go = () => run(async () => { setErr(''); setRep(await call<Rep>('reports.run', { type, from, to })); });
  return (
    <div>
      <H1>Reports</H1>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <select className="input w-auto" value={type} onChange={(e) => setType(e.target.value)} aria-label="Report">{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <label className="text-sm">From <input type="date" className="input w-auto" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-sm">To <input type="date" className="input w-auto" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button className="btn-primary px-5 py-2.5" disabled={busy} onClick={go}>Run report</button>
        {rep && <button className="btn-outline px-5 py-2.5" onClick={() => downloadCsv(rep.filename, rep.csv)}>Download CSV</button>}
      </div>
      <p className="mb-4 text-xs text-charcoal-500">Sales figures count orders where stock was deducted (paid or confirmed) and exclude cancelled or refunded orders.</p>
      <ErrorBox text={err} />
      {rep && <Table rows={rep.rows.map((r) => Object.fromEntries(r.map((v, i) => [String(i), v])))} empty="No data for this period." cols={rep.columns.map((c, i) => ({ key: String(i), label: c }))} />}
    </div>
  );
}
