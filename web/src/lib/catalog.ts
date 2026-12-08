// Build-time catalogue (written by scripts/fetch-catalog.mjs). Server components use it for
// static pages + SEO; the client refreshes it from the API (see CatalogProvider).
import raw from '@/data/catalog.json';
import type { Catalog, Product } from './types';

export const buildCatalog = raw as unknown as Catalog;

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '');

export function businessName(c: Catalog = buildCatalog) { return c.settings.BUSINESS_NAME || 'Om Senthuraa Homecare Products'; }

export function productPath(p: Pick<Product, 'slug'>, built: Set<string> = builtSlugs) {
  return built.has(p.slug) ? `/p/${p.slug}/` : `/product/?s=${encodeURIComponent(p.slug)}`;
}

/** Slugs that have a pre-rendered page in this build. Newer products use the client-rendered fallback. */
export const builtSlugs = new Set(buildCatalog.products.map((p) => p.slug));
export const builtCategorySlugs = new Set(buildCatalog.categories.map((c) => c.slug));

export const POLICY_PAGES: Record<string, { key: string; title: string }> = {
  privacy: { key: 'policy_privacy', title: 'Privacy Policy' },
  terms: { key: 'policy_terms', title: 'Terms and Conditions' },
  shipping: { key: 'policy_shipping', title: 'Shipping Policy' },
  cancellation: { key: 'policy_cancellation', title: 'Cancellation Policy' },
  returns: { key: 'policy_returns', title: 'Return and Refund Policy' }
};
