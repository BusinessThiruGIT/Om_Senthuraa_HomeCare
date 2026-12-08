import type { Metadata } from 'next';
import FaqClient from './FaqClient';
import { buildCatalog } from '@/lib/catalog';
import { parseFaq } from '@/lib/faq';

export const metadata: Metadata = { title: 'Frequently asked questions', alternates: { canonical: '/faq/' } };

function faqJsonLd() {
  const b = buildCatalog.content.faq;
  const items = b?.approved ? parseFaq(b.body) : [];
  if (!items.length) return null;
  return JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })) }).replace(/</g, '\\u003c');
}

export default function FaqPage() {
  const ld = faqJsonLd();
  return <>{ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld }} />}<FaqClient /></>;
}
