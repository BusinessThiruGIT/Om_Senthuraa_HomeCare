'use client';
import Link from 'next/link';
import { useCatalog } from './Providers';
import Logo from './Logo';
import { IconClock, IconMail, IconPhone, IconPin } from './Icons';

export default function Footer() {
  const { catalog } = useCatalog();
  const s = catalog.settings;
  const year = new Date().getFullYear();
  const socials = [['Facebook', s.FACEBOOK_URL], ['Instagram', s.INSTAGRAM_URL], ['YouTube', s.YOUTUBE_URL]].filter(([, u]) => u);
  return (
    <footer className="mt-20 bg-forest-900 text-sage-200">
      <div className="container-x grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4">
          <Logo light />
          {s.TAGLINE && <p className="text-sm leading-relaxed text-sage-300">{s.TAGLINE}</p>}
          {socials.length > 0 && (
            <div className="flex flex-wrap gap-3 text-sm">{socials.map(([n, u]) => <a key={n} href={u} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:text-white hover:underline">{n}</a>)}</div>
          )}
        </div>
        <div>
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-widest text-white">Shop</h3>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/shop/" className="hover:text-white">All products</Link></li>
            {catalog.categories.slice(0, 6).map((c) => <li key={c.id}><Link href={`/c/${c.slug}/`} className="hover:text-white">{c.name}</Link></li>)}
          </ul>
        </div>
        <div>
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-widest text-white">Help</h3>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/track/" className="hover:text-white">Track your order</Link></li>
            <li><Link href="/faq/" className="hover:text-white">FAQ</Link></li>
            <li><Link href="/policies/shipping/" className="hover:text-white">Shipping Policy</Link></li>
            <li><Link href="/policies/cancellation/" className="hover:text-white">Cancellation Policy</Link></li>
            <li><Link href="/policies/returns/" className="hover:text-white">Return &amp; Refund Policy</Link></li>
            <li><Link href="/policies/privacy/" className="hover:text-white">Privacy Policy</Link></li>
            <li><Link href="/policies/terms/" className="hover:text-white">Terms &amp; Conditions</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-widest text-white">Contact</h3>
          <ul className="space-y-3 text-sm">
            {s.PHONE && <li className="flex gap-2.5"><IconPhone className="mt-0.5 h-4 w-4 shrink-0" /><a href={`tel:${s.PHONE.replace(/\s/g, '')}`} className="hover:text-white">{s.PHONE}</a></li>}
            {s.EMAIL && <li className="flex gap-2.5"><IconMail className="mt-0.5 h-4 w-4 shrink-0" /><a href={`mailto:${s.EMAIL}`} className="hover:text-white">{s.EMAIL}</a></li>}
            {s.ADDRESS && <li className="flex gap-2.5"><IconPin className="mt-0.5 h-4 w-4 shrink-0" /><span className="whitespace-pre-line">{s.ADDRESS}</span></li>}
            {s.BUSINESS_HOURS && <li className="flex gap-2.5"><IconClock className="mt-0.5 h-4 w-4 shrink-0" /><span>{s.BUSINESS_HOURS}</span></li>}
            <li><Link href="/contact/" className="font-semibold text-white underline-offset-4 hover:underline">Send us a message</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-2 py-5 text-xs text-sage-300 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} {s.BUSINESS_NAME || 'Om Senthuraa Homecare Products'}. All rights reserved.</p>
          {s.GSTIN && <p>GSTIN: {s.GSTIN}</p>}
        </div>
      </div>
    </footer>
  );
}
