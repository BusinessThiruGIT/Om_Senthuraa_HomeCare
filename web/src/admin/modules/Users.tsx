'use client';
import { useState } from 'react';
import { Badge, ErrorBox, Field, H1, Loading, Modal, statusTone, Table, useAction, useAdmin, useLoad, when } from '../shared';

type User = { id: string; name: string; email: string; role: string; status: string; lastLogin: string };
type Audit = { at: string; user: string; action: string; entity: string; entityId: string; details: string };
const blank: User = { id: '', name: '', email: '', role: 'Staff', status: 'Active', lastLogin: '' };

export default function Users() {
  const { call } = useAdmin();
  const [tab, setTab] = useState<'users' | 'audit'>('users');
  const [q, setQ] = useState('');
  const users = useLoad(() => call<User[]>('users.list'), []);
  const audit = useLoad(() => (tab === 'audit' ? call<Audit[]>('audit.list', { q }) : Promise.resolve(null)), [tab, q]);
  const [edit, setEdit] = useState<User | null>(null);
  const [temp, setTemp] = useState<{ email: string; password: string } | null>(null);
  const { busy, run } = useAction();

  const save = async () => {
    const r = await run(() => call<{ id: string; tempPassword?: string }>('users.save', { ...edit, id: edit!.id || undefined }, true), 'User saved.');
    if (r) { if (r.tempPassword) setTemp({ email: edit!.email, password: r.tempPassword }); setEdit(null); users.reload(); }
  };
  const reset = async () => {
    if (!confirm(`Reset the password for ${edit!.email}? Their current password stops working.`)) return;
    const r = await run(() => call<{ tempPassword: string }>('users.resetPassword', { id: edit!.id }, true), 'Password reset.');
    if (r) { setTemp({ email: edit!.email, password: r.tempPassword }); setEdit(null); }
  };

  return (
    <div>
      <H1 actions={tab === 'users' && <button className="btn-primary px-4 py-2 text-sm" onClick={() => setEdit(blank)}>Add user</button>}>Users &amp; audit log</H1>
      <div className="mb-4 flex gap-2">{(['users', 'audit'] as const).map((t) => <button key={t} className={t === tab ? 'btn-primary px-4 py-1.5 text-sm' : 'btn-outline px-4 py-1.5 text-sm'} onClick={() => setTab(t)}>{t === 'users' ? 'Admin users' : 'Audit log'}</button>)}</div>
      {temp && <div className="mb-4 rounded-xl bg-gold-500/15 p-4 text-sm"><p>Temporary password for <b>{temp.email}</b> (shown once; share it privately, they must change it at first sign-in):</p><p className="mt-1 select-all font-mono text-base">{temp.password}</p><button className="mt-2 underline" onClick={() => setTemp(null)}>Hide</button></div>}
      {tab === 'users' ? <>
        <ErrorBox text={users.error} />
        {!users.data ? <Loading /> : <Table rows={users.data} onRow={setEdit} cols={[
          { key: 'name', label: 'Name' }, { key: 'email', label: 'Email' }, { key: 'role', label: 'Role' },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }, { key: 'lastLogin', label: 'Last sign-in', render: (r) => when(r.lastLogin) }
        ]} />}
        <p className="mt-2 text-xs text-charcoal-500">Owner: everything. Staff: products, orders, inventory, shipping and customers (no payments, settings or users).</p>
      </> : <>
        <input className="input mb-4 max-w-xs" placeholder="Filter" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter audit log" />
        <ErrorBox text={audit.error} />
        {!audit.data ? <Loading /> : <Table rows={audit.data} cols={[
          { key: 'at', label: 'When', render: (r) => when(r.at) }, { key: 'user', label: 'User' }, { key: 'action', label: 'Action' },
          { key: 'entity', label: 'Record', render: (r) => `${r.entity} ${r.entityId}` }, { key: 'details', label: 'Details', render: (r) => <span className="text-xs">{r.details}</span> }
        ]} />}
      </>}
      {edit && <Modal title={edit.id ? `Edit ${edit.name}` : 'New admin user'} onClose={() => setEdit(null)}>
        <div className="grid gap-4">
          <Field label="Name" required value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} />
          <Field label="Email" required value={edit.email} onChange={(v) => setEdit({ ...edit, email: v })} />
          <Field label="Role" value={edit.role} onChange={(v) => setEdit({ ...edit, role: v })} options={['Owner', 'Staff']} />
          <Field label="Status" value={edit.status} onChange={(v) => setEdit({ ...edit, status: v })} options={['Active', 'Inactive']} />
        </div>
        <div className="mt-5 flex justify-between">{edit.id ? <button className="btn-outline px-4 py-2" disabled={busy} onClick={reset}>Reset password</button> : <span />}<button className="btn-primary px-5 py-2" disabled={busy} onClick={save}>Save</button></div>
      </Modal>}
    </div>
  );
}
