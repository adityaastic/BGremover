import Link from 'next/link';
import { Award, ShieldCheck, Globe, Users, Clock, Layers, ChevronRight } from 'lucide-react';
import { AnimatedCounter } from '@/components/MotionPrimitives';
import { getWebsiteSettings } from '@/lib/data';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'About Digi5 Studios — Since 2009',
  description:
    'Learn about A&M Digi5 Studios Pvt Ltd: 17+ years of high-volume commercial photo editing in New Delhi with 250+ specialist editors serving 20+ countries.',
  alternates: { canonical: '/about' },
};

const VALUES = [
  {
    icon: ShieldCheck,
    title: 'NDA & Asset Security',
    desc: 'Every unreleased product line, seasonal lookbook, and campaign file is protected by strict access controls and non-disclosure policies.',
  },
  {
    icon: Users,
    title: 'Dedicated Production Pods',
    desc: 'Repeat clients work with the same senior lead and retouching team who learn your brand style guide down to shadow opacity and margin ratios.',
  },
  {
    icon: Clock,
    title: '24/6 Multi-Shift Scale',
    desc: 'With 250+ trained Photoshop specialists in New Delhi, we handle daily batches of 10,000+ images without slipping turnaround SLAs.',
  },
  {
    icon: Layers,
    title: '3-Stage Quality Assurance',
    desc: 'Specialist Retouch → Senior QC Inspection at 200% zoom → Automated Spec Verification for dimensions, color space, and naming.',
  },
];

export default async function AboutPage() {
  const settings = await getWebsiteSettings();
  const stats = settings?.homepage?.stats || [
    { value: 17, suffix: '+', label: 'Years of experience' },
    { value: 100, suffix: 'K/mo', label: 'Images processed' },
    { value: 250, suffix: '+', label: 'Expert editors' },
    { value: 20, suffix: '+', label: 'Countries served' },
  ];

  return (
    <div className="hero-ambient pb-24">
      <section className="pt-12 pb-14 text-center">
        <div className="max-w-container mx-auto px-6">
          <span className="pill-badge mb-5">
            <Globe className="w-3.5 h-3.5" /> Founded in 2009 · New Delhi, India
          </span>
          <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-[-0.03em] text-text-primary max-w-3xl mx-auto leading-tight">
            The dedicated post-production studio behind <span className="text-accent">global brands</span>
          </h1>
          <p className="text-text-secondary text-base sm:text-lg mt-5 max-w-2xl mx-auto leading-relaxed">
            A&amp;M Digi5 Studios Pvt Ltd combines 17+ years of human Photoshop mastery with structured
            enterprise workflows to deliver consistent, conversion-ready imagery across e-commerce,
            fashion, automotive, and real estate.
          </p>
        </div>
      </section>

      {/* Stats */}
      <section className="pb-16">
        <div className="max-w-container mx-auto px-6 grid grid-cols-2 lg:grid-cols-4 gap-5">
          {stats.map((s) => (
            <div key={s.label} className="digi-card p-6 text-center">
              <AnimatedCounter value={s.value} suffix={s.suffix} />
              <p className="text-xs sm:text-sm text-text-secondary mt-2">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Story + Recognition */}
      <section className="py-16 bg-[#080C15] border-y border-slate-400/10">
        <div className="max-w-container mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <span className="section-label">Our Story</span>
            <h2 className="font-display font-bold text-3xl text-text-primary">
              Built for visual precision at commercial scale
            </h2>
            <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
              Started in 2009 to help e-commerce studios eliminate post-production bottlenecks,
              Digi5 Studios has evolved into a 250+ specialist operation serving retailers,
              dealership groups, photographers, and creative agencies across the United States, UK,
              Europe, Australia, and APAC.
            </p>
            <p className="text-sm sm:text-base text-text-secondary leading-relaxed">
              Unlike automated black-box tools or unreliable freelance marketplaces, we assign
              dedicated human retouchers and account managers to every partner — guaranteeing 99.8%
              first-pass visual consistency whether you submit 20 or 20,000 images.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="digi-card p-6 border-accent/25">
              <Award className="w-8 h-8 text-accent mb-3" />
              <h3 className="font-display font-bold text-base text-text-primary">
                Go Global Award Winner
              </h3>
              <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                Recognized internationally for excellence in cross-border digital commerce
                post-production.
              </p>
            </div>
            <div className="digi-card p-6 border-warm/25">
              <Award className="w-8 h-8 text-warm mb-3" />
              <h3 className="font-display font-bold text-base text-text-primary">
                APAC CIO Outlook Top 10
              </h3>
              <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">
                Named Top 10 E-Commerce Solution Provider for high-volume catalog editing reliability.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Core pillars */}
      <section className="py-16">
        <div className="max-w-container mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="section-label">How We Operate</span>
            <h2 className="font-display font-bold text-3xl text-text-primary mt-2">
              Why brands stay with Digi5 for years
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {VALUES.map((v) => {
              const Icon = v.icon;
              return (
                <div key={v.title} className="digi-card p-7 flex items-start gap-4">
                  <span className="w-11 h-11 rounded-xl bg-accent/10 border border-accent/25 flex items-center justify-center text-accent shrink-0">
                    <Icon className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="font-display font-bold text-lg text-text-primary">{v.title}</h3>
                    <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">{v.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section>
        <div className="max-w-container mx-auto px-6">
          <div className="digi-card p-8 sm:p-12 text-center border-accent/25">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary">
              Experience our studio firsthand
            </h2>
            <p className="text-text-secondary text-sm sm:text-base mt-2 max-w-xl mx-auto">
              Send 3 sample images free — no card, no obligation, 24-hour turnaround.
            </p>
            <div className="flex flex-wrap justify-center gap-4 mt-6">
              <Link href="/free-trial" className="btn-primary">
                Start Free Trial <ChevronRight className="w-4 h-4" />
              </Link>
              <Link href="/contact" className="btn-outline">
                Book 30-Min Demo
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
