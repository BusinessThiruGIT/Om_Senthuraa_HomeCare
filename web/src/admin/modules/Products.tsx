'use client';
import { useState } from 'react';
import ProductImage from '@/components/ProductImage';
import { Badge, Check, ErrorBox, Field, H1, Loading, Modal, money, Page, Pager, statusTone, Table, useAction, useAdmin, useLoad } from '../shared';

export type AdminProduct = {
  id: string; sku: string; name: string; slug: string; categoryId: string; categoryName: string;
  shortDescription: string; description: string; usage: string; ingredients: string; safety: string;
  packageSize: string; unit: string; mrp: number | ''; price: number | ''; discountPct: number; gstRate: number | ''; hsn: string;
  images: string[]; stock: number; reserved: number; available: number; lowStock: number | '';
  featured: boolean; newArrival: boolean; shipsNationwide: boolean; status: string; sortOrder: number | ''; sold: number; missing: string[]; source: string;
};
type Cat = { id: string; name: string };
const STATUSES = ['', 'Draft', 'Active', 'Inactive', 'Archived'];

export default function Products({ arg }: { arg?: string }) {
  const { call } = useAdmin();
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [categoryId, setCategoryId] = useState(''); const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<string | null>(arg || null);
  const [sel, setSel] = useState<string[]>([]);
  const cats = useLoad(() => call<Cat[]>('categories.list'), []);
  const list = useLoad(() => call<Page<AdminProduct>>('products.list', { q, status, categoryId, page, pageSize: 50 }), [q, status, categoryId, page]);
  const { busy, run } = useAction();

  const bulk = (s: string) => run(async () => {
    const res = await call<{ id: string; ok: boolean; error?: string }[]>('products.bulkUpdate', { items: sel.map((id) => ({ id, status: s })) }, true);
    const bad = res.filter((r) => !r.ok);
    setSel([]); list.reload();
    if (bad.length) throw new Error(`${bad.length} not changed: ${bad.map((b) => b.error).join('; ')}`);
  }, `Updated ${sel.length} product(s).`);

  return (
    <div>
      <H1 actions={<button className="btn-primary px-4 py-2 text-sm" onClick={() => setEdit('new')}>Add product</button>}>Products</H1>
      <div className="mb-4 flex flex-wrap gap-2">
        <input className="input max-w-xs" placeholder="Search name, SKU or ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search products" />
        <select className="input w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">{STATUSES.map((s) => <option key={s} value={s}>{s || 'All statuses'}</option>)}</select>
        <select className="input w-auto" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }} aria-label="Category"><option value="">All categories</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>
      {sel.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-sage-100 p-3 text-sm">
          <span>{sel.length} selected:</span>
          {['Active', 'Inactive', 'Draft', 'Archived'].map((s) => <button key={s} className="btn-outline px-3 py-1.5" disabled={busy} onClick={() => bulk(s)}>Set {s}</button>)}
          <button className="px-2 text-charcoal-500 underline" onClick={() => setSel([])}>Clear</button>
        </div>
      )}
      <ErrorBox text={list.error} />
      {!list.data ? <Loading /> : (
        <>
          <Table rows={list.data.rows} onRow={(r) => setEdit(r.id)} cols={[
            { key: 'sel', label: '', render: (r) => <input type="checkbox" aria-label={`Select ${r.name}`} className="h-4 w-4 accent-forest-700" checked={sel.includes(r.id)} onClick={(e) => e.stopPropagation()} onChange={(e) => setSel((s) => e.target.checked ? [...s, r.id] : s.filter((x) => x !== r.id))} /> },
            { key: 'img', label: '', render: (r) => <div className="h-10 w-10 overflow-hidden rounded-lg bg-beige-100"><ProductImage refStr={r.images[0]} alt="" sizes="40px" /></div> },
            { key: 'name', label: 'Product', render: (r) => <><p className="font-medium">{r.name}</p><p className="text-xs text-charcoal-500">{r.id}{r.sku && ` · ${r.sku}`} · {r.categoryName || 'No category'}</p>{r.missing.length > 0 && <p className="text-xs text-[#7a5518]">Missing: {r.missing.join(', ')}</p>}</> },
            { key: 'packageSize', label: 'Size' },
            { key: 'price', label: 'Price / MRP', render: (r) => r.price === '' ? '—' : <>{money(r.price as number)}{r.mrp !== '' && r.mrp > r.price && <span className="text-xs text-charcoal-500"> / {money(r.mrp as number)}</span>}</> },
            { key: 'available', label: 'Available', render: (r) => <>{r.available}{r.reserved > 0 && <span className="text-xs text-charcoal-500"> ({r.reserved} held)</span>}</> },
            { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }
          ]} />
          <Pager page={list.data.page} total={list.data.total} pageSize={list.data.pageSize} onPage={setPage} />
        </>
      )}
      {edit && <ProductEditor id={edit === 'new' ? null : edit} cats={cats.data || []} onClose={() => setEdit(null)} onSaved={list.reload} />}
    </div>
  );
}

