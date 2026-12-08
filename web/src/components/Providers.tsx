'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { buildCatalog } from '@/lib/catalog';
import type { CartItem, Catalog, Product } from '@/lib/types';

/* ------------------------------ catalogue ------------------------------ */
type CatalogState = { catalog: Catalog; live: boolean; byId: Map<string, Product> };
const index = (c: Catalog) => new Map(c.products.map((p) => [p.id, p]));
const buildState: CatalogState = { catalog: buildCatalog, live: false, byId: index(buildCatalog) };
const CatalogCtx = createContext<CatalogState>(buildState);
// Last live catalogue, versioned and short-lived (matches the API's 10-minute cache),
// so a full page load shows current prices at once instead of jumping after the fetch.
const CACHE_KEY = 'oms_catalog_v1';
const CACHE_MS = 10 * 60 * 1000;

/** Starts with the build-time catalogue (instant, SEO) and refreshes from the API for current prices/stock. */
function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(buildState);
  useEffect(() => {
    let alive = true;
    try {
      const hit = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null') as { at: number; c: Catalog } | null;
      if (hit && Date.now() - hit.at < CACHE_MS && hit.c?.products) setState({ catalog: hit.c, live: true, byId: index(hit.c) });
    } catch { /* private mode or bad data: ignore */ }
    api<Catalog>('catalog.get').then((c) => {
      if (!alive) return;
      setState({ catalog: c, live: true, byId: index(c) });
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), c })); } catch { /* quota */ }
    }).catch(() => { /* keep build or cached data */ });
    return () => { alive = false; };
  }, []);
  return <CatalogCtx.Provider value={state}>{children}</CatalogCtx.Provider>;
}
export const useCatalog = () => useContext(CatalogCtx);
export function useProduct(id: string): Product | undefined {
  return useContext(CatalogCtx).byId.get(id);
}

/* -------------------------------- cart --------------------------------- */
// State and actions live in separate contexts: components that only add to the cart
// (every product card) keep stable props and do not re-render when the cart changes.
interface CartActions {
  add: (productId: string, qty?: number) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
}
interface CartState { items: CartItem[]; count: number; ready: boolean }
const CartStateCtx = createContext<CartState | null>(null);
const CartActionsCtx = createContext<CartActions | null>(null);
const KEY = 'oms_cart_v1';

function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) setItems((JSON.parse(raw) as CartItem[]).filter((i) => i && i.productId && i.quantity > 0)); } catch { /* private mode */ }
    setReady(true);
    const onStorage = (e: StorageEvent) => { if (e.key === KEY && e.newValue) { try { setItems(JSON.parse(e.newValue)); } catch { /* ignore */ } } };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  useEffect(() => { if (ready) { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* ignore */ } } }, [items, ready]);
  const actions = useMemo<CartActions>(() => ({
    add: (productId, qty = 1) => setItems((cur) => {
      const ex = cur.find((i) => i.productId === productId);
      return ex ? cur.map((i) => (i.productId === productId ? { ...i, quantity: Math.min(999, i.quantity + qty) } : i)) : [...cur, { productId, quantity: qty }];
    }),
    setQty: (productId, qty) => setItems((cur) => cur.map((i) => (i.productId === productId ? { ...i, quantity: Math.max(1, Math.min(999, qty)) } : i))),
    remove: (productId) => setItems((cur) => cur.filter((i) => i.productId !== productId)),
    clear: () => setItems([])
  }), []);
  const state = useMemo(() => ({ items, count: items.reduce((a, i) => a + i.quantity, 0), ready }), [items, ready]);
  return <CartActionsCtx.Provider value={actions}><CartStateCtx.Provider value={state}>{children}</CartStateCtx.Provider></CartActionsCtx.Provider>;
}
/** Add / change / remove only. Does not re-render when the cart contents change. */
export function useCartActions() { const c = useContext(CartActionsCtx); if (!c) throw new Error('useCartActions outside provider'); return c; }
/** Cart contents plus actions (re-renders on every cart change). */
export function useCart() {
  const s = useContext(CartStateCtx); const a = useContext(CartActionsCtx);
  if (!s || !a) throw new Error('useCart outside provider');
  return { ...s, ...a };
}

/* -------------------------------- toast -------------------------------- */
type Toast = { id: number; text: string; tone: 'ok' | 'error' };
const ToastCtx = createContext<(text: string, tone?: 'ok' | 'error') => void>(() => {});
function ToastProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const n = useRef(0);
  const push = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
    const id = ++n.current;
    setList((l) => [...l, { id, text, tone }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6">
        {list.map((t) => (
          <div key={t.id} className={`toast-in pointer-events-auto rounded-full px-5 py-2.5 text-sm font-medium text-white shadow-lift ${t.tone === 'error' ? 'bg-red-700' : 'bg-forest-900'}`}>{t.text}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export default function Providers({ children }: { children: React.ReactNode }) {
  return <CatalogProvider><CartProvider><ToastProvider>{children}</ToastProvider></CartProvider></CatalogProvider>;
}
