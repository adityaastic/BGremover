import Link from 'next/link';
import { Check, X, ChevronRight, Scale } from 'lucide-react';

export const metadata = {
  title: 'Best Pixelz Alternative — No Monthly Subscription | Digi5 Studios',
  description:
    'Compare Digi5 Studios vs Pixelz: starting at $0.20/image with zero monthly subscription fees, dedicated human retouchers, and 24-hour delivery.',
  alternates: { canonical: '/pixelz-alternative' },
};

const ROWS = [
  { feature: 'Starting Per-Image Price', digi5: 'From $0.20 / image', pixelz: '$0.75 – $3.00+ / image' },
  { feature: 'Monthly Subscription Fee', digi5: '$0 — Pay only for what you edit', pixelz: '$95 – $1,995 / month required' },
  { feature: 'Ghost Mannequin (Hollowman)', digi5: '$2.00 / image', pixelz: 'Higher tier / add-on pricing' },
  { feature: 'Cropping, Resizing & DPI Specs', digi5: 'Included free on every order', pixelz: 'Tied to specification plan tier' },
  { feature: 'Dedicated Account Manager', digi5: 'Included for ongoing accounts', pixelz: 'Enterprise / Professional tiers' },
  { feature: 'Complex Automotive & Real Estate', digi5: 'Full specialist pods included', pixelz: 'Primarily apparel/product focused' },
  { feature: 'Free Quality Trial', digi5: 'Up to 3 real images free (24hr)', pixelz: 'Limited trial credits' },
];

export default function PixelzAlternativePage() {
  return (
    <div className="hero-ambient pb-24">
      <section className="pt-12 pb-12 text-center">
        <div className="max-w-container mx-auto px-6">
          <span className="pill-badge mb-5">
            <Scale className="w-3.5 h-3.5" /> Side-by-Side Comparison
          </span>
          <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-[-0.03em] text-text-primary max-w-3xl mx-auto">
            A transparent <span className="text-accent">Pixelz alternative</span> with zero monthly
            fees
          </h1>
          <p className="text-text-secondary text-base sm:text-lg mt-4 max-w-2xl mx-auto">
            Why pay $95–$1,995/month in platform subscriptions before editing a single photo? Digi5
            Studios delivers studio-grade human retouching starting at $0.20/image.
          </p>
        </div>
      </section>

      <section className="pb-16">
        <div className="max-w-4xl mx-auto px-6">
          <div className="rounded-2xl bg-bg-card border border-slate-400/15 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[620px]">
              <thead>
                <tr className="border-b border-slate-400/15 bg-bg-surface/80 text-xs font-mono uppercase tracking-wider">
                  <th className="py-4 px-6 text-text-muted">Feature</th>
                  <th className="py-4 px-6 text-accent">Digi5 Studios</th>
                  <th className="py-4 px-6 text-text-secondary">Pixelz (Typical Plans)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400/10 text-sm">
                {ROWS.map((row) => (
                  <tr key={row.feature} className="hover:bg-bg-surface/40">
                    <td className="py-4 px-6 font-display font-semibold text-text-primary">
                      {row.feature}
                    </td>
                    <td className="py-4 px-6 text-text-primary">
                      <span className="inline-flex items-center gap-2">
                        <Check className="w-4 h-4 text-accent shrink-0" />
                        {row.digi5}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-text-muted">
                      <span className="inline-flex items-center gap-2">
                        <X className="w-4 h-4 text-coral/80 shrink-0" />
                        {row.pixelz}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-10 digi-card p-8 text-center border-accent/30">
            <h2 className="font-display font-bold text-2xl text-text-primary">
              Compare the output side by side on your own images
            </h2>
            <p className="text-sm text-text-secondary mt-2">
              Send 3 sample images free — zero credit card, 24-hour delivery.
            </p>
            <div className="flex flex-wrap justify-center gap-4 mt-6">
              <Link href="/free-trial" className="btn-primary">
                Start Free Trial <ChevronRight className="w-4 h-4" />
              </Link>
              <Link href="/pricing-order" className="btn-outline">
                Build Instant Estimate
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
