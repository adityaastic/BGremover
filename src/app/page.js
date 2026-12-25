import Link from 'next/link';
import {
  ArrowRight,
  Car,
  Bike,
  Check,
  Upload,
  Scissors,
  Download,
  Cpu,
  Layers,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import BeforeAfterSlider from '@/components/BeforeAfterSlider';
import LandingShowcase from '@/components/LandingShowcase';
import { getCustomerSession } from '@/lib/customer-auth';
import { getHomepageContent } from '@/lib/homepage-content';

export const dynamic = 'force-dynamic';

const STEP_ICONS = [Upload, Scissors, Download];
const WHY_ICONS = [Cpu, Layers, Zap, ShieldCheck];

export default async function HomePage() {
  const [user, content] = await Promise.all([
    getCustomerSession().catch(() => null),
    getHomepageContent(),
  ]);

  return (
    <div className="bg-white text-text-primary">
      {/* 1. HERO SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-20 lg:pt-14 lg:pb-24">
        {/* Top Brand Story Banner (editable from Admin -> Homepage Editor) */}
        {content.showStoryBanner ? (
          <div className="mb-10 rounded-2xl border border-gray-200 bg-bg-subtle p-6 sm:p-8 space-y-3">
            <p className="section-label">{content.storyLabel}</p>
            <p className="text-sm sm:text-base text-text-secondary leading-relaxed max-w-5xl whitespace-pre-line">
              {content.storyText}
            </p>
            {content.storyQuote ? (
              <p className="font-display font-bold text-base sm:text-lg text-text-primary pt-1">
                {content.storyQuote}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-6">
            <p className="section-label">{content.heroEyebrow}</p>
            <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[52px] leading-[1.06] text-text-primary">
              {content.heroTitle}
            </h1>
            <p className="text-base text-text-secondary leading-relaxed max-w-md">
              {content.heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href={user ? '/dashboard' : '/signup'} className="btn-primary">
                {user ? 'Open Dashboard' : content.heroPrimaryCta}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a href="#showcase" className="btn-outline">
                {content.heroSecondaryCta}
              </a>
            </div>

            <div className="pt-5 border-t border-gray-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-text-muted font-mono">
              <span className="inline-flex items-center gap-1.5 text-text-secondary">
                <Car className="w-3.5 h-3.5 text-accent" /> Cars &amp; SUVs
              </span>
              <span className="inline-flex items-center gap-1.5 text-text-secondary">
                <Bike className="w-3.5 h-3.5 text-accent" /> Motorcycles
              </span>
              <span>First 2 Free</span>
              <span>{content.paidPlanPrice} / image after</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <BeforeAfterSlider
              beforeImage={content.heroBeforeImage}
              afterImage={content.heroAfterImage}
              beforeLabel={content.heroBeforeLabel}
              afterLabel={content.heroAfterLabel}
              caption={content.heroCaption}
              alt="Vehicle before and after AI dealership showroom background replacement"
              aspectClass="aspect-[4/3]"
              initialPosition={46}
              priority
            />
          </div>
        </div>
      </section>

      {/* 2. HOW IT WORKS (3 Simple Steps) */}
      <section id="how-it-works" className="bg-bg-subtle border-y border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
          <div className="max-w-xl mb-12">
            <p className="section-label mb-2">{content.howItWorksLabel}</p>
            <h2 className="font-display font-bold text-3xl text-text-primary">
              {content.howItWorksTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {content.steps.map((step, idx) => {
              const Icon = STEP_ICONS[idx % STEP_ICONS.length];
              return (
                <div key={idx} className="space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-accent">
                    <Icon className="w-4 h-4" />
                  </div>
                  <p className="font-mono text-xs text-text-muted">STEP 0{idx + 1}</p>
                  <h3 className="font-display font-semibold text-lg text-text-primary">
                    {step.title}
                  </h3>
                  <p className="text-sm text-text-secondary leading-relaxed">{step.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. BEFORE & AFTER SHOWCASE */}
      <section id="showcase" className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="max-w-xl mb-10">
          <p className="section-label mb-2">{content.showcaseLabel}</p>
          <h2 className="font-display font-bold text-3xl text-text-primary">
            {content.showcaseTitle}
          </h2>
          <p className="text-sm text-text-secondary mt-2">{content.showcaseSubtitle}</p>
        </div>

        <LandingShowcase examples={content.showcaseExamples} />
      </section>

      {/* 4. CAR PHOTO TRANSFORMATIONS */}
      <section className="bg-bg-subtle border-y border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-xl">
              <p className="section-label mb-2">{content.carsLabel}</p>
              <h2 className="font-display font-bold text-3xl text-text-primary">
                {content.carsTitle}
              </h2>
              <p className="text-sm text-text-secondary mt-2">{content.carsSubtitle}</p>
            </div>
            <Link
              href={user ? '/editor?vehicle=car' : '/signup'}
              className="btn-outline self-start sm:self-auto"
            >
              Edit a Car Photo <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {content.carItems.map((item, idx) => (
              <div key={`${item.model}-${idx}`} className="space-y-3">
                <BeforeAfterSlider
                  beforeImage={item.before}
                  afterImage={item.after}
                  beforeLabel={item.beforeLabel}
                  afterLabel={item.afterLabel}
                  alt={item.title}
                  aspectClass="aspect-[4/3]"
                  initialPosition={44}
                />
                <div>
                  <p className="font-display font-semibold text-sm text-text-primary">{item.model}</p>
                  <p className="text-xs text-text-muted">{item.title}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. MOTORCYCLE PHOTO TRANSFORMATIONS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="section-label mb-2">{content.bikesLabel}</p>
            <h2 className="font-display font-bold text-3xl text-text-primary">
              {content.bikesTitle}
            </h2>
            <p className="text-sm text-text-secondary mt-2">{content.bikesSubtitle}</p>
          </div>
          <Link
            href={user ? '/editor?vehicle=bike' : '/signup'}
            className="btn-outline self-start sm:self-auto"
          >
            Edit a Bike Photo <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {content.bikeItems.map((item, idx) => (
            <div key={`${item.model}-${idx}`} className="space-y-3">
              <BeforeAfterSlider
                beforeImage={item.before}
                afterImage={item.after}
                beforeLabel={item.beforeLabel}
                afterLabel={item.afterLabel}
                alt={item.title}
                aspectClass="aspect-[16/10]"
                initialPosition={44}
              />
              <div>
                <p className="font-display font-semibold text-sm text-text-primary">{item.model}</p>
                <p className="text-xs text-text-muted">{item.title}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. WHY CHOOSE TSW AUTO AI */}
      <section className="bg-bg-subtle border-y border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
          <div className="max-w-xl mb-12">
            <p className="section-label mb-2">{content.whyLabel}</p>
            <h2 className="font-display font-bold text-3xl text-text-primary">
              {content.whyTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {content.whyItems.map((item, idx) => {
              const Icon = WHY_ICONS[idx % WHY_ICONS.length];
              return (
                <div key={idx} className="space-y-2.5">
                  <Icon className="w-5 h-5 text-accent" />
                  <h3 className="font-display font-semibold text-base text-text-primary">
                    {item.title}
                  </h3>
                  <p className="text-sm text-text-secondary leading-relaxed">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. SIMPLE PRICING */}
      <section id="pricing" className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="max-w-xl mb-12">
          <p className="section-label mb-2">{content.pricingLabel}</p>
          <h2 className="font-display font-bold text-3xl text-text-primary">
            {content.pricingTitle}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
          <div className="studio-panel p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <p className="font-mono text-xs uppercase tracking-wider text-text-muted">
                {content.freePlanTitle}
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-display font-bold text-4xl text-text-primary">
                  {content.freePlanPrice}
                </span>
                <span className="text-sm text-text-secondary">{content.freePlanUnit}</span>
              </div>
              <p className="text-sm text-text-secondary">{content.freePlanDesc}</p>
              <ul className="pt-3 space-y-2.5 text-sm text-text-secondary">
                {content.freePlanBullets.map((b, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-accent shrink-0" />
                    {b}
                  </li>
                ))}
              </ul>
            </div>
            <Link href={user ? '/dashboard' : '/signup'} className="btn-outline w-full">
              {user ? 'Open Dashboard' : content.heroPrimaryCta}
            </Link>
          </div>

          <div className="studio-panel p-8 border-gray-900 bg-bg-subtle flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <p className="font-mono text-xs uppercase tracking-wider text-accent">
                {content.paidPlanTitle}
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-display font-bold text-4xl text-text-primary">
                  {content.paidPlanPrice}
                </span>
                <span className="text-sm text-text-secondary">{content.paidPlanUnit}</span>
              </div>
              <p className="text-sm text-text-secondary">{content.paidPlanDesc}</p>
              <ul className="pt-3 space-y-2.5 text-sm text-text-secondary">
                {content.paidPlanBullets.map((b, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-accent shrink-0" />
                    {b}
                  </li>
                ))}
              </ul>
            </div>
            <Link href={user ? '/editor' : '/signup'} className="btn-primary w-full">
              {user ? 'Open Image Editor' : 'Create Free Account'}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
