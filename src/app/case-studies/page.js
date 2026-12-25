import Link from 'next/link';
import { Award, ChevronRight } from 'lucide-react';
import CaseStudiesTabs from '@/components/CaseStudiesTabs';
import { getCaseStudies } from '@/lib/data';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Client Case Studies — Proven High-Volume Retouching',
  description:
    'Discover how global brands like Kurt Geiger, Sunsets Inc, Fabio De Stefano, and Ranch Creative scale commercial photo editing with Digi5 Studios.',
  alternates: { canonical: '/case-studies' },
};

export default async function CaseStudiesPage() {
  const caseStudies = await getCaseStudies();

  return (
    <div className="hero-ambient pb-24">
      <section className="pt-12 pb-10 text-center">
        <div className="max-w-container mx-auto px-6">
          <span className="pill-badge mb-5">
            <Award className="w-3.5 h-3.5" /> Client Success Stories
          </span>
          <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-[-0.03em] text-text-primary">
            Real production results at <span className="text-accent">global scale</span>
          </h1>
          <p className="text-text-secondary text-base sm:text-lg mt-4 max-w-2xl mx-auto">
            See how e-commerce retailers, fashion houses, and creative agencies integrate Digi5
            Studios into their daily post-production pipelines.
          </p>
        </div>
      </section>

      <section className="pb-16">
        <div className="max-w-container mx-auto px-6">
          <CaseStudiesTabs caseStudies={caseStudies} />
        </div>
      </section>

      <section>
        <div className="max-w-container mx-auto px-6">
          <div className="rounded-[24px] bg-bg-card border border-accent/25 p-8 sm:p-12 text-center">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary">
              Want results like these for your studio?
            </h2>
            <p className="text-text-secondary text-sm sm:text-base mt-2 max-w-xl mx-auto">
              Start with 3 free sample images or build a custom volume order in under 2 minutes.
            </p>
            <div className="flex flex-wrap justify-center gap-4 mt-6">
              <Link href="/free-trial" className="btn-primary">
                Start Free Trial <ChevronRight className="w-4 h-4" />
              </Link>
              <Link href="/pricing-order" className="btn-outline">
                See Pricing &amp; Order <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
