import Link from 'next/link';
import {
  Zap,
  ChevronRight,
  Star,
  Award,
  CheckCircle2,
  Mail,
  ShieldCheck,
  Clock,
  Globe,
  Users,
} from 'lucide-react';
import BeforeAfterSlider from '@/components/BeforeAfterSlider';
import HomeServicesGrid from '@/components/HomeServicesGrid';
import { AnimatedCounter, ScrollReveal } from '@/components/MotionPrimitives';
import { getWebsiteSettings, getActiveServices, getTestimonials } from '@/lib/data';

export const dynamic = 'force-dynamic';

const CLIENT_BRANDS = [
  'Flipkart',
  'MorphCostumes',
  'SUBOO',
  'Luli Fama',
  'MAC DUGGAL',
  'Sunsets Inc',
  'Childrensalon',
  'CARVANA',
  'Jonathan Simkhai',
  'YOURS Clothing',
  'KURT GEIGER',
];

const PROCESS_STEPS = [
  {
    num: '01',
    title: 'Send free samples',
    desc: 'Upload up to 3 images with your specs. No payment, no commitment.',
  },
  {
    num: '02',
    title: 'Review quality',
    desc: 'We process them free and send back within 24 hours for your approval.',
  },
  {
    num: '03',
    title: 'Set guidelines',
    desc: 'Share your style guide. A dedicated project manager ensures consistency.',
  },
  {
    num: '04',
    title: 'Scale with us',
    desc: 'From 100 to 100K images — same quality, same deadlines, every time.',
  },
];

