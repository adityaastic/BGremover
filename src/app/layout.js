import { Instrument_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ToastProvider';
import SiteShell from '@/components/SiteShell';
import { getCustomerSession } from '@/lib/customer-auth';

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

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'TSW Auto AI — Remove. Replace. Transform.',
    template: '%s | TSW Auto AI',
  },
  description:
    'Instant AI background removal and studio backdrop replacement built exclusively for cars and motorcycles. First 2 images free.',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: 'TSW Auto AI',
    title: 'TSW Auto AI — Remove. Replace. Transform.',
    description:
      'Remove backgrounds and place cars and motorcycles into studio showrooms in seconds.',
    images: [
      {
        url: '/images/showcase/hero-porsche-after.webp',
        width: 1280,
        height: 800,
        alt: 'TSW Auto AI — Automotive Background Studio',
      },
    ],
  },
};

export default async function RootLayout({ children }) {
  const user = await getCustomerSession().catch(() => null);

  return (
    <html
      lang="en"
      className={`${instrumentSans.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-bg text-text-primary antialiased">
        <ToastProvider>
          <SiteShell initialUser={user}>{children}</SiteShell>
        </ToastProvider>
      </body>
    </html>
  );
}
