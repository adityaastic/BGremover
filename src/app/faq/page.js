import Link from 'next/link';
import { HelpCircle, ChevronRight } from 'lucide-react';
import FaqHubClient from '@/components/FaqHubClient';
import { getFaqs } from '@/lib/data';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Frequently Asked Questions (FAQ)',
  description:
    'Answers on Digi5 Studios photo editing pricing, 24-hour turnaround, NDA security, supported formats, ghost mannequin, and our 3-image free trial.',
  alternates: { canonical: '/faq' },
};

export default async function FaqPage() {
  const faqs = await getFaqs();

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.slice(0, 10).map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };

  return (
    <div className="hero-ambient pb-24">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <section className="pt-12 pb-10 text-center">
        <div className="max-w-container mx-auto px-6">
          <span className="pill-badge mb-5">
            <HelpCircle className="w-3.5 h-3.5" /> Knowledge Base
          </span>
          <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-[-0.03em] text-text-primary">
            Frequently Asked <span className="text-accent">Questions</span>
          </h1>
          <p className="text-text-secondary text-base sm:text-lg mt-4 max-w-2xl mx-auto">
            Everything you need to know about pricing, file transfers, NDA security, and turnaround.
          </p>
        </div>
      </section>

      <section className="pb-16">
        <div className="max-w-3xl mx-auto px-6">
          <FaqHubClient faqs={faqs} />
        </div>
      </section>

      <section>
        <div className="max-w-3xl mx-auto px-6">
          <div className="digi-card p-8 text-center border-accent/25">
            <h2 className="font-display font-bold text-2xl text-text-primary">
              Still have a specific workflow question?
            </h2>
            <p className="text-sm text-text-secondary mt-2">
              Chat with a senior project manager or send 3 sample images to test us directly.
            </p>
            <div className="flex flex-wrap justify-center gap-3 mt-5">
              <Link href="/contact" className="btn-outline text-sm">
                Contact Studio Team
              </Link>
              <Link href="/free-trial" className="btn-primary text-sm">
                Start Free Trial <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
