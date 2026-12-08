'use client';
import Link from 'next/link';
import { useCatalog } from './Providers';
import Logo from './Logo';
import { IconClock, IconMail, IconPhone, IconPin, IconShield, IconWhatsApp } from './Icons';

export default function Footer() {
  const { catalog } = useCatalog();
  const s = catalog.settings;
  const year = new Date().getFullYear();
  const socials = [['Facebook', s.FACEBOOK_URL], ['Instagram', s.INSTAGRAM_URL], ['YouTube', s.YOUTUBE_URL]].filter(([, u]) => u);
  const range = catalog.categories.map((c) => c.name);
  const blurb = s.TAGLINE || (range.length ? `${range.slice(0, -1).join(', ')}${range.length > 1 ? ' and ' : ''}${range[range.length - 1]} products for everyday living.` : '');
  const link = 'transition hover:text-white';
  return (
    <footer className="mt-20 bg-forest-900 text-sage-300">
      <div className="kolam-band" aria-hidden />
      <div className="container-x grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div className="space-y-5">
          <Logo light />
          {blurb && <p className="max-w-xs text-sm leading-relaxed">{blurb}</p>}
          {catalog.features.whatsapp && (
            <a href={`https://wa.me/${s.WHATSAPP_NUMBER}`} target="_blank" rel="noopener noreferrer" className="btn-whatsapp px-4 py-2 text-[13px]"><IconWhatsApp className="h-4 w-4" /> WhatsApp us</a>
          )}
          {socials.length > 0 && (
            <div className="flex flex-wrap gap-3 text-sm">{socials.map(([n, u]) => <a key={n} href={u} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:text-white hover:underline">{n}</a>)}</div>
          )}
        </div>
        <div>
          <h3 className="mb-4 text-[15px] font-semibold text-white">Shop</h3>
          <ul className="space-y-2.5 text-sm">
            {catalog.categories.slice(0, 6).map((c) => <li key={c.id}><Link href={`/c/${c.slug}/`} className={link}>{c.name}</Link></li>)}
            <li><Link href="/shop/" className={link}>All products</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="mb-4 text-[15px] font-semibold text-white">Help</h3>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/track/" className={link}>Track your order</Link></li>
            <li><Link href="/policies/shipping/" className={link}>Shipping policy</Link></li>
            <li><Link href="/policies/returns/" className={link}>Returns &amp; refunds</Link></li>
            <li><Link href="/policies/cancellation/" className={link}>Cancellation</Link></li>
            <li><Link href="/faq/" className={link}>FAQ</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="mb-4 text-[15px] font-semibold text-white">Contact</h3>
          <ul className="space-y-3 text-sm">
            {s.PHONE && <li className="flex gap-2.5"><IconPhone className="mt-0.5 h-4 w-4 shrink-0" /><a href={`tel:${s.PHONE.replace(/\s/g, '')}`} className={link}>{s.PHONE}</a></li>}
            {s.EMAIL && <li className="flex gap-2.5"><IconMail className="mt-0.5 h-4 w-4 shrink-0" /><a href={`mailto:${s.EMAIL}`} className={link}>{s.EMAIL}</a></li>}
            {s.ADDRESS && <li className="flex gap-2.5"><IconPin className="mt-0.5 h-4 w-4 shrink-0" /><span className="whitespace-pre-line">{s.ADDRESS}</span></li>}
            {s.BUSINESS_HOURS && <li className="flex gap-2.5"><IconClock className="mt-0.5 h-4 w-4 shrink-0" /><span>{s.BUSINESS_HOURS}</span></li>}
            <li><Link href="/contact/" className="font-semibold text-gold-100 underline-offset-4 hover:underline">Send us a message</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-3 py-6 text-xs text-sage-400 md:flex-row md:items-center md:justify-between">
          <p>© {year} {s.BUSINESS_NAME || 'Om Senthuraa Homecare Products'}{s.GSTIN ? ` · GSTIN ${s.GSTIN}` : ''}</p>
          <p className="flex flex-wrap gap-x-3 gap-y-1">
            <Link href="/policies/privacy/" className={link}>Privacy</Link><Link href="/policies/terms/" className={link}>Terms</Link>
            <Link href="/policies/shipping/" className={link}>Shipping</Link><Link href="/policies/returns/" className={link}>Returns</Link>
          </p>
          {catalog.features.onlineCheckout && <p className="inline-flex items-center gap-1.5"><IconShield className="h-3.5 w-3.5" /> Payments secured by Razorpay</p>}
        </div>
      </div>
    </footer>
  );
}
