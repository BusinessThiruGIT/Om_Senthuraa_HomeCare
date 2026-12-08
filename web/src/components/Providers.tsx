'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { buildCatalog } from '@/lib/catalog';
import type { CartItem, Catalog, Product } from '@/lib/types';

/* ------------------------------ catalogue ------------------------------ */
const CatalogCtx = createContext<{ catalog: Catalog; live: boolean }>({ catalog: buildCatalog, live: false });

/** Starts with the build-time catalogue (instant, SEO) and refreshes from the API for current prices/stock. */
function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState({ catalog: buildCatalog, live: false });
  useEffect(() => {
    let alive = true;
    api<Catalog>('catalog.get').then((c) => { if (alive) setState({ catalog: c, live: true }); }).catch(() => { /* keep build data */ });
    return () => { alive = false; };
  }, []);
  return <CatalogCtx.Provider value={state}>{children}</CatalogCtx.Provider>;
}
export const useCatalog = () => useContext(CatalogCtx);
export function useProduct(id: string): Product | undefined {
  const { catalog } = useCatalog();
  return catalog.products.find((p) => p.id === id);
}

/* -------------------------------- cart --------------------------------- */
interface CartApi {
  items: CartItem[]; count: number; ready: boolean;
  add: (productId: string, qty?: number) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
}
const CartCtx = createContext<CartApi | null>(null);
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
  const add = useCallback((productId: string, qty = 1) => setItems((cur) => {
    const ex = cur.find((i) => i.productId === productId);
    return ex ? cur.map((i) => (i.productId === productId ? { ...i, quantity: Math.min(999, i.quantity + qty) } : i)) : [...cur, { productId, quantity: qty }];
  }), []);
  const setQty = useCallback((productId: string, qty: number) => setItems((cur) => cur.map((i) => (i.productId === productId ? { ...i, quantity: Math.max(1, Math.min(999, qty)) } : i))), []);
  const remove = useCallback((productId: string) => setItems((cur) => cur.filter((i) => i.productId !== productId)), []);
  const clear = useCallback(() => setItems([]), []);
  const value = useMemo(() => ({ items, count: items.reduce((a, i) => a + i.quantity, 0), ready, add, setQty, remove, clear }), [items, ready, add, setQty, remove, clear]);
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}
export function useCart() { const c = useContext(CartCtx); if (!c) throw new Error('useCart outside provider'); return c; }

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
          <div key={t.id} className={`fade-up pointer-events-auto rounded-full px-5 py-2.5 text-sm font-medium text-white shadow-lift ${t.tone === 'error' ? 'bg-red-700' : 'bg-forest-900'}`}>{t.text}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export default function Providers({ children }: { children: React.ReactNode }) {
  return <CatalogProvider><CartProvider><ToastProvider>{children}</ToastProvider></CartProvider></CatalogProvider>;
}
