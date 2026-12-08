'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { useToast } from '@/components/Providers';
import { AdminUser, Ctx, makeCall, TOKEN_KEY, Field, useAdmin } from './shared';
import { IconLeaf, IconMenu } from '@/components/Icons';
import Dashboard from './modules/Dashboard';
import Products from './modules/Products';
import Categories from './modules/Categories';
import Inventory from './modules/Inventory';
import Orders from './modules/Orders';
import Enquiries from './modules/Enquiries';
import Payments from './modules/Payments';
import Customers from './modules/Customers';
import Coupons from './modules/Coupons';
import Reports from './modules/Reports';
import Settings from './modules/Settings';
import Content from './modules/Content';
import Users from './modules/Users';

const MODULES: { key: string; label: string; perm: string; C: React.ComponentType<{ arg?: string }> }[] = [
  { key: 'dashboard', label: 'Dashboard', perm: 'orders', C: Dashboard },
  { key: 'orders', label: 'Orders', perm: 'orders', C: Orders },
  { key: 'enquiries', label: 'WhatsApp enquiries', perm: 'orders', C: Enquiries },
  { key: 'products', label: 'Products', perm: 'catalog', C: Products },
  { key: 'categories', label: 'Categories', perm: 'catalog', C: Categories },
  { key: 'inventory', label: 'Inventory', perm: 'inventory', C: Inventory },
  { key: 'payments', label: 'Payments', perm: 'payments', C: Payments },
  { key: 'customers', label: 'Customers & messages', perm: 'customers', C: Customers },
  { key: 'coupons', label: 'Coupons', perm: 'coupons', C: Coupons },
  { key: 'reports', label: 'Reports', perm: 'reports', C: Reports },
  { key: 'settings', label: 'Settings', perm: 'settings', C: Settings },
  { key: 'content', label: 'Website content', perm: 'content', C: Content },
  { key: 'users', label: 'Users & audit log', perm: 'users', C: Users }
];

function parseHash() { const h = (typeof window !== 'undefined' ? window.location.hash.slice(1) : '') || ''; const [m, arg] = h.split('/'); return { m: m || '', arg: arg ? decodeURIComponent(arg) : undefined }; }

