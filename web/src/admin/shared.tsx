'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { dateLabel, inr2 } from '@/lib/format';

export interface AdminUser { id: string; name: string; email: string; role: string; mustChange: boolean; perms: string[] }
export interface Page<T> { total: number; page: number; pageSize: number; rows: T[] }

interface AdminCtx {
  user: AdminUser;
  call: <T = unknown>(action: string, payload?: object, mutating?: boolean) => Promise<T>;
  can: (perm: string) => boolean;
  go: (module: string, arg?: string) => void;
  notify: (text: string, tone?: 'ok' | 'error') => void;
}
export const Ctx = createContext<AdminCtx | null>(null);
export function useAdmin() { const c = useContext(Ctx); if (!c) throw new Error('useAdmin outside admin'); return c; }

export const TOKEN_KEY = 'oms_admin_token';
export function makeCall(token: string, onExpired: () => void) {
  return async <T,>(action: string, payload: object = {}, mutating = false): Promise<T> => {
    try { return await api<T>(action, payload, { token, mutating }); }
    catch (e) { if (e instanceof ApiError && e.code === 'AUTH') onExpired(); throw e; }
  };
}

/** Loads data for a module. `reload()` re-runs it. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    fn().then((d) => { if (alive) { setData(d); setError(''); } }).catch((e: Error) => alive && setError(e.message)).finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return { data, error, loading, reload, setData };
}

export const money = (n: number | string | null | undefined) => (n === '' || n === null || n === undefined ? '—' : inr2(Number(n)));
export const when = (s: string) => (s ? dateLabel(s) : '—');

export function H1({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-[26px] font-semibold text-forest-900 sm:text-[28px]">{children}</h1><div className="flex flex-wrap gap-2">{actions}</div></div>;
}

export function ErrorBox({ text }: { text: string }) { return text ? <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{text}</p> : null; }

export function Loading() { return <div className="card h-40 animate-pulse" />; }

export type Col<T> = { key: string; label: string; render?: (r: T) => React.ReactNode; className?: string };
export function Table<T extends object>({ rows, cols, onRow, empty = 'Nothing here yet.' }: { rows: T[]; cols: Col<T>[]; onRow?: (r: T) => void; empty?: string }) {
  if (!rows.length) return <p className="card p-6 text-center text-charcoal-500">{empty}</p>;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-sage-200 bg-sage-50 text-xs uppercase tracking-wide text-charcoal-500">
          <tr>{cols.map((c) => <th key={c.key} className={`px-3 py-2.5 font-semibold ${c.className || ''}`}>{c.label}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-sage-100">
          {rows.map((r, i) => (
            <tr key={i} onClick={onRow ? () => onRow(r) : undefined} className={onRow ? 'cursor-pointer hover:bg-sage-50' : ''}>
              {cols.map((c) => <td key={c.key} className={`px-3 py-2.5 align-top ${c.className || ''}`}>{c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? '')}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({ page, total, pageSize, onPage }: { page: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return <p className="mt-2 text-xs text-charcoal-500">{total} record{total === 1 ? '' : 's'}</p>;
  return (
    <div className="mt-3 flex items-center justify-between text-sm">
      <span className="text-charcoal-500">{total} records · page {page} of {pages}</span>
      <div className="flex gap-2"><button className="btn-outline px-3 py-1.5" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button><button className="btn-outline px-3 py-1.5" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button></div>
    </div>
  );
}

export function Modal({ title, onClose, children, wide, xl }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; xl?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-forest-950/45 p-3 sm:p-8" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`w-full ${xl ? 'max-w-6xl bg-beige-100' : wide ? 'max-w-4xl bg-white' : 'max-w-xl bg-white'} rounded-[20px] p-5 shadow-lift sm:p-7`}>
        <div className="mb-4 flex items-center justify-between gap-3"><h2 className="font-display text-xl font-semibold text-forest-900">{title}</h2><button onClick={onClose} className="rounded-full px-3 py-1 text-xl text-charcoal-500 hover:bg-sage-100" aria-label="Close">×</button></div>
        {children}
      </div>
    </div>
  );
}

type FieldProps = { label: string; value: string | number; onChange: (v: string) => void; type?: string; hint?: string; textarea?: boolean; options?: string[]; required?: boolean; className?: string; placeholder?: string; disabled?: boolean };
let fid = 0;
export function Field({ label, value, onChange, type = 'text', hint, textarea, options, required, className = '', placeholder, disabled }: FieldProps) {
  const [id] = useState(() => 'af' + ++fid);
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}{required && <span className="text-red-700"> *</span>}</label>
      {options ? (
        <select id={id} className="input" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} disabled={disabled}>{options.map((o) => <option key={o} value={o}>{o || '—'}</option>)}</select>
      ) : textarea ? (
        <textarea id={id} className="input min-h-28" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} disabled={disabled} />
      ) : (
        <input id={id} className="input" type={type} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} disabled={disabled} />
      )}
      {hint && <p className="mt-1 text-xs text-charcoal-500">{hint}</p>}
    </div>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-forest-700" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>;
}

export function Badge({ children, tone = 'grey' }: { children: React.ReactNode; tone?: 'green' | 'amber' | 'red' | 'grey' }) {
  const t = { green: 'bg-forest-100 text-forest-800', amber: 'bg-gold-500/15 text-[#7a5518]', red: 'bg-red-100 text-red-800', grey: 'bg-sage-100 text-charcoal-700' }[tone];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${t}`}>{children}</span>;
}

export function statusTone(s: string): 'green' | 'amber' | 'red' | 'grey' {
  if (/^(Paid|Delivered|Active|Confirmed|in|Shipped)$/.test(s)) return 'green';
  if (/(Cancel|Fail|Refund|Expired|out|Archived|Closed)/i.test(s)) return 'red';
  if (/(Pending|Hold|low|Draft|Open|Placed)/i.test(s)) return 'amber';
  return 'grey';
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Runs a mutating action with busy state + toast. */
export function useAction() {
  const { notify } = useAdmin();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
    setBusy(true);
    try { const r = await fn(); if (ok) notify(ok); return r; }
    catch (e) { notify((e as Error).message, 'error'); return undefined; }
    finally { setBusy(false); }
  }, [notify]);
  return { busy, run };
}
