import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ProductDetail from '@/components/ProductDetail';
import { buildCatalog, businessName, SITE_URL } from '@/lib/catalog';
import { imageFor } from '@/lib/images';

const PLACEHOLDER = '_none';
const find = (slug: string) => buildCatalog.products.find((p) => p.slug === slug);

export function generateStaticParams() {
  const list = buildCatalog.products.map((p) => ({ slug: p.slug }));
  return list.length ? list : [{ slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = find((await params).slug);
  if (!p) return { title: 'Product', robots: { index: false } };
  const img = imageFor(p.images[0]);
  const desc = (p.shortDescription || `${p.name}${p.packageSize ? ' (' + p.packageSize + ')' : ''} from ${businessName()}.${p.comingSoon ? ' Coming soon.' : ' Price ₹' + p.price + (p.mrp > p.price ? ', MRP ₹' + p.mrp : '') + '.'}`).slice(0, 160);
  return {
    title: `${p.name}${p.packageSize ? ' – ' + p.packageSize : ''}`,
    description: desc,
    alternates: { canonical: `/p/${p.slug}/` },
    openGraph: { type: 'website', title: p.name, description: desc, url: `/p/${p.slug}/`, images: img ? [{ url: img.src, width: img.width, height: img.height, alt: p.name }] : undefined }
  };
}

function productJsonLd(slug: string) {
  const p = find(slug)!;
  const img = imageFor(p.images[0]);
  const data = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.sku || undefined, category: p.categoryName,
    description: p.shortDescription || p.description || undefined,
    image: img ? [(SITE_URL || '') + img.src] : undefined,
    brand: { '@type': 'Brand', name: businessName() },
    offers: p.comingSoon ? undefined : {
      '@type': 'Offer', priceCurrency: 'INR', price: p.price, url: SITE_URL ? `${SITE_URL}/p/${p.slug}/` : undefined,
      availability: p.stock === 'out' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock', itemCondition: 'https://schema.org/NewCondition'
    }
  };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = find(slug);
  if (!p) notFound();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: productJsonLd(slug) }} />
      <ProductDetail initial={p} slug={slug} />
    </>
  );
}
