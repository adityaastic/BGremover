import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Check, ChevronRight, Sparkles, ArrowRight, Layers, ShieldCheck } from 'lucide-react';
import BeforeAfterSlider from './BeforeAfterSlider';
import FreeTrialForm from './FreeTrialForm';
import FaqAccordion from './FaqAccordion';
import { getServiceBySlug, getFaqs, getActiveServices } from '@/lib/data';

export async function buildServiceMetadata(slug) {
  const svc = await getServiceBySlug(slug);
  if (!svc) return { title: 'Photo Editing Service' };
  return {
    title: svc.seo?.metaTitle || `${svc.title} — From $${svc.startingPrice}/Image`,
    description: svc.seo?.metaDescription || svc.shortDescription,
    alternates: { canonical: `/${svc.slug}` },
    openGraph: {
      title: svc.seo?.metaTitle || svc.title,
      description: svc.seo?.metaDescription || svc.shortDescription,
      images: [{ url: svc.afterImage, alt: svc.title }],
    },
  };
}

export default async function ServiceDetailPage({ slug }) {
  const [svc, allFaqs, allServices] = await Promise.all([
    getServiceBySlug(slug),
    getFaqs(),
    getActiveServices(),
  ]);

  if (!svc) notFound();

  const relatedServices = allServices.filter((s) => s.slug !== svc.slug).slice(0, 3);
  const serviceFaqs = allFaqs
    .filter((f) => f.category === 'Services' || f.category === 'Pricing' || f.category === 'Quality')
    .slice(0, 6);

  const defaultSteps = [
    { step: '01', title: 'Upload or share folder', description: 'Send raw images via uploader, Drive, Dropbox, or SFTP.' },
    { step: '02', title: 'Specialist retouching', description: 'Hand-edited in Adobe Photoshop to your exact style guide.' },
    { step: '03', title: '3-stage quality audit', description: 'Inspected at 200% zoom for edges, color accuracy, and margins.' },
    { step: '04', title: '24-hour delivery', description: 'Download web-ready or print-ready files on schedule.' },
  ];

  const steps = svc.workflowSteps?.length ? svc.workflowSteps : defaultSteps;

  const serviceJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: svc.title,
    description: svc.shortDescription,
    provider: {
      '@type': 'Organization',
      name: 'Digi5 Studios',
    },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'USD',
      price: svc.startingPrice,
    },
  };

  return (
    <div className="hero-ambient pb-24">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceJsonLd) }}
      />

      {/* Breadcrumbs */}
      <div className="max-w-container mx-auto px-6 pt-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-text-muted font-mono">
          <Link href="/" className="hover:text-accent transition-colors">
            Home
          </Link>
          <span>/</span>
          <Link href="/pricing-order" className="hover:text-accent transition-colors">
            Services
          </Link>
          <span>/</span>
          <span className="text-accent truncate">{svc.title}</span>
        </nav>
      </div>

      {/* Hero Section */}
      <section className="pt-8 pb-16 lg:pb-20">
        <div className="max-w-container mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-10 lg:gap-14 items-center">
            <div>
              <span className="pill-badge mb-5">
                <Sparkles className="w-3.5 h-3.5" /> {svc.badge || '24-HOUR TURNAROUND'}
              </span>

              <h1 className="font-display font-bold text-3xl sm:text-5xl leading-[1.1] tracking-[-0.03em] text-text-primary">
                {svc.heroHeadline}{' '}
                {svc.heroHighlight ? (
                  <span className="text-accent block sm:inline">{svc.heroHighlight}</span>
                ) : null}
              </h1>

              <p className="text-base sm:text-lg text-text-secondary leading-relaxed mt-5 max-w-xl">
                {svc.heroSubtitle || svc.shortDescription}
              </p>

              {svc.heroBullets?.length ? (
                <ul className="mt-6 space-y-2.5">
                  {svc.heroBullets.map((b) => (
                    <li key={b} className="flex items-start gap-2.5 text-sm text-text-primary/90">
                      <Check className="w-4 h-4 text-accent shrink-0 mt-1" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="flex flex-wrap items-center gap-4 mt-8">
                <Link href="/free-trial" className="btn-primary">
                  Start Free Trial <ChevronRight className="w-4 h-4" />
                </Link>
                <Link href="/pricing-order" className="btn-outline">
                  Configure Order <ChevronRight className="w-4 h-4" />
                </Link>
              </div>

              <p className="text-xs text-text-muted mt-5 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
                Trusted by e-commerce brands, agencies &amp; photographers in the USA, UK &amp; 20+
                countries
              </p>
            </div>

            {/* Right column: Inline Free Trial (on /ecommerce-image-editing) or Interactive Slider */}
            <div>
              {svc.showInlineTrialForm ? (
                <FreeTrialForm
                  compact
                  serviceInterest={svc.title}
                  sourcePage={`/${svc.slug}`}
                />
              ) : (
                <BeforeAfterSlider
                  beforeImage={svc.beforeImage}
                  afterImage={svc.afterImage}
                  caption={svc.sliderCaption}
                  alt={svc.title}
                  aspectClass="aspect-[4/3]"
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Dedicated Large Comparison when inline form occupies Hero */}
      {svc.showInlineTrialForm ? (
        <section className="py-14 bg-[#080C15] border-y border-slate-400/10">
          <div className="max-w-4xl mx-auto px-6">
            <div className="text-center mb-8">
              <span className="section-label">Visual Quality Proof</span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-text-primary mt-2">
                See the retouching difference
              </h2>
            </div>
            <BeforeAfterSlider
              beforeImage={svc.beforeImage}
              afterImage={svc.afterImage}
              caption={svc.sliderCaption}
              alt={svc.title}
              aspectClass="aspect-[4/3]"
            />
          </div>
        </section>
      ) : null}

      {/* What's Included Grid */}
      {svc.includedServices?.length ? (
        <section className="py-16 lg:py-20">
          <div className="max-w-container mx-auto px-6">
            <div className="max-w-2xl mb-10">
              <span className="section-label">What&apos;s Included</span>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary mt-2">
                Specialized {svc.title} capabilities
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {svc.includedServices.map((item) => (
                <div
                  key={item.title}
                  className="digi-card p-6 hover:border-accent/35 transition-colors flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <span className="w-9 h-9 rounded-xl bg-accent/10 border border-accent/25 flex items-center justify-center text-accent">
                        <Layers className="w-4 h-4" />
                      </span>
                      {item.priceHint ? (
                        <span className="font-mono text-xs font-semibold text-warm">
                          {item.priceHint}
                        </span>
                      ) : null}
                    </div>
                    <h3 className="font-display font-bold text-lg text-text-primary">
                      {item.title}
                    </h3>
                    <p className="text-sm text-text-secondary mt-2 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                  <Link
                    href="/pricing-order"
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent mt-5 hover:underline"
                  >
                    Add to order <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Complexity Tiers / Comparison Table (Clipping Path & Automotive) */}
      {svc.comparisonTiers?.length ? (
        <section className="py-16 bg-[#080C15] border-y border-slate-400/10">
          <div className="max-w-container mx-auto px-6">
            <div className="mb-8">
              <span className="section-label">Transparent Tiers</span>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary mt-2">
                Pricing &amp; complexity breakdown
              </h2>
            </div>

            <div className="rounded-2xl bg-bg-card border border-slate-400/15 overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-slate-400/15 bg-bg-surface/70 text-[11px] font-mono uppercase tracking-wider text-text-muted">
                    <th className="py-3.5 px-6">Tier</th>
                    <th className="py-3.5 px-6">Starting Rate</th>
                    <th className="py-3.5 px-6">Scope</th>
                    <th className="py-3.5 px-6">Best For / Examples</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-400/10 text-sm">
                  {svc.comparisonTiers.map((tier) => (
                    <tr key={tier.name} className="hover:bg-bg-surface/40">
                      <td className="py-4 px-6 font-display font-semibold text-text-primary">
                        {tier.name}
                      </td>
                      <td className="py-4 px-6 font-mono font-bold text-warm">{tier.price}</td>
                      <td className="py-4 px-6 text-text-secondary">{tier.description}</td>
                      <td className="py-4 px-6 text-text-muted">{tier.examples}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      {/* 4-Step Production Process */}
      <section className="py-16">
        <div className="max-w-container mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="section-label">How It Works</span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary mt-2">
              24-hour delivery workflow
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {steps.map((s) => (
              <div key={s.step} className="digi-card p-6">
                <span className="font-mono text-xs px-2.5 py-1 rounded bg-accent/10 text-accent border border-accent/25">
                  {s.step}
                </span>
                <h3 className="font-display font-bold text-base text-text-primary mt-4">
                  {s.title}
                </h3>
                <p className="text-sm text-text-secondary mt-2 leading-relaxed">{s.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section className="py-14 bg-[#080C15] border-y border-slate-400/10">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-8">
            <span className="section-label">Questions Answered</span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary mt-2">
              Frequently asked questions
            </h2>
          </div>
          <FaqAccordion faqs={serviceFaqs} />
        </div>
      </section>

      {/* Related Services + CTA */}
      <section className="pt-16">
        <div className="max-w-container mx-auto px-6">
          <div className="mb-8 flex items-end justify-between">
            <div>
              <span className="section-label">Explore More</span>
              <h2 className="font-display font-bold text-2xl text-text-primary mt-1">
                Other post-production services
              </h2>
            </div>
            <Link href="/pricing-order" className="text-sm text-accent hover:underline">
              See full pricing →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-14">
            {relatedServices.map((rs) => (
              <Link
                key={rs.slug}
                href={`/${rs.slug}`}
                className="digi-card p-6 hover:border-accent/40 transition-colors block group"
              >
                <span className="font-mono text-xs text-warm">From ${rs.startingPrice}/img</span>
                <h3 className="font-display font-bold text-lg text-text-primary group-hover:text-accent mt-1.5">
                  {rs.title}
                </h3>
                <p className="text-xs text-text-secondary mt-2 line-clamp-2">
                  {rs.shortDescription}
                </p>
              </Link>
            ))}
          </div>

          <div className="rounded-[24px] bg-gradient-to-br from-[#0C1220] to-[#081520] border border-accent/25 p-8 sm:p-12 text-center">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary">
              Ready to test our {svc.title.toLowerCase()} quality?
            </h2>
            <p className="text-text-secondary text-sm sm:text-base mt-2 max-w-xl mx-auto">
              Send up to 3 sample images free — receive retouched files within 24 hours with zero
              commitment.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 mt-6">
              <Link href="/free-trial" className="btn-primary">
                Start Free Trial <ChevronRight className="w-4 h-4" />
              </Link>
              <Link href="/pricing-order" className="btn-outline">
                Build Custom Order <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