export default async function HomePage() {
  const [settings, services, testimonials] = await Promise.all([
    getWebsiteSettings(),
    getActiveServices(),
    getTestimonials(true),
  ]);

  const homepage = settings?.homepage || {};
  const homepageServices = services.filter((s) => s.showOnHomepage).slice(0, 6);
  const stats = homepage.stats?.length
    ? homepage.stats
    : [
        { value: 17, suffix: '+', label: 'Years of experience' },
        { value: 100, suffix: 'K/mo', label: 'Images processed' },
        { value: 250, suffix: '+', label: 'Expert editors' },
        { value: 20, suffix: '+', label: 'Countries served' },
      ];

  return (
    <div className="hero-ambient">
      {/* 1. HERO SECTION */}
      <section className="pt-10 pb-16 lg:pt-16 lg:pb-24">
        <div className="max-w-container mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-12 lg:gap-14 items-center">
            {/* Hero Left */}
            <div>
              <span className="pill-badge mb-6">
                <Zap className="w-3.5 h-3.5" />
                {homepage.heroBadge || '24-HOUR TURNAROUND'}
              </span>

              <h1 className="font-display font-bold text-[38px] sm:text-[48px] lg:text-[56px] leading-[1.08] tracking-[-0.03em] text-text-primary">
                {homepage.heroTitlePrefix || 'Photo editing that'}{' '}
                <span className="relative inline-block text-accent">
                  {homepage.heroTitleHighlight || 'sells'}
                  <span className="block h-[3px] w-full bg-accent/70 rounded-full mt-1" />
                </span>
              </h1>

              <p className="text-base sm:text-lg text-text-secondary leading-[1.65] mt-6 max-w-xl">
                {homepage.heroSubtitle ||
                  '17+ years. 100K images/month. Trusted by e-commerce brands, dealerships, and fashion studios across 20+ countries.'}
              </p>

              {/* CTAs */}
              <div className="flex flex-wrap items-center gap-4 mt-8">
                <Link href="/free-trial" className="btn-primary">
                  Start your free trial <ChevronRight className="w-4 h-4" />
                </Link>
                <Link href="/case-studies" className="btn-outline">
                  Case Studies <ChevronRight className="w-4 h-4" />
                </Link>
              </div>

              {/* Trust Proof Row */}
              <div className="mt-10 pt-7 border-t border-slate-400/10 space-y-4">
                <a
                  href={settings?.trustpilotUrl || 'https://www.trustpilot.com/review/digi5studios.com'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-3 group"
                >
                  <span className="inline-flex items-center gap-1 text-accent font-display font-bold text-base">
                    <Star className="w-5 h-5 fill-accent text-accent" /> Trustpilot
                  </span>
                  <span className="flex items-center gap-0.5 text-warm">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-warm text-warm" />
                    ))}
                  </span>
                  <span className="text-xs text-text-secondary group-hover:text-text-primary transition-colors">
                    {settings?.trustpilotRating || '4.3'} on Trustpilot
                  </span>
                </a>

                <div className="flex flex-wrap items-center gap-6">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-bg-card border border-slate-400/15 flex items-center justify-center text-accent">
                      <Award className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="font-display font-semibold text-xs text-text-primary">
                        Go Global Award
                      </p>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                        Winner 2019
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-bg-card border border-slate-400/15 flex items-center justify-center text-accent">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="font-display font-semibold text-xs text-text-primary">
                        APAC CIO Outlook
                      </p>
                      <p className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                        Top 10 E-Commerce Solution Provider
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Hero Right: Interactive Before/After Slider */}
            <div className="w-full max-w-[490px] mx-auto lg:ml-auto">
              <BeforeAfterSlider
                beforeImage="/images/showcase/hero-before.jpg"
                afterImage="/images/showcase/hero-after.jpg"
                caption="Retouched — clean, vibrant, ready to sell"
                alt="Editorial fashion photo editing before and after comparison"
                aspectClass="aspect-[4/5]"
                initialPosition={44}
                priority
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. CLIENT LOGO MARQUEE */}
      <section className="py-10 border-y border-slate-400/10 bg-[#080C15]/70 overflow-hidden">
        <div className="max-w-container mx-auto px-6 mb-5 text-center">
          <p className="section-label text-text-muted">
            Trusted by leading e-commerce brands, studios &amp; retailers worldwide
          </p>
        </div>
        <div className="relative overflow-hidden">
          <div className="marquee-track gap-6 px-6 items-center">
            {[...CLIENT_BRANDS, ...CLIENT_BRANDS].map((brand, idx) => (
              <span
                key={`${brand}-${idx}`}
                className="px-5 py-2.5 rounded-xl bg-bg-card/60 border border-slate-400/10 font-display font-bold text-sm sm:text-base tracking-[0.08em] uppercase text-slate-300/75 hover:text-text-primary hover:border-accent/30 transition-colors whitespace-nowrap select-none"
              >
                {brand}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 3. STATS BAR */}
      <section className="py-14 border-b border-slate-400/10">
        <div className="max-w-container mx-auto px-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {stats.map((st, idx) => (
              <div
                key={`${st.label}-${idx}`}
                className="digi-card p-6 text-center hover:border-accent/30 transition-colors"
              >
                <AnimatedCounter value={st.value} suffix={st.suffix} />
                <p className="text-xs sm:text-sm text-text-secondary mt-2">{st.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. SERVICES SHOWCASE (6 cards with live before/after sliders) */}
      <section id="services" className="py-20 lg:py-24">
        <div className="max-w-container mx-auto px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div>
              <span className="section-label">Our Services</span>
              <h2 className="font-display font-bold text-3xl sm:text-[36px] text-text-primary mt-2">
                Everything your images need
              </h2>
              <p className="text-text-secondary mt-2.5 max-w-2xl">
                From basic cleanup to complex compositing — all under one roof with consistent
                quality at scale. Drag any slider below to inspect our retouching precision.
              </p>
            </div>
            <Link href="/pricing-order" className="btn-outline shrink-0 self-start md:self-auto">
              Build Custom Order <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <HomeServicesGrid services={homepageServices} />

          <div className="mt-10 text-center">
            <Link
              href="/creative-compositing"
              className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-accent transition-colors"
            >
              Looking for high-end luxury jewelry &amp; campaign compositing? Explore Creative
              Compositing <ChevronRight className="w-4 h-4 text-accent" />
            </Link>
          </div>
        </div>
      </section>

      {/* 5. WORKFLOW / PROCESS (4 STEPS) */}
      <section id="process" className="py-20 bg-[#080C15] border-y border-slate-400/10">
        <div className="max-w-container mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="section-label">Simple Workflow</span>
            <h2 className="font-display font-bold text-3xl sm:text-[36px] text-text-primary mt-2">
              From upload to delivery in 4 steps
            </h2>
            <p className="text-text-secondary mt-3">
              Zero complex onboarding. Test our editors on 3 real images first, then scale smoothly
              to thousands per month.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {PROCESS_STEPS.map((step, idx) => (
              <ScrollReveal key={step.num} delay={idx * 80}>
                <div className="digi-card p-6 h-full relative hover:border-accent/35 transition-colors">
                  <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-md bg-accent/10 text-accent border border-accent/25">
                    {step.num}
                  </span>
                  <h3 className="font-display text-lg font-bold text-text-primary mt-4">
                    {step.title}
                  </h3>
                  <p className="text-sm text-text-secondary mt-2 leading-relaxed">{step.desc}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>

          <div className="mt-10 flex justify-center">
            <Link href="/how-it-works" className="btn-outline">
              See Full 24-Hour Production Pipeline <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 6. TESTIMONIALS & TRUST METRICS */}
      <section id="proof" className="py-20 lg:py-24">
        <div className="max-w-container mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="section-label">Client Reviews</span>
            <h2 className="font-display font-bold text-3xl sm:text-[36px] text-text-primary mt-2">
              What our partners say
            </h2>
            <p className="text-text-secondary mt-3">
              Long-term production partnerships with global e-commerce teams, agencies, and
              commercial photographers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {testimonials.slice(0, 3).map((item, idx) => (
              <ScrollReveal key={item._id || item.authorName} delay={idx * 80}>
                <div className="digi-card p-6 sm:p-7 h-full flex flex-col justify-between hover:border-accent/30 transition-colors">
                  <div>
                    <div className="flex items-center gap-1 text-warm mb-4">
                      {Array.from({ length: item.rating || 5 }).map((_, i) => (
                        <Star key={i} className="w-4 h-4 fill-warm text-warm" />
                      ))}
                    </div>
                    <p className="text-sm text-text-primary/90 leading-relaxed">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-slate-400/10 flex items-center justify-between">
                    <div>
                      <p className="font-display font-semibold text-sm text-text-primary">
                        {item.authorName}
                      </p>
                      <p className="text-xs text-text-muted">
                        {item.role ? `${item.role} · ` : ''}
                        {item.country}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-1 rounded bg-accent/10 text-accent">
                      {item.platform || 'Trustpilot'}
                    </span>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>

          {/* 4 Summary Trust Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
            <div className="rounded-2xl bg-bg-card/80 border border-slate-400/10 p-5 flex items-center gap-4">
              <Star className="w-7 h-7 text-warm fill-warm shrink-0" />
              <div>
                <p className="font-display font-bold text-xl text-text-primary">4.3 ★★★★★</p>
                <p className="text-xs text-text-muted">Trustpilot rating</p>
              </div>
            </div>
            <div className="rounded-2xl bg-bg-card/80 border border-slate-400/10 p-5 flex items-center gap-4">
              <ShieldCheck className="w-7 h-7 text-accent shrink-0" />
              <div>
                <p className="font-display font-bold text-xl text-text-primary">100%</p>
                <p className="text-xs text-text-muted">NDA &amp; client retention focus</p>
              </div>
            </div>
            <div className="rounded-2xl bg-bg-card/80 border border-slate-400/10 p-5 flex items-center gap-4">
              <Globe className="w-7 h-7 text-blue shrink-0" />
              <div>
                <p className="font-display font-bold text-xl text-text-primary">100+</p>
                <p className="text-xs text-text-muted">Brands served globally</p>
              </div>
            </div>
            <div className="rounded-2xl bg-bg-card/80 border border-slate-400/10 p-5 flex items-center gap-4">
              <Clock className="w-7 h-7 text-purple shrink-0" />
              <div>
                <p className="font-display font-bold text-xl text-text-primary">24hr</p>
                <p className="text-xs text-text-muted">Standard turnaround</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. CTA STRIP */}
      <section className="pb-24">
        <div className="max-w-container mx-auto px-6">
          <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#0C1220] via-[#0E1A2B] to-[#081520] border border-accent/25 p-8 sm:p-14 text-center">
            <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-accent/10 blur-3xl pointer-events-none" />
            <div className="relative z-10 max-w-2xl mx-auto">
              <span className="pill-badge mb-5">
                <Users className="w-3.5 h-3.5" /> Free 3-Image Quality Test
              </span>
              <h2 className="font-display font-bold text-3xl sm:text-4xl text-text-primary">
                {homepage.ctaHeadline || 'See the quality before you pay'}
              </h2>
              <p className="text-text-secondary text-base sm:text-lg mt-3">
                {homepage.ctaSubtitle ||
                  'Send up to 3 images. Free processing, 24-hour delivery. No credit card required.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-4 mt-8">
                <Link href="/free-trial" className="btn-primary">
                  Start your free trial <ChevronRight className="w-4 h-4" />
                </Link>
                <Link href="/pricing-order" className="btn-outline">
                  Build Custom Order <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
              <p className="text-xs text-text-muted mt-5">
                Or email directly:{' '}
                <a
                  href={`mailto:${settings?.contactEmail || 'reachus@digi5studios.com'}`}
                  className="text-accent hover:underline inline-flex items-center gap-1"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {settings?.contactEmail || 'reachus@digi5studios.com'}
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
