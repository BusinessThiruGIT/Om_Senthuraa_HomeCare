import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/catalog';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin/', '/cart/', '/checkout/', '/order/'] },
    sitemap: SITE_URL ? `${SITE_URL}/sitemap.xml` : undefined
  };
}
