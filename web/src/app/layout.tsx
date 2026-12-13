import type { Metadata, Viewport } from 'next';
import { Fraunces, Inter } from 'next/font/google';
import './globals.css';
import Providers from '@/components/Providers';
import DepthEffects from '@/components/DepthEffects';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import FloatingWhatsApp from '@/components/FloatingWhatsApp';
import StoreChrome from '@/components/StoreChrome';
import { buildCatalog, businessName, SITE_URL } from '@/lib/catalog';
import { imageFor, logoFor } from '@/lib/images';
import { preconnect } from 'react-dom';
import { API_URL } from '@/lib/api';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces', display: 'swap', weight: ['500', '600', '700'] });

const name = businessName();
const categoryList = buildCatalog.categories.map((c) => c.name.toLowerCase()).join(', ');
const desc = buildCatalog.settings.TAGLINE
  || `${name}, Chinnamanur, Theni: ${categoryList || 'homecare products'} made by us. Shop online or order on WhatsApp.`;
// Share preview (WhatsApp, Facebook) for pages without their own picture: the first category picture.
const defaultShare = imageFor(buildCatalog.categories.find((c) => imageFor(c.image))?.image);

export const metadata: Metadata = {
  metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
  title: { default: name, template: `%s | ${name}` },
  description: desc,
  applicationName: name,
  openGraph: { type: 'website', siteName: name, title: name, description: desc, locale: 'en_IN', images: defaultShare ? [defaultShare.src] : undefined },
  twitter: { card: 'summary_large_image' },
  robots: { index: true, follow: true },
  // Google Search Console ownership check for the workers.dev address (public token, not a secret).
  verification: { google: 'hpvKD64zSDzP3unPwVYBxry5XkjAW0DDX5crTGRnCik' },
  formatDetection: { telephone: false }
};

export const viewport: Viewport = { themeColor: '#1f4d3a', width: 'device-width', initialScale: 1 };

function orgJsonLd() {
  const s = buildCatalog.settings;
  const logo = logoFor(s.LOGO_URL);
  const data: Record<string, unknown> = { '@context': 'https://schema.org', '@type': 'Organization', name, url: SITE_URL || undefined };
  if (logo && SITE_URL) data.logo = logo.src.startsWith('http') ? logo.src : SITE_URL + logo.src;
  if (s.PHONE) data.telephone = s.PHONE;
  if (s.EMAIL) data.email = s.EMAIL;
  if (s.ADDRESS) data.address = { '@type': 'PostalAddress', streetAddress: s.ADDRESS, addressCountry: 'IN' };
  const same = [s.FACEBOOK_URL, s.INSTAGRAM_URL, s.YOUTUBE_URL].filter(Boolean);
  if (same.length) data.sameAs = same;
  return JSON.stringify(data);
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Every page fetches live prices from the API on load: open those connections early.
  // Apps Script answers with a redirect to script.googleusercontent.com, so warm that host too.
  if (API_URL) {
    preconnect(new URL(API_URL).origin, { crossOrigin: 'anonymous' });
    if (API_URL.includes('script.google.com')) preconnect('https://script.googleusercontent.com', { crossOrigin: 'anonymous' });
  }
  return (
    <html lang="en-IN" className={`${inter.variable} ${fraunces.variable}`}>
      <body className="min-h-screen antialiased">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: orgJsonLd() }} />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-full focus:bg-white focus:px-4 focus:py-2">Skip to content</a>
        <Providers>
          <StoreChrome><Header /></StoreChrome>
          <main id="main">{children}</main>
          <DepthEffects />
          <StoreChrome><Footer /><FloatingWhatsApp /></StoreChrome>
        </Providers>
      </body>
    </html>
  );
}
