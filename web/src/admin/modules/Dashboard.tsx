'use client';
import { Badge, ErrorBox, H1, Loading, money, statusTone, Table, useAction, useAdmin, useLoad, when } from '../shared';

type Summary = { orderId: string; date: string; customer: string; mobile: string; source: string; total: number; paymentMethod: string; paymentStatus: string; status: string };
type Dash = {
  totalOrders: number; totalSales: number; revenue: number; todaySales: number; monthSales: number;
  pending: number; processing: number; shipped: number; delivered: number; cancelled: number; openEnquiries: number;
  lowStock: { id: string; name: string; stock: number; threshold: number }[]; outOfStock: { id: string; name: string; stock: number }[];
  products: { draft: number; active: number }; series: { date: string; orders: number; sales: number }[]; recent: Summary[]; setup: { ok: boolean; label: string }[];
};

export default function Dashboard() {
  const { call, go, can } = useAdmin();
  const { data: d, error } = useLoad(() => call<Dash>('dashboard.get'), []);
  const { busy, run } = useAction();
  if (error) return <ErrorBox text={error} />;
  if (!d) return <Loading />;
  const max = Math.max(1, ...d.series.map((s) => s.sales));
  const todo = d.setup.filter((s) => !s.ok);
  const stat = (label: string, value: React.ReactNode, onClick?: () => void) => (
    <button onClick={onClick} disabled={!onClick} className="card p-4 text-left transition enabled:hover:shadow-lift"><p className="text-xs uppercase tracking-wide text-charcoal-500">{label}</p><p className="mt-1 text-2xl font-semibold text-forest-900">{value}</p></button>
  );
  return (
    <div>
      <H1 actions={can('catalog') && <button className="btn-outline px-4 py-2 text-sm" disabled={busy} onClick={() => run(async () => { const r = await call<{ published: boolean; reason?: string }>('site.publish', {}, true); if (!r.published) throw new Error(r.reason || 'Publish failed.'); }, 'Website rebuild started. Changes appear in a few minutes.')}>Publish website changes</button>}>Dashboard</H1>
      {todo.length > 0 && (
        <div className="card mb-6 border-l-4 border-gold-500 p-5">
          <h2 className="font-semibold text-forest-900">Before going live ({d.setup.length - todo.length}/{d.setup.length} done)</h2>
          <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">{d.setup.map((s) => <li key={s.label} className={s.ok ? 'text-forest-700' : 'text-charcoal-700'}>{s.ok ? '✓' : '○'} {s.label}</li>)}</ul>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stat('Today’s sales', money(d.todaySales))}
        {stat('This month', money(d.monthSales))}
        {stat('Total sales (paid)', money(d.totalSales))}
        {stat('Revenue after refunds', money(d.revenue))}
        {stat('Total orders', d.totalOrders, () => go('orders'))}
        {stat('Pending', d.pending, () => go('orders'))}
        {stat('Processing / packed', d.processing, () => go('orders'))}
        {stat('Shipped', d.shipped, () => go('orders'))}
        {stat('Delivered', d.delivered)}
        {stat('Cancelled', d.cancelled)}
        {stat('Open WhatsApp enquiries', d.openEnquiries, () => go('enquiries'))}
        {stat('Products active / draft', `${d.products.active} / ${d.products.draft}`, () => go('products'))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="card p-5">
          <h2 className="font-semibold text-forest-900">Paid sales, last 30 days</h2>
          <div className="mt-4 flex h-40 items-end gap-[3px]" role="img" aria-label="Bar chart of daily paid sales for the last 30 days">
            {d.series.map((s) => <div key={s.date} title={`${s.date}: ${money(s.sales)} (${s.orders} orders)`} className="flex-1 rounded-t bg-forest-700/80 hover:bg-forest-800" style={{ height: `${Math.max(2, (s.sales / max) * 100)}%`, opacity: s.sales ? 1 : 0.25 }} />)}
          </div>
          <div className="mt-1 flex justify-between text-xs text-charcoal-500"><span>{d.series[0]?.date}</span><span>{d.series[d.series.length - 1]?.date}</span></div>
        </div>
        <div className="card p-5">
          <h2 className="font-semibold text-forest-900">Stock alerts</h2>
          {!d.lowStock.length && !d.outOfStock.length && <p className="mt-2 text-sm text-charcoal-500">No active products are low or out of stock.</p>}
          <ul className="mt-2 space-y-1.5 text-sm">
            {d.outOfStock.map((p) => <li key={p.id} className="flex justify-between gap-2"><span>{p.name}</span><Badge tone="red">Out</Badge></li>)}
            {d.lowStock.map((p) => <li key={p.id} className="flex justify-between gap-2"><span>{p.name}</span><Badge tone="amber">{p.stock} left</Badge></li>)}
          </ul>
        </div>
      </div>

      <h2 className="mb-3 mt-8 font-semibold text-forest-900">Recent orders</h2>
      <Table rows={d.recent} onRow={(r) => go('orders', r.orderId)} empty="No orders yet." cols={[
        { key: 'orderId', label: 'Order', render: (r) => <span className="font-mono">{r.orderId}</span> },
        { key: 'date', label: 'Date', render: (r) => when(r.date) },
        { key: 'customer', label: 'Customer' },
        { key: 'source', label: 'Source' },
        { key: 'total', label: 'Total', render: (r) => money(r.total) },
        { key: 'paymentStatus', label: 'Payment', render: (r) => <Badge tone={statusTone(r.paymentStatus)}>{r.paymentStatus}</Badge> },
        { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }
      ]} />
    </div>
  );
}
