'use client';
import { useState } from 'react';
import { Badge, ErrorBox, Field, H1, Loading, Modal, money, statusTone, Table, useAction, useAdmin, useLoad } from '../shared';

type Coupon = { id: string; code: string; type: string; value: number | ''; minOrder: number | ''; maxDiscount: number | ''; start: string; end: string; usageLimit: number | ''; used: number; status: string; description: string };
const blank: Coupon = { id: '', code: '', type: 'Percent', value: '', minOrder: '', maxDiscount: '', start: '', end: '', usageLimit: '', used: 0, status: 'Active', description: '' };

export default function Coupons() {
  const { call } = useAdmin();
  const list = useLoad(() => call<Coupon[]>('coupons.list'), []);
  const [edit, setEdit] = useState<Coupon | null>(null);
  const { busy, run } = useAction();
  const set = (k: keyof Coupon) => (v: string) => setEdit({ ...edit!, [k]: v });
  const save = async () => { if (await run(() => call('coupons.save', { ...edit, id: edit!.id || undefined }, true), 'Coupon saved.')) { setEdit(null); list.reload(); } };
  return (
    <div>
      <H1 actions={<button className="btn-primary px-4 py-2 text-sm" onClick={() => setEdit(blank)}>Add coupon</button>}>Coupons</H1>
      <ErrorBox text={list.error} />
      {!list.data ? <Loading /> : <Table rows={list.data} onRow={setEdit} empty="No coupons yet." cols={[
        { key: 'code', label: 'Code', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
        { key: 'value', label: 'Discount', render: (r) => r.type === 'Percent' ? `${r.value}%${r.maxDiscount ? ` (max ${money(r.maxDiscount as number)})` : ''}` : money(r.value as number) },
        { key: 'minOrder', label: 'Min order', render: (r) => (r.minOrder ? money(r.minOrder as number) : '—') },
        { key: 'dates', label: 'Valid', render: (r) => `${r.start || 'any'} → ${r.end || 'no end'}` },
        { key: 'used', label: 'Used', render: (r) => `${r.used}${r.usageLimit ? ' / ' + r.usageLimit : ''}` },
        { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }
      ]} />}
      {edit && <Modal title={edit.id ? `Edit ${edit.code}` : 'New coupon'} onClose={() => setEdit(null)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Code" required value={edit.code} onChange={(v) => set('code')(v.toUpperCase())} />
          <Field label="Type" value={edit.type} onChange={set('type')} options={['Percent', 'Flat']} />
          <Field label={edit.type === 'Percent' ? 'Discount (%)' : 'Discount (₹)'} type="number" required value={edit.value} onChange={set('value')} />
          <Field label="Maximum discount (₹)" type="number" value={edit.maxDiscount} onChange={set('maxDiscount')} />
          <Field label="Minimum order (₹)" type="number" value={edit.minOrder} onChange={set('minOrder')} />
          <Field label="Usage limit" type="number" value={edit.usageLimit} onChange={set('usageLimit')} hint="Blank = unlimited" />
          <Field label="Start date" type="date" value={edit.start} onChange={set('start')} />
          <Field label="End date" type="date" value={edit.end} onChange={set('end')} />
          <Field label="Status" value={edit.status} onChange={set('status')} options={['Active', 'Inactive']} />
          <Field label="Description" value={edit.description} onChange={set('description')} />
        </div>
        <div className="mt-5 flex justify-end"><button className="btn-primary px-5 py-2" disabled={busy} onClick={save}>Save</button></div>
      </Modal>}
    </div>
  );
}
