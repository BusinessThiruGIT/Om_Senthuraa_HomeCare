'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useCatalog } from '@/components/Providers';
import ProductCard from '@/components/ProductCard';
import ProductImage from '@/components/ProductImage';
import { IconArrow, IconBox, IconLeaf, IconShield, IconTruck, IconWhatsApp } from '@/components/Icons';
import { lines } from '@/lib/format';
import { api } from '@/lib/api';
import { hasArt, hasImage } from '@/lib/images';
import ArtBg from '@/components/ArtBg';
import { productPath } from '@/lib/catalog';
import type { Product } from '@/lib/types';

function Section({ eyebrow, title, link, children, className = '' }: { eyebrow?: string; title: string; link?: { href: string; label: string }; children: React.ReactNode; className?: string }) {
  return (
    <section className={`container-x section-y ${className}`}>
      <div className="mb-6 flex items-end justify-between gap-4 sm:mb-8">
        <div>{eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}<h2 className="h-display text-[26px] sm:text-[34px]">{title}</h2></div>
        {link && <Link href={link.href} className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-forest-800 transition-all hover:gap-2.5">{link.label}<IconArrow className="h-4 w-4" /></Link>}
      </div>
      {children}
    </section>
  );
}

const Grid = ({ products }: { products: Product[] }) => (
  <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">{products.map((p, i) => <ProductCard key={p.id} p={p} priority={i < 2} />)}</div>
);

const plural = (n: number, w = 'product') => `${n} ${w}${n === 1 ? '' : 's'}`;

export default function HomeClient() {
  const { catalog } = useCatalog();
  const s = catalog.settings, c = catalog.content, f = catalog.features;
  const byId = new Map(catalog.products.map((p) => [p.id, p]));
  const best = catalog.bestSellers.map((id) => byId.get(id)).filter(Boolean) as Product[];
  const newest = catalog.products.filter((p) => p.newArrival).slice(0, 8);
  const featured = catalog.products.filter((p) => p.featured).slice(0, 8);
  const cats = catalog.categories.filter((x) => x.count > 0);
  // One pass: first product photo per category (used when a category has no photo of its own).
  const firstPhoto = new Map<string, string>();
  for (const p of catalog.products) if (!firstPhoto.has(p.categoryId) && hasImage(p.images[0])) firstPhoto.set(p.categoryId, p.images[0]);
  const catById = new Map(catalog.categories.map((x) => [x.id, x]));
  const catImg = (id: string) => { const cat = catById.get(id); return (cat && hasImage(cat.image) ? cat.image : '') || firstPhoto.get(id) || ''; };
  const heroCat = catalog.categories.find((x) => hasImage(x.image)) || cats[0];
  const heroImg = heroCat ? catImg(heroCat.id) : '';
  // Two supporting photos for the collage, taken from other categories than the arch photo.
  const side = cats.filter((x) => x.id !== heroCat?.id)
    .map((x) => catalog.products.find((p) => p.categoryId === x.id && hasImage(p.images[0])))
    .filter(Boolean).slice(0, 2) as Product[];
  const rowCats = [...cats].sort((a, b) => b.count - a.count).slice(0, 2);
  const heroArt = hasArt('hero-desktop') || hasArt('hero-mobile');
  const bannerCats =cats.filter((x) => !rowCats.includes(x)).slice(0, 2);
  const offers = c.home_offers ? lines(c.home_offers.body) : [];
  const why = c.home_why_choose_us ? lines(c.home_why_choose_us.body).map((l) => l.split('|').map((x) => x.trim())) : [];
  const testimonials = c.home_testimonials ? lines(c.home_testimonials.body).map((l) => l.split('|').map((x) => x.trim())) : [];
  const waLink = f.whatsapp ? `https://wa.me/${s.WHATSAPP_NUMBER}?text=${encodeURIComponent('Hello ' + (s.BUSINESS_NAME || '') + ', I would like to know more about your products.')}` : '';
  const serviceFacts = [
    { icon: IconBox, t: 'Clear pricing', d: 'MRP, selling price and delivery charges are shown before you pay.' },
    f.onlineCheckout && { icon: IconShield, t: 'Secure online payment', d: 'Pay by UPI, card or net banking through Razorpay.' },
    f.whatsapp && { icon: IconWhatsApp, t: 'Order on WhatsApp', d: 'Send your cart to us and we confirm the details with you.' },
    { icon: IconTruck, t: 'Track your order', d: 'Your order ID and mobile number, any time.' }
  ].filter(Boolean) as { icon: typeof IconShield; t: string; d: string }[];
  const payStep = f.onlineCheckout && f.whatsapp ? ['Pay online or WhatsApp us', 'Pay securely with UPI, cards or net banking – or send your cart to us on WhatsApp.']
    : f.onlineCheckout ? ['Pay securely online', 'Pay with UPI, cards or net banking through Razorpay.']
    : f.whatsapp ? ['Send your order on WhatsApp', 'We confirm stock, delivery and the final amount with you.'] : null;
  const steps = [
    ['Choose your products', 'Browse by category or search. Prices and delivery charges are shown upfront.'],
    payStep,
    ['Track to your door', 'Use your order ID and mobile number to check the status any time.']
  ].filter(Boolean) as string[][];

  return (
    <>
      {/* Hero – temple-arch collage */}
      <section className="relative overflow-hidden bg-[linear-gradient(160deg,var(--color-beige-100),var(--color-beige-50)_55%,var(--color-sage-100))]">
        {heroArt && (
          <>
            <ArtBg name="hero-desktop" mobile="hero-mobile" priority />
            {/* keeps the headline readable over the art: top-down on mobile, left-to-right on desktop */}
            <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(243,237,226,.95),rgba(243,237,226,.82)_50%,rgba(243,237,226,.45))] lg:bg-[linear-gradient(90deg,rgba(243,237,226,.97),rgba(243,237,226,.88)_42%,rgba(243,237,226,.25)_72%,rgba(243,237,226,0))]" />
          </>
        )}
        <div className="container-x relative grid items-center gap-8 py-8 sm:py-14 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-20">
          <div className="max-w-xl">
            {cats.length > 0 && <p className="eyebrow text-[11px] sm:text-xs">{cats.map((x) => x.name).join(' · ')}</p>}
            <h1 className="h-display mt-3 text-[36px] leading-[1.06] sm:mt-4 sm:text-5xl lg:text-[60px]">{c.home_hero_title?.body || s.BUSINESS_NAME || 'Om Senthuraa Homecare Products'}</h1>
            <p className="mt-4 text-[15px] leading-relaxed text-charcoal-700 sm:mt-5 sm:text-lg">{c.home_hero_subtitle?.body || s.TAGLINE || 'Browse our range and order online or through WhatsApp.'}</p>
            <div className="mt-7 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:flex-wrap sm:gap-3">
              <Link href="/shop/" className="btn-primary px-7 py-3.5 text-base">Shop all products <IconArrow className="h-4 w-4" /></Link>
              {waLink
                ? <a href={waLink} target="_blank" rel="noopener noreferrer" className="btn-wa-outline px-6 py-3.5 text-base"><IconWhatsApp className="h-5 w-5" /> Order on WhatsApp</a>
                : <Link href="/categories/" className="btn-outline px-7 py-3.5 text-base">Browse categories</Link>}
            </div>
            <ul className="mt-8 hidden flex-wrap gap-x-7 gap-y-2 text-sm text-charcoal-700 sm:flex">
              {f.onlineCheckout && <li className="flex items-center gap-2"><IconShield className="h-5 w-5 text-forest-600" />Secure payment</li>}
              <li className="flex items-center gap-2"><IconTruck className="h-5 w-5 text-forest-600" />Delivered to your door</li>
              <li className="flex items-center gap-2"><IconBox className="h-5 w-5 text-forest-600" />Track every order</li>
            </ul>
          </div>
          <div className="relative mx-auto h-[300px] w-full max-w-[340px] sm:h-[480px] sm:max-w-[520px] lg:h-[540px]">
            <div className="absolute left-1/2 top-0 hidden h-[96%] w-[72%] -translate-x-1/2 rounded-b-[28px] rounded-t-[999px] border-[3px] border-gold-500 bg-forest-800 sm:block" />
            <div className="absolute left-[8%] top-0 h-[95%] w-[68%] overflow-hidden rounded-b-[16px] rounded-t-[999px] shadow-[0_0_0_5px_var(--color-beige-50),0_0_0_6.5px_var(--color-gold-500)] sm:left-1/2 sm:top-[5%] sm:h-[82%] sm:w-[62%] sm:-translate-x-1/2 sm:rounded-b-[20px] sm:shadow-none">
              <ProductImage refStr={heroImg} alt={heroCat ? heroCat.name : (s.BUSINESS_NAME || 'Our products')} priority sizes="(min-width:1024px) 34vw, 70vw" />
            </div>
            {side[0] && (
              <Link href={productPath(side[0])} aria-label={side[0].name} className="absolute bottom-0 right-0 w-[36%] overflow-hidden rounded-[16px] border-[5px] border-white shadow-lift sm:bottom-[5%] sm:left-0 sm:right-auto sm:w-[34%] sm:border-[6px]">
                <div className="aspect-[4/5]"><ProductImage refStr={side[0].images[0]} alt={side[0].name} sizes="200px" /></div>
              </Link>
            )}
            {side[1] && (
              <Link href={productPath(side[1])} aria-label={side[1].name} className="absolute bottom-0 right-0 hidden w-[30%] overflow-hidden rounded-[16px] border-[6px] border-white shadow-lift sm:block">
                <div className="aspect-[4/5]"><ProductImage refStr={side[1].images[0]} alt={side[1].name} sizes="200px" /></div>
              </Link>
            )}
          </div>
        </div>
      </section>

      {cats.length > 0 && (
        <Section eyebrow="Explore" title="Shop by category" link={{ href: '/categories/', label: 'All categories' }}>
          <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
            {cats.map((cat) => (
              <Link key={cat.id} href={`/c/${cat.slug}/`} className="group card flex flex-col overflow-hidden transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
                <div className="aspect-[4/3] overflow-hidden bg-beige-100 sm:aspect-[5/4]">
                  <div className="h-full w-full transition duration-500 group-hover:scale-105"><ProductImage refStr={catImg(cat.id)} alt={cat.name} sizes="(min-width:1024px) 25vw, 50vw" /></div>
                </div>
                <div className="flex flex-1 flex-col p-3.5 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-base font-semibold leading-snug text-forest-900 sm:text-xl">{cat.name}</h3>
                    <IconArrow className="mt-1 hidden h-5 w-5 shrink-0 text-forest-800 transition group-hover:translate-x-1 sm:block" />
                  </div>
                  <p className="mt-1 text-xs text-charcoal-500 sm:text-sm">{cat.description ? <span className="hidden sm:inline">{cat.description} · </span> : null}{plural(cat.count)}</p>
                </div>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {best.length > 0 && <Section eyebrow="Customer favourites" title="Best sellers" link={{ href: '/shop/?sort=popular', label: 'View all' }}><Grid products={best.slice(0, 4)} /></Section>}
      {newest.length > 0 && <Section eyebrow="Just in" title="New arrivals" link={{ href: '/shop/?sort=newest', label: 'View all' }}><Grid products={newest.slice(0, 4)} /></Section>}
      {featured.length > 0 && <Section eyebrow="Our picks" title="Featured products" link={{ href: '/shop/', label: 'Shop all' }}><Grid products={featured.slice(0, 4)} /></Section>}

      {rowCats.length > 0 && <div className="container-x section-y"><div className="kolam" aria-hidden="true"><span /></div></div>}

      {rowCats[0] && (
        <Section className="!mt-10 sm:!mt-12" eyebrow="From our range" title={rowCats[0].name} link={{ href: `/c/${rowCats[0].slug}/`, label: `View all ${rowCats[0].count}` }}>
          <Grid products={catalog.products.filter((p) => p.categoryId === rowCats[0].id).slice(0, 4)} />
        </Section>
      )}

      {payStep && (
        <section className="container-x section-y">
          <div className="relative overflow-hidden rounded-[22px] bg-forest-900 p-6 text-white sm:rounded-[28px] sm:p-12">
            <ArtBg name="band-forest" sizes="(min-width:1280px) 1200px, 100vw" className="opacity-25" />
            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div><p className="eyebrow text-gold-500">Simple ordering</p><h2 className="mt-2 font-display text-2xl font-semibold sm:text-[34px]">Order your way</h2></div>
              <Link href="/shop/" className="btn-gold hidden px-6 py-3 sm:inline-flex">Start shopping</Link>
            </div>
            <ol className="relative mt-6 grid gap-3 sm:mt-8 sm:gap-6 md:grid-cols-3">
              {steps.map(([t, d], i) => (
                <li key={t} className="flex gap-4 rounded-[18px] border border-white/10 bg-white/[0.06] p-4 sm:block sm:rounded-[20px] sm:p-6">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-500 font-bold text-forest-950">{i + 1}</span>
                  <div><h3 className="font-display text-lg font-semibold sm:mt-4 sm:text-xl">{t}</h3><p className="mt-1 text-sm leading-relaxed text-sage-200 sm:mt-2 sm:text-[15px]">{d}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {bannerCats.length > 0 && (
        <section className="container-x section-y">
          <div className={`grid gap-4 sm:gap-6 ${bannerCats.length > 1 ? 'lg:grid-cols-[1.2fr_1fr]' : ''}`}>
            <Link href={`/c/${bannerCats[0].slug}/`} className="group relative flex overflow-hidden rounded-[22px] bg-[linear-gradient(120deg,#7a2c12,#b4521f)] text-white shadow-soft">
              {hasArt(`cat-${bannerCats[0].slug}`) && (
                <>
                  <ArtBg name={`cat-${bannerCats[0].slug}`} sizes="(min-width:1024px) 55vw, 100vw" className="transition duration-500 group-hover:scale-105" />
                  <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(110deg,rgba(122,44,18,.94),rgba(122,44,18,.82)_50%,rgba(180,82,31,.45))]" />
                </>
              )}
              <div className="relative flex flex-1 flex-col justify-center p-6 sm:p-11">
                <p className="eyebrow text-gold-100">{plural(bannerCats[0].count)}</p>
                <h2 className="mt-2 font-display text-2xl font-semibold leading-tight sm:text-[34px]">{bannerCats[0].name}</h2>
                {bannerCats[0].description && <p className="mt-3 text-sm leading-relaxed text-[#fde9d8] sm:text-base">{bannerCats[0].description}</p>}
                <span className="btn mt-5 w-fit bg-white text-[#7a2c12] group-hover:bg-beige-50 sm:mt-6">Shop now <IconArrow className="h-4 w-4" /></span>
              </div>
              <div className="relative hidden w-[38%] sm:block"><ProductImage refStr={catImg(bannerCats[0].id)} alt={bannerCats[0].name} sizes="300px" /></div>
            </Link>
            {bannerCats[1] && (
              <Link href={`/c/${bannerCats[1].slug}/`} className="group relative block min-h-[240px] overflow-hidden rounded-[22px] shadow-soft">
                <div className="absolute inset-0 transition duration-500 group-hover:scale-105">
                  {/* the real category photo wins; mood art only fills in when there is none */}
                  {!hasImage(catImg(bannerCats[1].id)) && hasArt(`cat-${bannerCats[1].slug}`)
                    ? <ArtBg name={`cat-${bannerCats[1].slug}`} sizes="(min-width:1024px) 40vw, 100vw" />
                    : <ProductImage refStr={catImg(bannerCats[1].id)} alt={bannerCats[1].name} sizes="(min-width:1024px) 40vw, 100vw" />}
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-forest-950/90 to-transparent p-6 pt-16 sm:p-7 sm:pt-20">
                  <h3 className="font-display text-2xl font-semibold text-white sm:text-[26px]">{bannerCats[1].name}</h3>
                  <span className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-gold-100">Explore {plural(bannerCats[1].count)} <IconArrow className="h-4 w-4" /></span>
                </div>
              </Link>
            )}
          </div>
        </section>
      )}

      {rowCats[1] && (
        <Section eyebrow="From our range" title={rowCats[1].name} link={{ href: `/c/${rowCats[1].slug}/`, label: `View all ${rowCats[1].count}` }}>
          <Grid products={catalog.products.filter((p) => p.categoryId === rowCats[1].id).slice(0, 4)} />
        </Section>
      )}

      {offers.length > 0 && (
        <section className="container-x section-y">
          <div className="relative overflow-hidden rounded-[22px] border border-gold-100 bg-gold-50 px-6 py-10 text-center sm:px-12">
            <ArtBg name="festive" sizes="(min-width:1280px) 1200px, 100vw" className="opacity-20" />
            <p className="eyebrow relative mb-3">Special offers</p>
            <ul className="relative space-y-2 font-display text-xl text-forest-900 sm:text-2xl">{offers.map((o, i) => <li key={i}>{o}</li>)}</ul>
          </div>
        </section>
      )}

      {catalog.products.length === 0 && (
        <section className="container-x section-y">
          <div className="card px-6 py-12 text-center">
            <IconLeaf className="mx-auto h-10 w-10 text-sage-400" />
            <h2 className="h-display mt-3 text-2xl">Our online catalogue is being prepared</h2>
            <p className="mx-auto mt-2 max-w-md text-charcoal-700">Products will appear here shortly.{f.whatsapp ? ' Meanwhile you can reach us on WhatsApp.' : ''}</p>
          </div>
        </section>
      )}

      {/* Trust points */}
      <section className="section-y bg-beige-100 py-10 sm:py-14">
        <div className="container-x">
          {why.length > 0 && <h2 className="h-display mb-6 text-2xl sm:text-3xl">{c.home_why_choose_us?.title || 'Why choose us'}</h2>}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {(why.length ? why.map(([t, d]) => ({ icon: IconLeaf, t, d: d || '' })) : serviceFacts).map((x, i) => (
              <div key={i} className="flex items-start gap-4">
                <span className="icon-tile"><x.icon className="h-6 w-6" /></span>
                <div><h3 className="font-semibold text-forest-900">{x.t}</h3>{x.d && <p className="mt-1 text-sm leading-relaxed text-charcoal-500">{x.d}</p>}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {testimonials.length > 0 && (
        <Section eyebrow="Kind words" title="What our customers say">
          <div className="grid gap-4 md:grid-cols-3">
            {testimonials.map(([who, quote], i) => (
              <figure key={i} className="card p-6"><blockquote className="font-display text-lg leading-relaxed text-forest-900">“{quote}”</blockquote><figcaption className="mt-4 text-sm font-semibold text-charcoal-700">{who}</figcaption></figure>
            ))}
          </div>
        </Section>
      )}

      {waLink && (
        <section className="container-x section-y">
          <div className="card flex flex-col items-start gap-5 bg-[linear-gradient(90deg,#e7f6ec,#fff)] p-6 sm:flex-row sm:items-center sm:gap-7 sm:p-10">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-wa-500 text-white sm:h-[72px] sm:w-[72px]"><IconWhatsApp className="h-7 w-7 sm:h-9 sm:w-9" /></span>
            <div className="flex-1"><h2 className="h-display text-2xl sm:text-[28px]">Prefer to talk to us?</h2><p className="mt-1.5 text-charcoal-500 sm:text-base">Send your list on WhatsApp – we confirm stock, delivery and the total before you pay.</p></div>
            <a href={waLink} target="_blank" rel="noopener noreferrer" className="btn-whatsapp px-7 py-3.5 text-base"><IconWhatsApp className="h-5 w-5" /> Chat on WhatsApp</a>
          </div>
        </section>
      )}

      {f.newsletter && <Newsletter />}
      <div className="h-16 sm:h-24" />
    </>
  );
}

function Newsletter() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | string>('idle');
  return (
    <section className="container-x section-y">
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
