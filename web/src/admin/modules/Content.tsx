'use client';
import { useState } from 'react';
import { Badge, Check, ErrorBox, Field, H1, Loading, Modal, Table, useAction, useAdmin, useLoad, when } from '../shared';

type Block = { key: string; label: string; title: string; body: string; approved: boolean; updatedAt: string; updatedBy: string };

const HELP: Record<string, string> = {
  faq: 'Write each question on a line starting "Q:" and the answer on the next line starting "A:".',
  home_testimonials: 'Only real customer feedback you have permission to publish. One per paragraph.',
  home_why_choose_us: 'One point per paragraph. Only claims you can back up.'
};

export default function Content() {
  const { call } = useAdmin();
  const list = useLoad(() => call<Block[]>('content.list'), []);
  const [edit, setEdit] = useState<Block | null>(null);
  const { busy, run } = useAction();
  const loadDrafts = async () => { if (await run(() => call('content.loadDrafts', {}, true), 'Suggested drafts added to the empty blocks. Replace every [to fill in] and review before approving.')) list.reload(); };
  const save = async () => { if (await run(() => call('content.save', edit!, true), 'Saved. Publish the website to update the pages.')) { setEdit(null); list.reload(); } };
  return (
    <div>
      <H1>Website content</H1>
      <p className="mb-4 max-w-3xl text-sm text-charcoal-700">Text for the home, About, policy and FAQ pages. Homepage and About blocks show only when approved. Policies always show, with a “draft awaiting review” notice until approved. Have policies checked by a legal adviser before approving.</p>
      {list.data && list.data.some((b) => !b.body) && <button className="btn-outline mb-4 px-4 py-2 text-sm" disabled={busy} onClick={loadDrafts}>Load suggested drafts into empty blocks</button>}
      <ErrorBox text={list.error} />
      {!list.data ? <Loading /> : <Table rows={list.data} onRow={setEdit} cols={[
        { key: 'label', label: 'Block' },
        { key: 'body', label: 'Text', render: (r) => r.body ? <span className="line-clamp-2 text-charcoal-700">{r.body}</span> : <span className="text-charcoal-500">Empty</span> },
        { key: 'approved', label: 'Status', render: (r) => <Badge tone={r.approved ? 'green' : r.body ? 'amber' : 'grey'}>{r.approved ? 'Approved' : r.body ? 'Draft' : 'Empty'}</Badge> },
        { key: 'updatedAt', label: 'Updated', render: (r) => r.updatedAt ? `${when(r.updatedAt)}${r.updatedBy ? ' · ' + r.updatedBy : ''}` : '—' }
      ]} />}
      {edit && <Modal title={edit.label} onClose={() => setEdit(null)} wide>
        <div className="grid gap-4">
          <Field label="Title" value={edit.title} onChange={(v) => setEdit({ ...edit, title: v })} />
          <div>
            <label htmlFor="ct-body" className="label">Text</label>
            <textarea id="ct-body" className="input min-h-[320px] font-mono text-sm" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
            <p className="mt-1 text-xs text-charcoal-500">{HELP[edit.key] || 'Plain text. Leave a blank line between paragraphs.'}</p>
          </div>
          <Check label="Approved for the website (reviewed by the business)" checked={edit.approved} onChange={(v) => setEdit({ ...edit, approved: v })} />
        </div>
        <div className="mt-5 flex justify-end"><button className="btn-primary px-5 py-2" disabled={busy} onClick={save}>Save</button></div>
      </Modal>}
    </div>
  );
}
