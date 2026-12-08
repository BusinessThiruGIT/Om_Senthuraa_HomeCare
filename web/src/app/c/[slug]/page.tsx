import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ShopClient from '../../shop/ShopClient';
import { buildCatalog } from '@/lib/catalog';

const PLACEHOLDER = '_none';

export function generateStaticParams() {
  const list = buildCatalog.categories.map((c) => ({ slug: c.slug }));
  return list.length ? list : [{ slug: PLACEHOLDER }]; // static export needs at least one page
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const c = buildCatalog.categories.find((x) => x.slug === slug);
  if (!c) return { title: 'Category', robots: { index: false } };
  return { title: c.name, description: c.description || `Shop ${c.name} products online or order on WhatsApp.`, alternates: { canonical: `/c/${c.slug}/` } };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = buildCatalog.categories.find((x) => x.slug === slug);
  if (!c) notFound();
  return <Suspense><ShopClient categorySlug={c.slug} title={c.name} description={c.description} /></Suspense>;
}
