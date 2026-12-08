import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ContentPage from '@/components/ContentPage';
import { POLICY_PAGES } from '@/lib/catalog';

export function generateStaticParams() { return Object.keys(POLICY_PAGES).map((key) => ({ key })); }

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const p = POLICY_PAGES[(await params).key];
  return p ? { title: p.title, alternates: { canonical: `/policies/${(await params).key}/` } } : {};
}

export default async function PolicyPage({ params }: { params: Promise<{ key: string }> }) {
  const p = POLICY_PAGES[(await params).key];
  if (!p) notFound();
  return <ContentPage contentKey={p.key} title={p.title} />;
}
