import { BadgeDollarSign } from 'lucide-react';
import PricingOrderBuilder from '@/components/PricingOrderBuilder';
import { getPricingCatalog, getWebsiteSettings } from '@/lib/data';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Pricing & Custom Order Builder',
  description:
    'Transparent per-image photo editing pricing starting at $0.20/image. Select services, configure quantities, output dimensions, DPI, color profile, and submit your order.',
  alternates: { canonical: '/pricing-order' },
};

export default async function PricingOrderPage() {
  const [categories, settings] = await Promise.all([
    getPricingCatalog(),
    getWebsiteSettings(),
  ]);

  return (
    <div className="hero-ambient pb-24">
      <section className="pt-12 pb-10 text-center">
        <div className="max-w-container mx-auto px-6">
          <span className="pill-badge mb-5">
            <BadgeDollarSign className="w-3.5 h-3.5" /> Transparent Pricing
          </span>
          <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-[-0.03em] text-text-primary">
            Build your <span className="text-accent">custom order</span>
          </h1>
          <p className="text-text-secondary text-base sm:text-lg mt-4 max-w-2xl mx-auto">
            Select services, set image quantities, configure output specs, and send us your complete
            package in one click.
          </p>
        </div>
      </section>

      <section>
        <div className="max-w-container mx-auto px-6">
          <PricingOrderBuilder
            categories={categories}
            slaNotice={settings?.orderSlaNotice || ''}
          />
        </div>
      </section>
    </div>
  );
}
