'use client';
import { Badge, ErrorBox, H1, Loading, money, statusTone, Table, useAction, useAdmin, useLoad, when } from '../shared';
import { IconBox, IconSpark, IconWhatsApp } from '@/components/Icons';

type Summary = { orderId: string; date: string; customer: string; mobile: string; source: string; total: number; paymentMethod: string; paymentStatus: string; status: string };
type Dash = {
  totalOrders: number; totalSales: number; revenue: number; todaySales: number; monthSales: number;
  pending: number; processing: number; shipped: number; delivered: number; cancelled: number; openEnquiries: number;
  lowStock: { id: string; name: string; stock: number; threshold: number }[]; outOfStock: { id: string; name: string; stock: number }[];
  products: { draft: number; active: number }; series: { date: string; orders: number; sales: number }[]; recent: Summary[]; setup: { ok: boolean; label: string }[];
};

const IconRupee = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]" aria-hidden="true"><path d="M7 5h10M7 9h10M7 5c5 0 5 8 0 8l7 6" /></svg>;

export default function Dashboard() {
  const { call, go, can } = useAdmin();
  const { data: d, error } = useLoad(() => call<Dash>('dashboard.get'), []);
  const { busy, run } = useAction();
  if (error) return <ErrorBox text={error} />;
  if (!d) return <Loading />;
  const max = Math.max(1, ...d.series.map((s) => s.sales));
  const todo = d.setup.filter((s) => !s.ok);
  const done = d.setup.length - todo.length;
  const hasSales = d.series.some((s) => s.sales > 0);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const toShip = d.pending + d.processing;

  const kpi = (label: string, value: React.ReactNode, sub: string, icon: React.ReactNode, warn = false, onClick?: () => void) => (
    <button onClick={onClick} disabled={!onClick} className="card p-4 text-left transition enabled:hover:-translate-y-0.5 enabled:hover:shadow-lift sm:p-5">
      <div className="flex items-center justify-between gap-2"><span className="text-sm text-charcoal-500">{label}</span><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${warn ? 'bg-gold-100 text-gold-600' : 'bg-sage-100 text-forest-800'}`}>{icon}</span></div>
      <p className="mt-2 font-display text-[26px] font-semibold leading-none text-forest-900 sm:text-[34px]">{value}</p>
      <p className={`mt-1.5 text-[13px] ${warn ? 'text-gold-600' : 'text-charcoal-500'}`}>{sub}</p>
    </button>
  );
  const small = (label: string, value: React.ReactNode, onClick?: () => void) => (
    <button onClick={onClick} disabled={!onClick} className="rounded-[14px] bg-white px-4 py-3 text-left ring-1 ring-beige-200 transition enabled:hover:ring-forest-700">
      <p className="text-xs text-charcoal-500">{label}</p><p className="mt-0.5 text-lg font-semibold text-forest-900">{value}</p>
    </button>
  );

  return (
    <div>
      <H1 actions={can('catalog') && <button className="btn-primary px-4 py-2 text-sm" disabled={busy} onClick={() => run(async () => { const r = await call<{ published: boolean; reason?: string }>('site.publish', {}, true); if (!r.published) throw new Error(r.reason || 'Publish failed.'); }, 'Website rebuild started. Changes appear in a few minutes.')}>Publish website changes</button>}>{greet}</H1>

      {todo.length > 0 && (
        <div className="mb-6 rounded-[18px] bg-[linear-gradient(100deg,var(--color-forest-800),var(--color-forest-700))] p-5 text-white shadow-soft sm:p-7">
          <p className="eyebrow text-gold-500">Store setup</p>
          <h2 className="mt-1.5 font-display text-xl font-semibold sm:text-2xl">{done} of {d.setup.length} steps done{done * 2 >= d.setup.length ? ' – your store is almost ready' : ''}</h2>
          <div className="mt-4 h-2 rounded-full bg-white/20"><div className="h-2 rounded-full bg-gold-500" style={{ width: `${Math.round((done / d.setup.length) * 100)}%` }} /></div>
          <ul className="mt-4 flex flex-wrap gap-2 text-[13px]">
            {d.setup.map((s) => <li key={s.label} className={`chip ${s.ok ? 'bg-white/15 text-[#cfe2d6]' : 'bg-white text-forest-900'}`}>{s.ok ? <span className="text-gold-500">✓</span> : '○'} {s.label}</li>)}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        {kpi('Sales today', money(d.todaySales), `This month ${money(d.monthSales)}`, <IconRupee />)}
        {kpi('Orders to ship', toShip, toShip ? `${d.pending} pending · ${d.processing} packing` : 'All caught up', <IconBox className="h-[18px] w-[18px]" />, false, () => go('orders'))}
        {kpi('WhatsApp enquiries', d.openEnquiries, d.openEnquiries ? 'Open – confirm or close' : 'None waiting', <IconWhatsApp className="h-[18px] w-[18px]" />, false, () => go('enquiries'))}
        {kpi('Active products', d.products.active, d.products.draft ? `${d.products.draft} draft – need details to go live` : 'No drafts waiting', <IconSpark className="h-[18px] w-[18px]" />, d.products.draft > 0, can('catalog') ? () => go('products') : undefined)}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {small('Total orders', d.totalOrders, () => go('orders'))}
        {small('Shipped', d.shipped, () => go('orders'))}
        {small('Delivered', d.delivered)}
        {small('Cancelled', d.cancelled)}
        {small('Total sales (paid)', money(d.totalSales))}
        {small('After refunds', money(d.revenue))}
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="card p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-forest-900">Paid sales – last 30 days</h2>
          <div className="mt-5 flex h-48 items-end gap-[3px] border-b border-beige-200" role="img" aria-label="Bar chart of daily paid sales for the last 30 days">
            {d.series.map((s, i) => (
              <div key={s.date} title={`${s.date}: ${money(s.sales)} (${s.orders} orders)`}
                className={`flex-1 rounded-t-[3px] ${s.sales ? (i === d.series.length - 1 ? 'bg-gold-500' : 'bg-forest-700 hover:bg-forest-800') : 'bg-sage-200'}`}
                style={{ height: s.sales ? `${Math.max(3, (s.sales / max) * 100)}%` : '4px' }} />
            ))}
          </div>
          {hasSales
            ? <div className="mt-1.5 flex justify-between text-xs text-charcoal-500"><span>{d.series[0]?.date}</span><span>{d.series[d.series.length - 1]?.date}</span></div>
            : <p className="mt-3 text-center text-sm text-charcoal-500">Your sales chart fills in as orders arrive.</p>}
        </div>
        <div className="card p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-forest-900">Stock alerts</h2>
          {!d.lowStock.length && !d.outOfStock.length && <p className="mt-3 text-sm text-charcoal-500">No active products are low or out of stock.</p>}
          <ul className="mt-2 divide-y divide-beige-100 text-sm">
            {d.outOfStock.map((p) => <li key={p.id} className="flex items-center justify-between gap-2 py-2.5"><span className="font-medium text-forest-900">{p.name}</span><Badge tone="red">Out</Badge></li>)}
            {d.lowStock.map((p) => <li key={p.id} className="flex items-center justify-between gap-2 py-2.5"><span className="font-medium text-forest-900">{p.name}</span><Badge tone="amber">{p.stock} left</Badge></li>)}
          </ul>
          {(d.lowStock.length > 0 || d.outOfStock.length > 0) && can('inventory') && <button className="mt-3 text-sm font-semibold text-forest-800 hover:underline" onClick={() => go('inventory')}>Go to inventory →</button>}
        </div>
      </div>

      <div className="mb-3 mt-8 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold text-forest-900">Recent orders</h2>
        {d.recent.length > 0 && <button className="text-sm font-semibold text-forest-800 hover:underline" onClick={() => go('orders')}>All orders</button>}
      </div>
      {d.recent.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-10 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-sage-100 text-forest-600"><IconBox className="h-8 w-8" /></span>
          <p className="mt-3.5 font-semibold text-forest-900">No orders yet</p>
          <p className="mt-1 text-sm text-charcoal-500">Orders from the website and confirmed WhatsApp enquiries appear here.</p>
        </div>
      ) : (
        <Table rows={d.recent} onRow={(r) => go('orders', r.orderId)} empty="No orders yet." cols={[
          { key: 'orderId', label: 'Order', render: (r) => <span className="font-mono">{r.orderId}</span> },
          { key: 'date', label: 'Date', render: (r) => when(r.date) },
          { key: 'customer', label: 'Customer' },
          { key: 'source', label: 'Source' },
          { key: 'total', label: 'Total', render: (r) => money(r.total) },
          { key: 'paymentStatus', label: 'Payment', render: (r) => <Badge tone={statusTone(r.paymentStatus)}>{r.paymentStatus}</Badge> },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }
        ]} />
      )}
    </div>
  );
}
