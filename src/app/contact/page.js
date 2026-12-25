import { Mail, MapPin, Clock, MessageCircle } from 'lucide-react';
import ContactFormClient from '@/components/ContactFormClient';
import { getWebsiteSettings } from '@/lib/data';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Contact Us & Book a Studio Demo',
  description:
    'Reach Digi5 Studios in New Delhi for custom bulk photo editing quotes, SFTP onboarding, NDA setup, or a 30-minute one-on-one studio demo.',
  alternates: { canonical: '/contact' },
};

export default async function ContactPage() {
  const settings = await getWebsiteSettings();
  const email = settings?.contactEmail || 'reachus@digi5studios.com';
  const wa = settings?.whatsappNumber || '919718915322';

  return (
    <div className="hero-ambient pb-24">
      <section className="pt-12 pb-10 text-center">
        <div className="max-w-container mx-auto px-6">
          <span className="pill-badge mb-5">2-Hour Response SLA</span>
          <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-[-0.03em] text-text-primary">
            Let&apos;s talk about your <span className="text-accent">images</span>
          </h1>
          <p className="text-text-secondary text-base sm:text-lg mt-4 max-w-2xl mx-auto">
            Whether you process 100 or 100,000 images a month, our account managers are ready to
            build a tailored workflow for your brand.
          </p>
        </div>
      </section>

      <section>
        <div className="max-w-container mx-auto px-6 grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-8 items-start">
          <div className="space-y-4">
            <div className="digi-card p-6 flex items-start gap-4">
              <span className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/25 flex items-center justify-center text-accent shrink-0">
                <Mail className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base text-text-primary">Email Studio Desk</h2>
                <a href={`mailto:${email}`} className="text-sm text-accent hover:underline mt-1 block">
                  {email}
                </a>
                <p className="text-xs text-text-muted mt-1">
                  Replies within 2 hours (7 AM – 10 PM IST)
                </p>
              </div>
            </div>

            <div className="digi-card p-6 flex items-start gap-4">
              <span className="w-10 h-10 rounded-xl bg-whatsapp/15 border border-whatsapp/30 flex items-center justify-center text-whatsapp shrink-0">
                <MessageCircle className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base text-text-primary">WhatsApp Direct</h2>
                <a
                  href={`https://wa.me/${wa}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-whatsapp hover:underline mt-1 block"
                >
                  Chat on WhatsApp →
                </a>
                <p className="text-xs text-text-muted mt-1">Instant support for active orders &amp; quotes</p>
              </div>
            </div>

            <div className="digi-card p-6 flex items-start gap-4">
              <span className="w-10 h-10 rounded-xl bg-blue/10 border border-blue/25 flex items-center justify-center text-blue shrink-0">
                <MapPin className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base text-text-primary">Production Studio HQ</h2>
                <p className="text-sm text-text-secondary mt-1">
                  {settings?.legalName || 'A&M Digi5 Studios Pvt Ltd'}
                </p>
                <p className="text-xs text-text-muted mt-0.5">
                  New Delhi, India · Serving clients across 20+ countries
                </p>
              </div>
            </div>

            <div className="digi-card p-6 flex items-start gap-4">
              <span className="w-10 h-10 rounded-xl bg-purple/10 border border-purple/25 flex items-center justify-center text-purple shrink-0">
                <Clock className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base text-text-primary">Production Hours</h2>
                <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                  24/6 multi-shift retouching shifts with dedicated weekend coverage for enterprise
                  retainers and peak retail launches.
                </p>
              </div>
            </div>
          </div>

          <ContactFormClient />
        </div>
      </section>
    </div>
  );
}
