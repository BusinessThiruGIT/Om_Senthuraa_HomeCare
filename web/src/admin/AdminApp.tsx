'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { useToast } from '@/components/Providers';
import { AdminUser, Ctx, makeCall, TOKEN_KEY, Field, useAdmin } from './shared';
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
      <div className="min-h-screen bg-beige-50 lg:grid lg:grid-cols-[240px_1fr]">
        <aside className={`${menu ? 'block' : 'hidden'} border-r border-sage-200 bg-white lg:block`}>
          <div className="sticky top-0 flex max-h-screen flex-col overflow-y-auto p-4">
            <p className="font-display text-lg font-semibold text-forest-900">Store admin</p>
            <p className="mb-4 text-xs text-charcoal-500">{ctx.user.name} · {ctx.user.role}</p>
            <nav className="flex flex-col gap-0.5" aria-label="Admin">
              {allowed.map((m) => (
                <button key={m.key} onClick={() => ctx.go(m.key)} className={`rounded-lg px-3 py-2 text-left text-sm ${current?.key === m.key ? 'bg-forest-800 font-semibold text-white' : 'text-charcoal-700 hover:bg-sage-100'}`}>{m.label}</button>
              ))}
              <button onClick={() => ctx.go('password')} className={`mt-4 rounded-lg px-3 py-2 text-left text-sm ${route.m === 'password' ? 'bg-sage-100 font-semibold' : 'text-charcoal-700 hover:bg-sage-100'}`}>Change password</button>
              <button onClick={() => logout()} className="rounded-lg px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50">Sign out</button>
              <a href="/" className="mt-2 rounded-lg px-3 py-2 text-sm text-charcoal-500 hover:bg-sage-100">← View store</a>
            </nav>
          </div>
        </aside>
        <div className="min-w-0">
          <div className="flex items-center justify-between border-b border-sage-200 bg-white px-4 py-3 lg:hidden">
            <span className="font-display font-semibold text-forest-900">Store admin</span>
            <button className="btn-outline px-3 py-1.5 text-sm" onClick={() => setMenu((x) => !x)} aria-expanded={menu}>Menu</button>
          </div>
          <div className="p-4 sm:p-6 lg:p-8">
            {route.m === 'password' ? <ChangePassword onDone={() => ctx.go('dashboard')} /> : current ? <current.C key={current.key + (route.arg || '')} arg={route.arg} /> : <p>You do not have access to any admin module.</p>}
          </div>
        </div>
      </div>
    </Ctx.Provider>
  );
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
    <div className="grid min-h-screen place-items-center bg-beige-50 p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <h1 className="font-display text-2xl font-semibold text-forest-900">Admin sign in</h1>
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