export default function AdminApp() {
  const toast = useToast();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [route, setRoute] = useState(parseHash());
  const [menu, setMenu] = useState(false);

  const logout = useCallback((silent = false) => {
    const t = sessionStorage.getItem(TOKEN_KEY);
    if (t && !silent) api('auth.logout', {}, { token: t }).catch(() => {});
    sessionStorage.removeItem(TOKEN_KEY); setToken(null); setUser(null);
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    onHash();
    window.addEventListener('hashchange', onHash);
    const t = sessionStorage.getItem(TOKEN_KEY);
    if (!t) setChecking(false);
    else api<{ user: AdminUser }>('auth.me', {}, { token: t }).then((r) => { setToken(t); setUser(r.user); }).catch(() => sessionStorage.removeItem(TOKEN_KEY)).finally(() => setChecking(false));
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const ctx = useMemo(() => token && user ? {
    user,
    call: makeCall(token, () => { toast('Your session ended. Please sign in again.', 'error'); logout(true); }),
    can: (p: string) => user.perms.includes(p),
    go: (m: string, arg?: string) => { window.location.hash = m + (arg ? '/' + encodeURIComponent(arg) : ''); setMenu(false); },
    notify: toast
  } : null, [token, user, toast, logout]);

  if (checking) return <div className="grid min-h-[60vh] place-items-center text-charcoal-500">Loading…</div>;
  if (!ctx) return <Login onDone={(t, u) => { sessionStorage.setItem(TOKEN_KEY, t); setToken(t); setUser(u); }} />;
  if (ctx.user.mustChange) return <Ctx.Provider value={ctx}><ChangePassword forced onDone={() => setUser({ ...ctx.user, mustChange: false })} /></Ctx.Provider>;

  const allowed = MODULES.filter((m) => ctx.can(m.perm));
  const current = allowed.find((m) => m.key === route.m) || allowed[0];
  return (
    <Ctx.Provider value={ctx}>
      <div className="min-h-screen bg-beige-100 lg:grid lg:grid-cols-[248px_1fr]">
        {menu && <div className="fixed inset-0 z-40 bg-forest-950/40 lg:hidden" onClick={() => setMenu(false)} />}
        <aside className={`${menu ? 'fixed inset-y-0 left-0 z-50 w-[260px]' : 'hidden'} bg-forest-900 text-[#c2d2c6] lg:sticky lg:top-0 lg:block lg:h-screen`}>
          <div className="flex h-full flex-col overflow-y-auto px-3.5 py-5">
            <div className="flex items-center gap-2.5 px-2 pb-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-forest-700 to-forest-900 text-gold-500 ring-2 ring-gold-500/70"><IconLeaf className="h-[18px] w-[18px]" /></span>
              <div><p className="font-display text-[17px] font-semibold leading-tight text-white">Om Senthuraa</p><p className="text-[9px] font-semibold tracking-[0.18em] text-gold-500">STORE ADMIN</p></div>
            </div>
            <nav className="flex flex-col gap-0.5" aria-label="Admin">
              {allowed.map((m) => {
                const on = current?.key === m.key && route.m !== 'password';
                return (
                  <button key={m.key} onClick={() => ctx.go(m.key)} aria-current={on ? 'page' : undefined} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${on ? 'bg-gold-100/[0.12] font-semibold text-white' : 'hover:bg-white/5 hover:text-white'}`}>
                    <AdminIcon k={m.key} className={`h-[18px] w-[18px] shrink-0 ${on ? 'text-gold-500' : 'text-[#9fb5a6]'}`} />{m.label}
                  </button>
                );
              })}
            </nav>
            <div className="mt-auto border-t border-white/10 pt-4">
              <p className="px-3 text-sm font-semibold text-white">{ctx.user.name}</p>
              <p className="px-3 text-xs text-[#9fb5a6]">{ctx.user.role}</p>
              <div className="mt-2 flex flex-col gap-0.5 text-sm">
                <button onClick={() => ctx.go('password')} className={`rounded-xl px-3 py-2 text-left ${route.m === 'password' ? 'bg-white/10 text-white' : 'hover:bg-white/5 hover:text-white'}`}>Change password</button>
                <a href="/" className="rounded-xl px-3 py-2 hover:bg-white/5 hover:text-white">View store ↗</a>
                <button onClick={() => logout()} className="rounded-xl px-3 py-2 text-left text-[#f3b6ae] hover:bg-white/5">Sign out</button>
              </div>
            </div>
          </div>
        </aside>
        <div className="min-w-0">
          <div className="sticky top-0 z-30 flex items-center justify-between bg-forest-900 px-4 py-3 text-white lg:hidden">
            <button className="rounded-lg p-1.5 hover:bg-white/10" onClick={() => setMenu(true)} aria-label="Open admin menu" aria-expanded={menu}><IconMenu className="h-6 w-6" /></button>
            <span className="font-display font-semibold">{route.m === 'password' ? 'Change password' : current?.label || 'Store admin'}</span>
            <a href="/" className="text-sm text-gold-100">Store ↗</a>
          </div>
          <div className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:px-9 lg:py-8">
            {route.m === 'password' ? <ChangePassword onDone={() => ctx.go('dashboard')} /> : current ? <current.C key={current.key + (route.arg || '')} arg={route.arg} /> : <p>You do not have access to any admin module.</p>}
          </div>
        </div>
      </div>
    </Ctx.Provider>
  );
}

const ADMIN_ICONS: Record<string, React.ReactNode> = {
  dashboard: <><path d="M4 11.5 12 5l8 6.5" /><path d="M6 10v9h12v-9" /></>,
  orders: <><path d="m3.5 7.5 8.5-4 8.5 4v9l-8.5 4-8.5-4z" /><path d="m3.5 7.5 8.5 4 8.5-4M12 11.5v9" /></>,
  enquiries: <><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" /><path d="M9 10h6M9 13h4" /></>,
  products: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  categories: <><path d="M3.5 12.5 11 5h7.5v7.5L11 20z" /><circle cx="15" cy="8.5" r="1.2" /></>,
  inventory: <><path d="M4 8h16v12H4z" /><path d="M3 4h18v4H3zM10 12h4" /></>,
  payments: <><path d="M7 5h10M7 9h10M7 5c5 0 5 8 0 8l7 6" /></>,
  customers: <><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21 20c0-2.8-1.8-5.1-4.3-5.8" /></>,
  coupons: <><path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z" /><path d="M10 7v10" strokeDasharray="2 2" /></>,
  reports: <><path d="M4 20V4M4 20h16" /><path d="M8 16v-4M12 16V8M16 16v-6" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" /></>,
  content: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></>,
  users: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" /></>
};
function AdminIcon({ k, className }: { k: string; className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{ADMIN_ICONS[k]}</svg>;
}

function Login({ onDone }: { onDone: (token: string, u: AdminUser) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const r = await api<{ token: string; user: AdminUser }>('auth.login', { email, password }); onDone(r.token, r.user); }
    catch (ex) { setErr((ex as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="grid min-h-screen place-items-center bg-[linear-gradient(160deg,var(--color-forest-900),var(--color-forest-800))] p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-7">
        <div className="flex items-center gap-2.5"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-forest-800 text-gold-500 ring-2 ring-gold-500/70"><IconLeaf className="h-5 w-5" /></span><p className="text-[10px] font-semibold tracking-[0.18em] text-gold-600">STORE ADMIN</p></div>
        <h1 className="font-display text-2xl font-semibold text-forest-900">Sign in</h1>
        <div><label htmlFor="l-e" className="label">Email</label><input id="l-e" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></div>
        <div><label htmlFor="l-p" className="label">Password</label><input id="l-p" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></div>
        {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}

function ChangePassword({ forced, onDone }: { forced?: boolean; onDone: () => void }) {
  const { call, notify } = useAdmin();
  const [cur, setCur] = useState(''); const [next, setNext] = useState(''); const [again, setAgain] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (next !== again) return setErr('The new passwords do not match.');
    setBusy(true);
    try { await call('auth.changePassword', { currentPassword: cur, newPassword: next }, true); notify('Password changed.'); onDone(); }
    catch (ex) { setErr((ex as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className={forced ? 'grid min-h-screen place-items-center bg-beige-50 p-4' : ''}>
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <h1 className="font-display text-2xl font-semibold text-forest-900">Change password</h1>
        {forced && <p className="text-sm text-charcoal-700">Please replace the temporary password before continuing.</p>}
        <Field label="Current password" type="password" value={cur} onChange={setCur} />
        <Field label="New password" type="password" value={next} onChange={setNext} hint="At least 10 characters, with letters and numbers." />
        <Field label="Repeat new password" type="password" value={again} onChange={setAgain} />
        {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
      </form>
    </div>
  );
}
