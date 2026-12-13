import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ShopClient from '../../shop/ShopClient';
import { buildCatalog, businessName } from '@/lib/catalog';
import { imageFor } from '@/lib/images';

const PLACEHOLDER = '_none';

export function generateStaticParams() {
  const list = buildCatalog.categories.map((c) => ({ slug: c.slug }));
  return list.length ? list : [{ slug: PLACEHOLDER }]; // static export needs at least one page
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const c = buildCatalog.categories.find((x) => x.slug === slug);
  if (!c) return { title: 'Category', robots: { index: false } };
  const name = businessName();
  const description = c.description || `Buy ${c.name} from ${name}, Chinnamanur, Theni. Made by us, sold direct. Shop online or order on WhatsApp.`;
  const firstProductImage = buildCatalog.products.find((p) => p.categorySlug === c.slug && imageFor(p.images?.[0]))?.images?.[0];
  const share = imageFor(c.image) || imageFor(firstProductImage);
  return {
    title: c.name,
    description,
    alternates: { canonical: `/c/${c.slug}/` },
    openGraph: { type: 'website', siteName: name, title: `${c.name} | ${name}`, description, locale: 'en_IN', url: `/c/${c.slug}/`, images: share ? [share.src] : undefined }
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = buildCatalog.categories.find((x) => x.slug === slug);
  if (!c) notFound();
  return <Suspense><ShopClient categorySlug={c.slug} title={c.name} description={c.description} /></Suspense>;
}
