import { Instrument_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ToastProvider';
import SiteShell from '@/components/SiteShell';
import { getWebsiteSettings } from '@/lib/data';

const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-instrument-sans',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export async function generateMetadata() {
  const settings = await getWebsiteSettings().catch(() => null);
  const title =
    settings?.seo?.defaultTitle ||
    'Digi5 Studios — Professional Photo Editing & Post-Production Services';
  const description =
    settings?.seo?.defaultDescription ||
    '17+ years. 100K images/month. E-commerce, ghost mannequin, clipping path, automotive, fashion, and real estate photo editing delivered in 24 hours.';

  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: title,
      template: '%s | Digi5 Studios',
    },
    description,
    alternates: {
      canonical: '/',
    },
    openGraph: {
      type: 'website',
      siteName: 'Digi5 Studios',
      title,
      description,
      images: [{ url: '/images/showcase/hero-after.jpg', width: 840, height: 1050, alt: 'Digi5 Studios Photo Editing' }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function RootLayout({ children }) {
  const settings = await getWebsiteSettings().catch(() => null);

  const orgJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: settings?.legalName || 'A&M Digi5 Studios Pvt Ltd',
    alternateName: 'Digi5 Studios',
    url: SITE_URL,
    foundingDate: '2009',
    email: settings?.contactEmail || 'reachus@digi5studios.com',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'New Delhi',
      addressCountry: 'IN',
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: settings?.trustpilotRating || '4.3',
      bestRating: '5',
      ratingCount: '128',
    },
  };

  return (
    <html
      lang="en"
      className={`${instrumentSans.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-bg text-text-primary antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
        <ToastProvider>
          <SiteShell settings={settings}>{children}</SiteShell>
        </ToastProvider>
      </body>
    </html>
  );
}
