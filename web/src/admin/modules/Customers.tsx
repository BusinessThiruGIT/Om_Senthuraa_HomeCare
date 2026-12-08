'use client';
import { useState } from 'react';
import { ErrorBox, H1, Loading, Modal, money, Page, Pager, Table, useAdmin, useLoad, when } from '../shared';

type Cust = { id: string; name: string; mobile: string; email: string; orders: number; spent: number; since: string };
type CustFull = Cust & { addresses: Record<string, string>[]; orderList: { orderId: string; date: string; total: number; status: string }[] };
type Msg = { id: string; name: string; mobile: string; email: string; subject: string; message: string; status: string; at: string };

export default function Customers() {
  const { call, go } = useAdmin();
  const [tab, setTab] = useState<'customers' | 'messages'>('customers');
  const [q, setQ] = useState(''); const [sort, setSort] = useState('recent'); const [page, setPage] = useState(1);
  const list = useLoad(() => (tab === 'customers' ? call<Page<Cust>>('customers.list', { q, sort, page, pageSize: 50 }) : Promise.resolve(null)), [tab, q, sort, page]);
  const msgs = useLoad(() => (tab === 'messages' ? call<Msg[]>('messages.list') : Promise.resolve(null)), [tab]);
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const detail = useLoad(() => (open ? call<CustFull>('customers.get', { id: open }) : Promise.resolve(null)), [open]);

  return (
    <div>
      <H1>Customers &amp; messages</H1>
      <div className="mb-4 flex gap-2">{(['customers', 'messages'] as const).map((t) => <button key={t} className={t === tab ? 'btn-primary px-4 py-1.5 text-sm' : 'btn-outline px-4 py-1.5 text-sm'} onClick={() => setTab(t)}>{t === 'customers' ? 'Customers' : 'Contact messages'}</button>)}</div>
      {tab === 'customers' ? <>
        <div className="mb-4 flex flex-wrap gap-2">
          <input className="input max-w-xs" placeholder="Name, mobile or email" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search customers" />
          <select className="input w-auto" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="recent">Newest first</option><option value="spent">Highest spend</option></select>
        </div>
        <ErrorBox text={list.error} />
        {!list.data ? <Loading /> : <>
          <Table rows={list.data.rows} onRow={(r) => setOpen(r.id)} cols={[
            { key: 'name', label: 'Name' }, { key: 'mobile', label: 'Mobile' }, { key: 'email', label: 'Email' },
            { key: 'orders', label: 'Orders' }, { key: 'spent', label: 'Spent', render: (r) => money(r.spent) }, { key: 'since', label: 'Since', render: (r) => when(r.since) }
          ]} />
          <Pager page={list.data.page} total={list.data.total} pageSize={list.data.pageSize} onPage={setPage} />
        </>}
      </> : <>
        <ErrorBox text={msgs.error} />
        {!msgs.data ? <Loading /> : <Table rows={msgs.data} onRow={setMsg} empty="No messages yet." cols={[
          { key: 'at', label: 'When', render: (r) => when(r.at) }, { key: 'name', label: 'Name' },
          { key: 'mobile', label: 'Contact', render: (r) => [r.mobile, r.email].filter(Boolean).join(' · ') },
          { key: 'subject', label: 'Subject' }, { key: 'message', label: 'Message', render: (r) => <span className="line-clamp-2">{r.message}</span> }
        ]} />}
      </>}
      {open && <Modal title="Customer" onClose={() => setOpen(null)}>
        {detail.error ? <ErrorBox text={detail.error} /> : !detail.data ? <Loading /> : (
          <div className="space-y-3 text-sm">
            <p className="text-lg font-semibold">{detail.data.name}</p>
            <p>{detail.data.mobile}{detail.data.email && ` · ${detail.data.email}`}</p>
            <p>{detail.data.orders} orders · {money(detail.data.spent)} spent · customer since {when(detail.data.since)}</p>
            {detail.data.addresses.length > 0 && <div><p className="label">Addresses</p>{detail.data.addresses.map((a, i) => <p key={i}>{[a.line1, a.line2, a.landmark, a.city, a.district, a.state, a.pin].filter(Boolean).join(', ')}</p>)}</div>}
            {detail.data.orderList.length > 0 && <div><p className="label">Orders</p>{detail.data.orderList.map((o) => <button key={o.orderId} className="block underline" onClick={() => go('orders', o.orderId)}>{o.orderId} · {when(o.date)} · {money(o.total)} · {o.status}</button>)}</div>}
          </div>
        )}
      </Modal>}
      {msg && <Modal title={msg.subject || 'Message'} onClose={() => setMsg(null)}>
        <p className="text-sm text-charcoal-500">{msg.name} · {[msg.mobile, msg.email].filter(Boolean).join(' · ')} · {when(msg.at)}</p>
        <p className="mt-3 whitespace-pre-wrap">{msg.message}</p>
        <div className="mt-4 flex gap-2">
          {msg.mobile && <a className="btn-outline px-4 py-2 text-sm" href={`tel:${msg.mobile}`}>Call</a>}
          {msg.email && <a className="btn-outline px-4 py-2 text-sm" href={`mailto:${msg.email}?subject=${encodeURIComponent('Re: ' + (msg.subject || 'your message'))}`}>Reply by email</a>}
        </div>
      </Modal>}
    </div>
  );
}
