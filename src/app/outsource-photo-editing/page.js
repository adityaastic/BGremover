import Link from 'next/link';
import { Zap, ShieldCheck, Users, TrendingDown, Check, ChevronRight } from 'lucide-react';
import BeforeAfterSlider from '@/components/BeforeAfterSlider';

export const metadata = {
  title: 'Outsource Photo Editing Services — Managed 24-Hour Post-Production',
  description:
    'Outsource high-volume photo editing to 250+ specialist retouchers at Digi5 Studios. From $0.20/image, 12-hour express options, dedicated PM, and NDA security.',
  alternates: { canonical: '/outsource-photo-editing' },
};

const SIX_STEPS = [
  { num: '01', title: 'Free 3-image pilot', desc: 'Validate our retouching quality on your real raw files with zero risk.' },
  { num: '02', title: 'Style guide onboarding', desc: 'We document your shadow density, crop margins, hex backgrounds, and color profile.' },
  { num: '03', title: 'Dedicated editor pod', desc: 'Your assigned retouchers and QA lead handle every batch for identical consistency.' },
  { num: '04', title: 'Automated file ingestion', desc: 'Connect via SFTP, Google Drive, Dropbox, or our Order Builder in seconds.' },
  { num: '05', title: '12hr / 24hr turnaround', desc: 'Standard 24-hour delivery with 12-hour express priority for urgent launches.' },
  { num: '06', title: 'Elastic seasonal scaling', desc: 'Scale from 200 to 25,000+ images/month during peak retail seasons without hiring.' },
];

export default function OutsourcePhotoEditingPage() {
  return (
    <div className="hero-ambient pb-24">
      <section className="pt-12 pb-16">
        <div className="max-w-container mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <span className="pill-badge mb-5">
              <Zap className="w-3.5 h-3.5" /> Managed Post-Production Partner
            </span>
            <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-[-0.03em] text-text-primary leading-tight">
              Outsource photo editing without sacrificing <span className="text-accent">brand quality</span>
            </h1>
            <p className="text-text-secondary text-base sm:text-lg mt-5 leading-relaxed">
              Cut in-house post-production costs by up to 60% while shipping product catalogs twice
              as fast. Backed by 250+ full-time retouchers, 12-hour express options, and NDA-protected
              workflows.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-text-primary">
              <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-accent" /> Starting at $0.20/image — zero monthly platform subscriptions</li>
              <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-accent" /> Dedicated project manager &amp; consistent pod assignment</li>
              <li className="flex items-center gap-2.5"><Check className="w-4 h-4 text-accent" /> Up to 10,000+ images processed daily with 99.8% QC accuracy</li>
            </ul>
            <div className="flex flex-wrap gap-4 mt-8">
              <Link href="/free-trial" className="btn-primary">
                Test With 3 Free Images <ChevronRight className="w-4 h-4" />
              </Link>
              <Link href="/pricing-order" className="btn-outline">
                Calculate Order Cost
              </Link>
            </div>
          </div>

          <BeforeAfterSlider
            beforeImage="/images/showcase/ghost-mannequin-before.jpg"
            afterImage="/images/showcase/ghost-mannequin-after.jpg"
            caption="Consistent catalog output across thousands of apparel & product SKUs"
            alt="Outsourced photo editing before and after"
          />
        </div>
      </section>

      {/* ROI Highlights */}
      <section className="py-14 bg-[#080C15] border-y border-slate-400/10">
        <div className="max-w-container mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="digi-card p-6">
            <TrendingDown className="w-7 h-7 text-accent mb-3" />
            <h2 className="font-display font-bold text-xl text-text-primary">Up to 60% Cost Savings</h2>
            <p className="text-sm text-text-secondary mt-2">
              Eliminate full-time retoucher overhead, software seats, and seasonal hiring churn with
              predictable per-image pricing.
            </p>
          </div>
          <div className="digi-card p-6">
            <Users className="w-7 h-7 text-warm mb-3" />
            <h2 className="font-display font-bold text-xl text-text-primary">250+ Full-Time Specialists</h2>
            <p className="text-sm text-text-secondary mt-2">
              Dedicated teams across e-commerce, ghost mannequin, automotive, jewelry, fashion, and
              real estate — never crowdsourced gig workers.
            </p>
          </div>
          <div className="digi-card p-6">
            <ShieldCheck className="w-7 h-7 text-blue mb-3" />
            <h2 className="font-display font-bold text-xl text-text-primary">Enterprise NDA Security</h2>
            <p className="text-sm text-text-secondary mt-2">
              Role-restricted studio workstations, private SFTP transfers, and scheduled file purge
              policies protect unreleased collections.
            </p>
          </div>
        </div>
      </section>

      {/* 6-step managed workflow */}
      <section className="py-16">
        <div className="max-w-container mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="section-label">Managed Onboarding</span>
            <h2 className="font-display font-bold text-3xl text-text-primary mt-2">
              6-step outsourcing workflow
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {SIX_STEPS.map((st) => (
              <div key={st.num} className="digi-card p-6">
                <span className="font-mono text-xs text-accent">{st.num}</span>
                <h3 className="font-display font-bold text-lg text-text-primary mt-2">{st.title}</h3>
                <p className="text-sm text-text-secondary mt-2 leading-relaxed">{st.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
