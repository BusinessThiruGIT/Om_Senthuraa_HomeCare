'use client';
import { useState } from 'react';
import { Badge, ErrorBox, Field, H1, Loading, Modal, statusTone, Table, useAction, useAdmin, useLoad } from '../shared';

type Cat = { id: string; name: string; slug: string; description: string; image: string; order: number | ''; status: string; products: number };
const blank: Cat = { id: '', name: '', slug: '', description: '', image: '', order: '', status: 'Active', products: 0 };

export default function Categories() {
  const { call } = useAdmin();
  const list = useLoad(() => call<Cat[]>('categories.list'), []);
  const [edit, setEdit] = useState<Cat | null>(null);
  const { busy, run } = useAction();
  const save = async () => { if (await run(() => call('categories.save', edit!, true), 'Category saved.')) { setEdit(null); list.reload(); } };
  return (
    <div>
      <H1 actions={<button className="btn-primary px-4 py-2 text-sm" onClick={() => setEdit(blank)}>Add category</button>}>Categories</H1>
      <ErrorBox text={list.error} />
      {!list.data ? <Loading /> : <Table rows={list.data} onRow={(r) => setEdit(r)} cols={[
        { key: 'order', label: '#' }, { key: 'name', label: 'Name' }, { key: 'slug', label: 'URL', render: (r) => `/c/${r.slug}/` },
        { key: 'products', label: 'Products' }, { key: 'status', label: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> }
      ]} />}
      {edit && (
        <Modal title={edit.id ? `Edit ${edit.name}` : 'New category'} onClose={() => setEdit(null)}>
          <div className="grid gap-4">
            <Field label="Name" required value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} />
            <Field label="URL slug" value={edit.slug} onChange={(v) => setEdit({ ...edit, slug: v })} hint="Leave blank to make it from the name." />
            <Field label="Description" textarea value={edit.description} onChange={(v) => setEdit({ ...edit, description: v })} />
            <Field label="Image reference" value={edit.image} onChange={(v) => setEdit({ ...edit, image: v })} hint="drive:<file id>, an https:// link or /path" />
            <Field label="Display order" type="number" value={edit.order} onChange={(v) => setEdit({ ...edit, order: v as unknown as number })} />
            <Field label="Status" value={edit.status} onChange={(v) => setEdit({ ...edit, status: v })} options={['Active', 'Inactive']} hint="Products in an inactive category are hidden from the store." />
          </div>
          <div className="mt-5 flex justify-end"><button className="btn-primary px-5 py-2" disabled={busy} onClick={save}>Save</button></div>
        </Modal>
      )}
    </div>
  );
}
