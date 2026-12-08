'use client';
import Link from 'next/link';
import { useCatalog } from '@/components/Providers';
import RichText from '@/components/RichText';
import { businessName } from '@/lib/catalog';

const SECTIONS: [string, string][] = [['about_story', 'Our story'], ['about_mission', 'Our mission'], ['about_vision', 'Our vision'], ['about_philosophy', 'Our approach']];

/** Shows only text the owner has written and approved in the admin. Nothing here is invented. */
export default function AboutClient() {
  const { catalog } = useCatalog();
  const c = catalog.content;
  const intro = c.about_intro?.body;
  const blocks = SECTIONS.filter(([k]) => c[k]?.body);
  return (
    <div className="container-x py-10 sm:py-16">
      <p className="eyebrow">About us</p>
      <h1 className="h-display mt-2 text-4xl sm:text-5xl">{businessName(catalog)}</h1>
      {intro ? <RichText text={intro} className="mt-6 max-w-3xl text-lg" /> : (
        <p className="mt-6 max-w-3xl text-lg text-charcoal-700">
          {catalog.categories.length ? `Our range: ${catalog.categories.map((x) => x.name).join(', ')}. ` : ''}Browse the products in our shop, or contact us with any questions.
        </p>
      )}
      {blocks.length > 0 && (
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {blocks.map(([k, title]) => (
            <section key={k} className="card p-6"><h2 className="font-display text-2xl font-semibold text-forest-900">{c[k].title || title}</h2><RichText text={c[k].body} className="mt-3" /></section>
          ))}
        </div>
      )}
      <div className="mt-12 flex flex-wrap gap-3"><Link href="/shop/" className="btn-primary">Shop our products</Link><Link href="/contact/" className="btn-outline">Contact us</Link></div>
    </div>
  );
}
