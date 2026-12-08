import type { MetadataRoute } from 'next';
import { buildCatalog, POLICY_PAGES, SITE_URL } from '@/lib/catalog';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE_URL || 'http://localhost:3000';
  const now = buildCatalog.generatedAt ? new Date(buildCatalog.generatedAt.replace(' ', 'T')) : new Date();
  const fixed = ['/', '/shop/', '/categories/', '/about/', '/contact/', '/faq/', '/track/', ...Object.keys(POLICY_PAGES).map((k) => `/policies/${k}/`)];
  return [
    ...fixed.map((p) => ({ url: base + p, lastModified: now })),
    ...buildCatalog.categories.map((c) => ({ url: `${base}/c/${c.slug}/`, lastModified: now })),
    ...buildCatalog.products.map((p) => ({ url: `${base}/p/${p.slug}/`, lastModified: p.updatedAt ? new Date(p.updatedAt.replace(' ', 'T')) : now }))
  ];
}