const blank: AdminProduct = { id: '', sku: '', name: '', slug: '', categoryId: '', categoryName: '', shortDescription: '', description: '', usage: '', ingredients: '', safety: '', packageSize: '', unit: '', mrp: '', price: '', discountPct: 0, gstRate: '', hsn: '', images: [], stock: 0, reserved: 0, available: 0, lowStock: '', featured: false, newArrival: false, shipsNationwide: true, status: 'Draft', sortOrder: '', sold: 0, missing: [], source: '' };

function ProductEditor({ id, cats, onClose, onSaved }: { id: string | null; cats: Cat[]; onClose: () => void; onSaved: () => void }) {
  const { call, notify } = useAdmin();
  const loaded = useLoad(() => (id ? call<AdminProduct>('products.get', { id }) : Promise.resolve(blank)), [id]);
  const [p, setP] = useState<AdminProduct | null>(null);
  const [opening, setOpening] = useState('');
  const { busy, run } = useAction();
  const cur = p || loaded.data;
  if (loaded.error) return <Modal title="Product" onClose={onClose}><ErrorBox text={loaded.error} /></Modal>;
  if (!cur) return <Modal title="Product" onClose={onClose}><Loading /></Modal>;
  const set = (k: keyof AdminProduct) => (v: string | boolean) => setP({ ...cur, [k]: v } as AdminProduct);

  const save = async (andStatus?: string) => {
    const r = await run(async () => {
      const out = await call<{ id: string }>('products.save', { ...cur, id: cur.id || undefined, openingStock: cur.id ? undefined : opening }, true);
      if (andStatus) await call('products.setStatus', { id: out.id, status: andStatus }, true);
      return out;
    }, andStatus ? `Saved and set to ${andStatus}.` : 'Product saved.');
    if (r) { onSaved(); const fresh = await call<AdminProduct>('products.get', { id: r.id }); setP(fresh); }
  };

  const upload = (file: File) => {
    if (!cur.id) return notify('Save the product first, then add photos.', 'error');
    if (file.size > 8 * 1024 * 1024) return notify('Photo is larger than 8 MB.', 'error');
    const reader = new FileReader();
    reader.onload = () => run(async () => {
      const r = await call<{ ref: string }>('products.uploadImage', { productId: cur.id, dataUrl: reader.result, makeMain: !cur.images.length }, true);
      setP({ ...cur, images: cur.images.length ? [...cur.images, r.ref] : [r.ref] }); onSaved();
    }, 'Photo uploaded. It appears on the website after the next publish.');
    reader.readAsDataURL(file);
  };
  const removeImg = (ref: string) => run(async () => { await call('products.removeImage', { productId: cur.id, ref }, true); setP({ ...cur, images: cur.images.filter((x) => x !== ref) }); onSaved(); }, 'Photo removed from the product (the file itself is kept).');
  const makeMain = (ref: string) => setP({ ...cur, images: [ref, ...cur.images.filter((x) => x !== ref)] });

  const mrp = Number(cur.mrp) || 0, price = Number(cur.price) || 0;
  const checks: [string, boolean][] = [
    ['Name', !!cur.name.trim()], ['Category', !!cur.categoryId], ['Photo', cur.images.length > 0],
    ['Selling price', price > 0], ['MRP', mrp > 0], ['Pack size', !!cur.packageSize.trim()]
  ];
  const ready = checks.filter((c) => c[1]).length;
  const priceOk = !(mrp > 0 && price > mrp);
  const pct = mrp > 0 && price > 0 && price < mrp ? Math.round((1 - price / mrp) * 100) : 0;
  const catName = cats.find((c) => c.id === cur.categoryId)?.name || cur.categoryName;
  const section = (title: React.ReactNode, children: React.ReactNode, extra?: React.ReactNode) => (
    <section className="rounded-[18px] bg-white p-5 shadow-soft ring-1 ring-forest-900/5 sm:p-6">
      <div className="mb-4 flex items-baseline justify-between gap-3"><h3 className="font-display text-lg font-semibold text-forest-900">{title}</h3>{extra}</div>
      {children}
    </section>
  );

  return (
    <Modal title={cur.id ? cur.name || 'Edit product' : 'New product'} onClose={onClose} xl>
      <div className="-mt-2 mb-5 flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={statusTone(cur.status)}>{cur.status}</Badge>
        {cur.id && <span className="text-charcoal-500">{cur.id}{catName ? ` · ${catName}` : ''} · stock {cur.stock} · held {cur.reserved} · sold {cur.sold}</span>}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {cur.status !== 'Active' && (
            <div className="rounded-[18px] bg-gold-50 p-5 ring-1 ring-gold-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-forest-900">{ready} of {checks.length} required details done</p>
                <p className="text-[13px] text-charcoal-500">{ready === checks.length && priceOk ? 'Ready to activate' : 'Complete these to activate'}</p>
              </div>
              <div className="mt-3 h-2 rounded-full bg-white"><div className="h-2 rounded-full bg-gold-500 transition-all" style={{ width: `${Math.round((ready / checks.length) * 100)}%` }} /></div>
              <ul className="mt-3.5 flex flex-wrap gap-2">
                {checks.map(([t, ok]) => <li key={t} className={`chip bg-white ${ok ? 'text-forest-600' : 'text-kumkum-600 ring-1 ring-kumkum-50'}`}>{ok ? '✓' : '✕'} {t}</li>)}
              </ul>
              {cur.id && cur.missing.length > 0 && <p className="mt-2.5 text-xs text-charcoal-500">Last saved version still needs: {cur.missing.join(', ')}</p>}
            </div>
          )}

          {section('Basic details', (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Product name" required value={cur.name} onChange={set('name')} />
              <div>
                <label htmlFor="pe-cat" className="label">Category <span className="text-red-700">*</span></label>
                <select id="pe-cat" className="input" value={cur.categoryId} onChange={(e) => set('categoryId')(e.target.value)}>
                  <option value="">Choose…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <Field label="SKU (optional)" value={cur.sku} onChange={set('sku')} hint="Letters, numbers, - _ / ." />
              <Field label="Package size" required value={cur.packageSize} onChange={set('packageSize')} placeholder="e.g. 100 g, 500 ml, 20 sticks" />
              <Field label="Unit" value={cur.unit} onChange={set('unit')} placeholder="e.g. pack, bottle" />
              <Field label="URL slug" value={cur.slug} onChange={set('slug')} hint="Leave blank to make it from the name." />
              <Field label="Short description" value={cur.shortDescription} onChange={set('shortDescription')} className="sm:col-span-2" placeholder="One line shown on product cards" />
            </div>
          ))}

          {section('Price & tax', (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Field label="MRP (₹)" required type="number" value={cur.mrp} onChange={set('mrp')} />
                <Field label="Selling price (₹)" required type="number" value={cur.price} onChange={set('price')} hint="Must not be above MRP" />
                <Field label="GST rate (%)" type="number" value={cur.gstRate} onChange={set('gstRate')} hint="Confirm with your accountant." />
                <Field label="HSN code" value={cur.hsn} onChange={set('hsn')} />
              </div>
              {!priceOk
                ? <p className="mt-3 text-sm font-medium text-red-700">The selling price is above the MRP.</p>
                : <p className="mt-3 text-[13px] text-charcoal-500">{pct ? `Customers see ${pct}% OFF (worked out from MRP and selling price).` : 'Discount is worked out automatically from MRP and selling price.'}</p>}
            </>
          ))}

          {section('Stock', (
            <div className="grid gap-4 sm:grid-cols-3">
              {!cur.id && <Field label="Opening stock" type="number" value={opening} onChange={setOpening} hint="Later changes go through Inventory, which keeps a log." />}
              <Field label="Low-stock alert at" type="number" value={cur.lowStock} onChange={set('lowStock')} />
              <Field label="Sort order" type="number" value={cur.sortOrder} onChange={set('sortOrder')} hint="Lower numbers show first." />
            </div>
          ))}

          {section(<>Product details <span className="font-sans text-[13px] font-normal text-charcoal-500">· only what is printed on the label</span></>, (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full description" textarea value={cur.description} onChange={set('description')} className="sm:col-span-2" />
              <Field label="How to use" textarea value={cur.usage} onChange={set('usage')} />
              <Field label="Ingredients" textarea value={cur.ingredients} onChange={set('ingredients')} hint="Only from the product label." />
              <Field label="Safety information" textarea value={cur.safety} onChange={set('safety')} className="sm:col-span-2" />
            </div>
          ))}
        </div>

        <div className="space-y-5 lg:sticky lg:top-4 lg:self-start">
          {section('Photos', (
            <>
              {cur.images[0] ? (
                <div className="relative overflow-hidden rounded-[16px] bg-beige-100"><div className="aspect-[4/5]"><ProductImage refStr={cur.images[0]} alt="Main photo" sizes="320px" /></div><span className="chip absolute left-3 top-3 bg-forest-800 text-white">Main photo</span></div>
              ) : <div className="grid aspect-[4/5] place-items-center rounded-[16px] border-2 border-dashed border-beige-300 text-sm text-charcoal-500">No photo yet</div>}
              <div className="mt-3 flex flex-wrap gap-2.5">
                {cur.images.map((r, i) => (
                  <div key={r} className="w-[72px] text-[11px]">
                    <div className={`aspect-[4/5] overflow-hidden rounded-xl bg-beige-100 ${i === 0 ? 'ring-2 ring-forest-800' : ''}`}><ProductImage refStr={r} alt={`Photo ${i + 1}`} sizes="72px" /></div>
                    <div className="mt-1 flex gap-1.5">{i > 0 && <button className="underline" onClick={() => makeMain(r)}>Main</button>}<button className="text-red-700 underline" onClick={() => removeImg(r)} disabled={busy}>Remove</button></div>
                  </div>
                ))}
                <label className="flex aspect-[4/5] w-[72px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-beige-300 text-[11px] text-charcoal-500 hover:bg-white">
                  <span className="text-xl leading-none">+</span>Add<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
                </label>
              </div>
              <p className="mt-2.5 text-xs text-charcoal-500">JPEG, PNG or WebP up to 8 MB. Portrait 4:5 looks best.{cur.images.length > 1 ? ' Changing the main photo takes effect when you save.' : ''}{!cur.id ? ' Save the product first, then add photos.' : ''}</p>
            </>
          ), <span className="text-[13px] text-charcoal-500">{cur.images.length} photo{cur.images.length === 1 ? '' : 's'}</span>)}

          {section('Visibility', (
            <div className="divide-y divide-beige-100">
              {([['Featured on home page', 'featured'], ['New arrival badge', 'newArrival'], ['Ships across India (untick for local delivery only)', 'shipsNationwide']] as [string, keyof AdminProduct][]).map(([t, k]) => (
                <label key={k} className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-sm text-charcoal-900">
                  {t}<input type="checkbox" className="h-5 w-5 shrink-0 accent-forest-700" checked={!!cur[k]} onChange={(e) => set(k)(e.target.checked)} />
                </label>
              ))}
            </div>
          ))}

          {section('Store preview', (
            <div className="mx-auto w-[220px] overflow-hidden rounded-[18px] bg-white ring-1 ring-beige-200">
              <div className="relative aspect-[4/5] bg-beige-100">
                <ProductImage refStr={cur.images[0]} alt="" sizes="220px" />
                <div className="absolute left-2.5 top-2.5 flex gap-1.5">
                  {cur.status === 'Active' && pct > 0 && <span className="chip chip-off">{pct}% OFF</span>}
                  {cur.newArrival && <span className="chip chip-new">New</span>}
                  {cur.status !== 'Active' && <span className="chip chip-soon">Coming soon</span>}
                </div>
              </div>
              <div className="p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gold-600">{catName || 'Category'}</p>
                <p className="font-display font-semibold text-forest-900">{cur.name || 'Product name'}</p>
                {cur.status === 'Active'
                  ? <><p className="text-xs text-charcoal-500">{cur.packageSize}</p><p className="mt-1 font-bold text-forest-900">{price ? money(price) : '—'} {mrp > price && <span className="text-xs font-normal text-charcoal-500 line-through">{money(mrp)}</span>}</p></>
                  : <p className="text-xs text-charcoal-500">Price coming soon</p>}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="sticky bottom-0 -mx-5 -mb-5 mt-6 flex flex-wrap justify-end gap-2 rounded-b-[20px] border-t border-beige-200 bg-white/95 px-5 py-4 backdrop-blur sm:-mx-7 sm:-mb-7 sm:px-7">
        {cur.id && cur.status !== 'Archived' && <button className="btn-ghost mr-auto px-4 py-2 text-red-700" disabled={busy} onClick={() => save('Archived')}>Archive</button>}
        {cur.id && cur.status === 'Active' && <button className="btn-outline px-4 py-2" disabled={busy} onClick={() => save('Inactive')}>Save &amp; deactivate</button>}
        <button className="btn-outline px-4 py-2" disabled={busy} onClick={() => save()}>{cur.status === 'Active' ? 'Save' : 'Save draft'}</button>
        {cur.status !== 'Active' && <button className="btn-primary px-4 py-2" disabled={busy} onClick={() => save('Active')} title={ready < checks.length || !priceOk ? 'Complete the required details first' : undefined}>Save &amp; activate</button>}
      </div>
    </Modal>
  );
}
