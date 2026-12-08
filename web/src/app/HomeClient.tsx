'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useCatalog } from '@/components/Providers';
import ProductCard from '@/components/ProductCard';
import ProductImage from '@/components/ProductImage';
import { IconArrow, IconBox, IconChat, IconLeaf, IconShield, IconTruck, IconWhatsApp } from '@/components/Icons';
import { lines } from '@/lib/format';
import { api } from '@/lib/api';
import { hasImage } from '@/lib/images';
import type { Product } from '@/lib/types';

function Section({ eyebrow, title, link, children }: { eyebrow?: string; title: string; link?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <section className="container-x mt-16 sm:mt-20">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>{eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}<h2 className="h-display text-2xl sm:text-3xl">{title}</h2></div>
        {link && <Link href={link.href} className="hidden items-center gap-1.5 text-sm font-semibold text-forest-800 hover:gap-2.5 sm:flex">{link.label}<IconArrow className="h-4 w-4" /></Link>}
      </div>
      {children}
    </section>
  );
}

const Grid = ({ products }: { products: Product[] }) => (
  <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{products.map((p, i) => <ProductCard key={p.id} p={p} priority={i < 2} />)}</div>
);

export default function HomeClient() {
  const { catalog } = useCatalog();
  const s = catalog.settings, c = catalog.content;
  const byId = new Map(catalog.products.map((p) => [p.id, p]));
  const best = catalog.bestSellers.map((id) => byId.get(id)).filter(Boolean) as Product[];
  const newest = catalog.products.filter((p) => p.newArrival).slice(0, 8);
  const featured = catalog.products.filter((p) => p.featured).slice(0, 8);
  const heroCat = catalog.categories.find((x) => hasImage(x.image));
  const heroImg = heroCat?.image || catalog.products.find((p) => hasImage(p.images[0]))?.images[0];
  const offers = c.home_offers ? lines(c.home_offers.body) : [];
  const why = c.home_why_choose_us ? lines(c.home_why_choose_us.body).map((l) => l.split('|').map((x) => x.trim())) : [];
  const testimonials = c.home_testimonials ? lines(c.home_testimonials.body).map((l) => l.split('|').map((x) => x.trim())) : [];
  const serviceFacts = [
    catalog.features.onlineCheckout && { icon: IconShield, t: 'Secure online payment', d: 'Pay by UPI, card or net banking through Razorpay.' },
    catalog.features.whatsapp && { icon: IconChat, t: 'Order on WhatsApp', d: 'Send your cart to us on WhatsApp and we confirm the details with you.' },
    { icon: IconTruck, t: 'Track your order', d: 'Check your order status any time with your order ID and mobile number.' },
    { icon: IconBox, t: 'Clear pricing', d: 'MRP, selling price and delivery charges are shown before you pay.' }
  ].filter(Boolean) as { icon: typeof IconShield; t: string; d: string }[];

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-beige-100 via-beige-50 to-sage-100">
        <div className="container-x grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-2 lg:py-24">
          <div className="fade-up max-w-xl">
            <p className="eyebrow mb-4">Homecare Products</p>
            <h1 className="h-display text-4xl leading-[1.08] sm:text-5xl lg:text-6xl">{c.home_hero_title?.body || s.BUSINESS_NAME || 'Om Senthuraa Homecare Products'}</h1>
            <p className="mt-5 text-lg leading-relaxed text-charcoal-700">{c.home_hero_subtitle?.body || s.TAGLINE || 'Browse our range and order online or through WhatsApp.'}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/shop/" className="btn-primary px-7 py-3 text-base">Shop Now <IconArrow className="h-4 w-4" /></Link>
              <Link href="/categories/" className="btn-outline px-7 py-3 text-base">Browse categories</Link>
            </div>
          </div>
          <div className="relative mx-auto aspect-[4/3] w-full max-w-xl overflow-hidden rounded-[2rem] bg-white shadow-lift ring-1 ring-forest-900/5">
            <ProductImage refStr={heroImg} alt={heroCat ? heroCat.name + ' range' : (s.BUSINESS_NAME || 'Our products')} priority sizes="(min-width:1024px) 50vw, 100vw" />
          </div>
        </div>
      </section>

      {catalog.categories.length > 0 && (
        <Section eyebrow="Explore" title="Shop by category" link={{ href: '/categories/', label: 'All categories' }}>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {catalog.categories.map((cat) => {
              const img = cat.image || catalog.products.find((p) => p.categoryId === cat.id)?.images[0];
              return (
                <Link key={cat.id} href={`/c/${cat.slug}/`} className="group card relative aspect-[4/5] overflow-hidden">
                  <div className="absolute inset-0 transition duration-500 group-hover:scale-105"><ProductImage refStr={img} alt={cat.name} /></div>
                  <div className="absolute inset-0 bg-gradient-to-t from-forest-950/75 via-forest-950/10 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                    <h3 className="font-display text-xl font-semibold">{cat.name}</h3>
                    <p className="text-sm text-sage-200">{cat.count} product{cat.count === 1 ? '' : 's'}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </Section>
      )}

      {best.length > 0 && <Section eyebrow="Customer favourites" title="Best sellers" link={{ href: '/shop/?sort=popular', label: 'View all' }}><Grid products={best.slice(0, 4)} /></Section>}
      {newest.length > 0 && <Section eyebrow="Just in" title="New arrivals" link={{ href: '/shop/?sort=newest', label: 'View all' }}><Grid products={newest.slice(0, 4)} /></Section>}

      {offers.length > 0 && (
        <section className="container-x mt-16">
          <div className="rounded-[2rem] bg-forest-800 px-6 py-10 text-center text-white sm:px-12">
            <p className="eyebrow mb-3 text-sage-300">Special offers</p>
            <ul className="space-y-2 font-display text-xl sm:text-2xl">{offers.map((o, i) => <li key={i}>{o}</li>)}</ul>
          </div>
        </section>
      )}

      {(featured.length > 0 || (best.length === 0 && newest.length === 0 && catalog.products.length > 0)) && (
        <Section eyebrow="Our range" title={featured.length ? 'Featured products' : 'Our products'} link={{ href: '/shop/', label: 'Shop all' }}>
          <Grid products={(featured.length ? featured : catalog.products).slice(0, 8)} />
        </Section>
      )}

      {catalog.products.length === 0 && (
        <section className="container-x mt-16">
          <div className="card px-6 py-12 text-center">
            <IconLeaf className="mx-auto h-10 w-10 text-sage-400" />
            <h2 className="h-display mt-3 text-2xl">Our online catalogue is being prepared</h2>
            <p className="mx-auto mt-2 max-w-md text-charcoal-700">Products will appear here shortly.{catalog.features.whatsapp ? ' Meanwhile you can reach us on WhatsApp.' : ''}</p>
          </div>
        </section>
      )}

      <Section eyebrow="Why shop with us" title={c.home_why_choose_us?.title && why.length ? c.home_why_choose_us.title : 'Why choose us'}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(why.length ? why.map(([t, d]) => ({ icon: IconLeaf, t, d: d || '' })) : serviceFacts).map((f, i) => (
            <div key={i} className="card p-6">
              <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-sage-100 text-forest-800"><f.icon className="h-5 w-5" /></span>
              <h3 className="font-display text-lg font-semibold text-forest-900">{f.t}</h3>
              {f.d && <p className="mt-1.5 text-sm leading-relaxed text-charcoal-700">{f.d}</p>}
            </div>
          ))}
        </div>
      </Section>

      {testimonials.length > 0 && (
        <Section eyebrow="Kind words" title="What our customers say">
          <div className="grid gap-4 md:grid-cols-3">
            {testimonials.map(([who, quote], i) => (
              <figure key={i} className="card p-6"><blockquote className="font-display text-lg leading-relaxed text-forest-900">“{quote}”</blockquote><figcaption className="mt-4 text-sm font-semibold text-charcoal-700">{who}</figcaption></figure>
            ))}
          </div>
        </Section>
      )}

      {catalog.features.whatsapp && (
        <section className="container-x mt-16 sm:mt-20">
          <div className="flex flex-col items-start gap-6 rounded-[2rem] bg-gradient-to-br from-sage-200 to-sage-100 p-8 sm:flex-row sm:items-center sm:justify-between sm:p-12">
            <div className="max-w-xl">
              <h2 className="h-display text-2xl sm:text-3xl">Prefer to order on WhatsApp?</h2>
              <p className="mt-2 text-charcoal-700">Add products to your cart and tap “Order on WhatsApp”. We will confirm stock, delivery and the final amount with you before your order is placed.</p>
            </div>
            <a href={`https://wa.me/${s.WHATSAPP_NUMBER}?text=${encodeURIComponent('Hello ' + s.BUSINESS_NAME + ', I would like to know more about your products.')}`} target="_blank" rel="noopener noreferrer" className="btn-whatsapp px-7 py-3 text-base">
              <IconWhatsApp /> Chat with us
            </a>
          </div>
        </section>
      )}

      {catalog.features.newsletter && <Newsletter />}
    </>
  );
}

function Newsletter() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | string>('idle');
  return (
    <section className="container-x mt-16">
      <div className="card flex flex-col gap-4 p-8 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="h-display text-2xl">Stay in touch</h2><p className="text-charcoal-700">Get news about new products and offers.</p></div>
        {state === 'done' ? <p className="font-semibold text-forest-700">Thank you for subscribing.</p> : (
          <form className="flex w-full max-w-md gap-2" onSubmit={async (e) => {
            e.preventDefault(); setState('busy');
            try { await api('newsletter.subscribe', { email }, { mutating: true }); setState('done'); } catch (err) { setState((err as Error).message); }
          }}>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email" className="input" aria-label="Email" />
            <input type="text" name="website" className="hidden" tabIndex={-1} autoComplete="off" />
            <button className="btn-primary" disabled={state === 'busy'}>Subscribe</button>
          </form>
        )}
        {state !== 'idle' && state !== 'busy' && state !== 'done' && <p className="text-sm text-red-700">{state}</p>}
      </div>
    </section>
  );
}
