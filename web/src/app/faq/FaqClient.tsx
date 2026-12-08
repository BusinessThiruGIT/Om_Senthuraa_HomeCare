'use client';
import Link from 'next/link';
import { useCatalog } from '@/components/Providers';
import { parseFaq } from '@/lib/faq';

export default function FaqClient() {
  const { catalog } = useCatalog();
  const b = catalog.content.faq;
  const items = b ? parseFaq(b.body) : [];
  return (
    <div className="container-x max-w-3xl py-10 sm:py-16">
      <h1 className="h-display text-4xl">Frequently asked questions</h1>
      {items.length > 0 && !b?.approved && <p className="mt-6 rounded-xl bg-gold-500/15 px-4 py-3 text-sm text-[#7a5518]">These answers are a draft awaiting review by the business.</p>}
      {items.length ? (
        <div className="mt-8 divide-y divide-sage-200 border-y border-sage-200">
          {items.map((i) => (
            <details key={i.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-forest-900">{i.q}<span className="text-xl transition group-open:rotate-45">+</span></summary>
              <p className="mt-3 whitespace-pre-line text-charcoal-700">{i.a}</p>
            </details>
          ))}
        </div>
      ) : <p className="mt-8 text-charcoal-700">Answers are being prepared.</p>}
      <p className="mt-8 text-charcoal-700">Have another question? <Link href="/contact/" className="font-semibold text-forest-700 underline">Contact us</Link>.</p>
    </div>
  );
}
