'use client';
import { useCatalog } from './Providers';
import RichText from './RichText';
import { dateLabel } from '@/lib/format';

/** Policy / legal text written by the owner. Shows a clear notice until the owner marks it reviewed. */
export default function ContentPage({ contentKey, title }: { contentKey: string; title: string }) {
  const { catalog } = useCatalog();
  const b = catalog.content[contentKey];
  return (
    <div className="container-x max-w-3xl py-10 sm:py-16">
      <h1 className="h-display text-4xl">{b?.title || title}</h1>
      {b?.updatedAt && b.body && <p className="mt-2 text-sm text-charcoal-500">Last updated {dateLabel(b.updatedAt)}</p>}
      {b && b.body && !b.approved && <p className="mt-6 rounded-xl bg-gold-500/15 px-4 py-3 text-sm text-[#7a5518]">This policy is a draft awaiting review by the business. Contact us if you have a question about it.</p>}
      {b?.body ? <RichText text={b.body} className="mt-8" /> : <p className="mt-8 text-charcoal-700">This page is being prepared. Please contact us if you need this information now.</p>}
    </div>
  );
}
