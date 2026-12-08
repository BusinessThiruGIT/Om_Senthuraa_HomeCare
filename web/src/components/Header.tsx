'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useCart, useCatalog } from './Providers';
import { IconBox, IconCart, IconClose, IconMenu, IconSearch, IconShield, IconWhatsApp } from './Icons';
import Logo from './Logo';

export default function Header() {
  const { catalog } = useCatalog();
  const { count, ready } = useCart();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [q, setQ] = useState('');
  // Close plays the exit (same edge it came from), then unmounts.
  const close = () => { if (!open || closing) return; setClosing(true); setTimeout(() => { setOpen(false); setClosing(false); }, 220); };
  useEffect(() => { setOpen(false); setClosing(false); }, [path]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  });
  const s = catalog.settings, f = catalog.features;
  const cats = catalog.categories.slice(0, 4).map((c) => ({ href: `/c/${c.slug}/`, label: c.name }));
  const nav = [{ href: '/', label: 'Home' }, { href: '/shop/', label: 'Shop' }, ...cats, { href: '/about/', label: 'About' }];
  const search = (e: React.FormEvent) => { e.preventDefault(); router.push('/shop/' + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : '')); };
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));
  // Trust bar: only facts that are true right now (an approved announcement replaces it).
  const facts = [
    f.onlineCheckout && <span key="pay" className="inline-flex items-center gap-1.5"><IconShield className="h-3.5 w-3.5" /> Secure online payments</span>,
    f.whatsapp && <span key="wa" className="inline-flex items-center gap-1.5"><IconWhatsApp className="h-3.5 w-3.5" /> <b className="font-semibold text-white">Order on WhatsApp</b> – we confirm before you pay</span>,
    <span key="track" className="inline-flex items-center gap-1.5"><IconBox className="h-3.5 w-3.5" /> Track your order any time</span>
  ].filter(Boolean);
  return (
    <>
      <div className="bg-forest-900 px-4 py-2 text-center text-xs text-gold-100 sm:text-[13px]">
        {s.ANNOUNCEMENT_ACTIVE === 'TRUE' && s.ANNOUNCEMENT_TEXT ? <span className="font-medium">{s.ANNOUNCEMENT_TEXT}</span> : (
          <div className="flex items-center justify-center gap-6">
            {facts.map((x, i) => <span key={i} className={i > 0 ? 'hidden md:inline' : ''}>{x}</span>)}
          </div>
        )}
      </div>
      <header className="material-bar sticky top-0 z-40" data-scrolled={scrolled || undefined}>
        <div className="container-x flex h-16 items-center gap-2 sm:h-[76px] lg:gap-4">
          <button className="btn-ghost -ml-2 px-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><IconMenu className="h-6 w-6" /></button>
          <Link href="/" className="flex shrink-0 items-center" aria-label={(s.BUSINESS_NAME || 'Home') + ' home'}><Logo /></Link>
          <nav className="ml-6 hidden items-center gap-5 lg:flex xl:gap-7" aria-label="Main">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className={`border-b-2 py-1 text-[15px] transition ${active(n.href) ? 'border-gold-500 font-semibold text-forest-800' : 'border-transparent font-medium text-charcoal-700 hover:text-forest-800'}`}>{n.label}</Link>
            ))}
          </nav>
          <form onSubmit={search} className="ml-auto hidden max-w-xs flex-1 md:block" role="search">
            <label className="relative block">
              <span className="sr-only">Search products</span>
              <IconSearch className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-500" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search agarbatti, soaps, cleaners…" className="input rounded-full border-beige-200 bg-beige-100 py-2.5 pl-10 text-sm" />
            </label>
          </form>
          <Link href="/track/" className="hidden items-center gap-1.5 whitespace-nowrap px-2 text-sm font-semibold text-forest-800 hover:text-forest-700 xl:flex"><IconBox className="h-[18px] w-[18px]" /> Track order</Link>
          <Link href="/shop/" className="btn-ghost ml-auto px-2 md:hidden" aria-label="Search products"><IconSearch className="h-6 w-6" /></Link>
          <Link href="/cart/" className="relative rounded-full p-2.5 text-forest-900 transition hover:bg-sage-100" aria-label={`Cart, ${ready ? count : 0} items`}>
            <IconCart className="h-6 w-6" />
            {ready && count > 0 && <span key={count} className="badge-pop absolute -right-0.5 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-500 px-1 text-[11px] font-bold text-forest-950">{count > 99 ? '99+' : count}</span>}
          </Link>
        </div>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="scrim absolute inset-0 bg-forest-950/40" data-closing={closing || undefined} onClick={close} />
          <div data-closing={closing || undefined} className="drawer-left absolute inset-y-0 left-0 flex w-[84%] max-w-sm flex-col overflow-y-auto bg-beige-50 p-5 shadow-lift">
            <div className="mb-6 flex items-center justify-between"><Logo small /><button onClick={close} className="btn-ghost px-2" aria-label="Close menu"><IconClose className="h-6 w-6" /></button></div>
            <form onSubmit={search} className="mb-4" role="search">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" className="input rounded-full" aria-label="Search products" />
            </form>
            <nav className="flex flex-col" aria-label="Mobile">
              {nav.concat([{ href: '/categories/', label: 'All categories' }, { href: '/contact/', label: 'Contact' }, { href: '/track/', label: 'Track order' }, { href: '/cart/', label: 'Cart' }]).map((n) => (
                <Link key={n.href} href={n.href} className={`rounded-xl px-3 py-3 text-base ${active(n.href) ? 'bg-sage-100 font-semibold text-forest-900' : 'font-medium text-charcoal-700'}`}>{n.label}</Link>
              ))}
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
