'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useCart, useCatalog } from './Providers';
import { IconCart, IconClose, IconMenu, IconSearch } from './Icons';
import Logo from './Logo';

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/shop/', label: 'Shop' },
  { href: '/categories/', label: 'Categories' },
  { href: '/about/', label: 'About Us' },
  { href: '/contact/', label: 'Contact' }
];

export default function Header() {
  const { catalog } = useCatalog();
  const { count, ready } = useCart();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => setOpen(false), [path]);
  const s = catalog.settings;
  const search = (e: React.FormEvent) => { e.preventDefault(); router.push('/shop/' + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : '')); };
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));
  return (
    <>
      {s.ANNOUNCEMENT_ACTIVE === 'TRUE' && s.ANNOUNCEMENT_TEXT && (
        <div className="bg-forest-900 px-4 py-2 text-center text-xs font-medium tracking-wide text-beige-100 sm:text-sm">{s.ANNOUNCEMENT_TEXT}</div>
      )}
      <header className="sticky top-0 z-40 border-b border-forest-900/5 bg-beige-50/90 backdrop-blur-md">
        <div className="container-x flex h-16 items-center gap-3 sm:h-20">
          <button className="btn-ghost -ml-2 px-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><IconMenu className="h-6 w-6" /></button>
          <Link href="/" className="flex shrink-0 items-center" aria-label={(s.BUSINESS_NAME || 'Home') + ' home'}><Logo /></Link>
          <nav className="ml-6 hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={`rounded-full px-3.5 py-2 text-sm font-medium transition ${active(n.href) ? 'bg-sage-200/70 text-forest-900' : 'text-charcoal-700 hover:text-forest-800'}`}>{n.label}</Link>
            ))}
          </nav>
          <form onSubmit={search} className="ml-auto hidden max-w-xs flex-1 md:block" role="search">
            <label className="relative block">
              <span className="sr-only">Search products</span>
              <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-500" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" className="input rounded-full py-2 pl-10 text-sm" />
            </label>
          </form>
          <Link href="/shop/" className="btn-ghost ml-auto px-2 md:hidden" aria-label="Search products"><IconSearch className="h-6 w-6" /></Link>
          <Link href="/cart/" className="relative rounded-full p-2 text-forest-900 transition hover:bg-sage-100" aria-label={`Cart, ${ready ? count : 0} items`}>
            <IconCart className="h-6 w-6" />
            {ready && count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-forest-800 px-1 text-[11px] font-bold text-white">{count > 99 ? '99+' : count}</span>}
          </Link>
        </div>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-forest-950/40" onClick={() => setOpen(false)} />
          <div className="fade-up absolute inset-y-0 left-0 flex w-[82%] max-w-sm flex-col bg-beige-50 p-5 shadow-lift">
            <div className="mb-6 flex items-center justify-between"><Logo /><button onClick={() => setOpen(false)} className="btn-ghost px-2" aria-label="Close menu"><IconClose className="h-6 w-6" /></button></div>
            <form onSubmit={search} className="mb-4" role="search">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" className="input rounded-full" aria-label="Search products" />
            </form>
            <nav className="flex flex-col" aria-label="Mobile">
              {NAV.concat([{ href: '/track/', label: 'Track Order' }, { href: '/cart/', label: 'Cart' }]).map((n) => (
                <Link key={n.href} href={n.href} className={`rounded-xl px-3 py-3 text-base font-medium ${active(n.href) ? 'bg-sage-200/70 text-forest-900' : 'text-charcoal-700'}`}>{n.label}</Link>
              ))}
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
