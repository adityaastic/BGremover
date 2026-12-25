import { CreditCard, ShieldCheck, Clock, Sparkles, Lock, Award } from 'lucide-react';
import FreeTrialForm from '@/components/FreeTrialForm';
import FaqAccordion from '@/components/FaqAccordion';
import { getFaqs } from '@/lib/data';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Free Trial — Send Up to 3 Images Free',
  description:
    'Test Digi5 Studios photo editing quality free. Upload up to 3 images or paste Google Drive / Dropbox links and receive retouched samples in 24 hours.',
  alternates: { canonical: '/free-trial' },
};

const TRIAL_STEPS = [
  {
    num: '01',
    title: 'Upload up to 3 images',
    desc: 'Drag and drop JPG, PNG, PSD, TIFF, or RAW files (up to 10MB each) or paste a cloud folder link.',
  },
  {
    num: '02',
    title: 'Editors retouch to spec',
    desc: 'Specialist retouchers process your images manually in Adobe Photoshop and run 3-stage QC.',
  },
  {
    num: '03',
    title: 'Delivered in 24 hours',
    desc: 'Inspect the finished samples in your inbox before spending a single dollar.',
  },
];

const GUARANTEES = [
  { icon: CreditCard, title: 'Zero Credit Card', desc: 'No payment details, no auto-billing, no obligation.' },
  { icon: Clock, title: '24-Hour Delivery', desc: 'Fast turnaround even for complex vehicles or jewelry.' },
  { icon: Lock, title: 'NDA Protected', desc: 'Strict confidentiality for unreleased product launches.' },
  { icon: Award, title: '100% Human Craft', desc: 'Hand-drawn paths and natural retouching by senior editors.' },
];

export default async function FreeTrialPage() {
  const allFaqs = await getFaqs();
  const trialFaqs = [
    ...allFaqs.filter((f) => f.category === 'FreeTrial'),
    ...allFaqs.filter((f) => f.category !== 'FreeTrial').slice(0, 5),
  ].slice(0, 7);

  return (
    <div className="hero-ambient pb-24">
      {/* Hero */}
      <section className="pt-12 pb-10 text-center">
        <div className="max-w-container mx-auto px-6">
          <span className="pill-badge mb-5">
            <ShieldCheck className="w-3.5 h-3.5" /> No Credit Card · No Obligation
          </span>
          <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[54px] tracking-[-0.03em] text-text-primary">
            Try us{' '}
            <span className="relative inline-block text-accent">
              free
              <span className="block h-[3px] w-full bg-accent/70 rounded-full mt-1" />
            </span>
          </h1>
          <p className="text-text-secondary text-base sm:text-lg mt-5 max-w-2xl mx-auto leading-relaxed">
            Send us up to 3 images. We&apos;ll retouch them to your exact specifications and deliver
            within 24 hours — completely free. See our quality firsthand before you spend a single
            dollar.
          </p>
        </div>
      </section>

      {/* Upload Form */}
      <section className="pb-16">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-7">
            <span className="section-label">Start your free trial</span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary mt-1.5">
              Send us your images
            </h2>
            <p className="text-sm text-text-secondary mt-1">
              Fill in your details, upload up to 3 images, and we&apos;ll get to work immediately.
            </p>
          </div>
          <FreeTrialForm sourcePage="/free-trial" />
        </div>
      </section>

      {/* How the free trial works */}
      <section className="py-16 bg-[#080C15] border-y border-slate-400/10">
        <div className="max-w-container mx-auto px-6">
          <div className="text-center mb-10">
            <span className="section-label">Simple 3-Step Trial</span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary mt-2">
              How the free trial works
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TRIAL_STEPS.map((st) => (
              <div key={st.num} className="digi-card p-6">
                <span className="font-mono text-xs px-2.5 py-1 rounded bg-accent/10 text-accent border border-accent/25">
                  {st.num}
                </span>
                <h3 className="font-display font-bold text-lg text-text-primary mt-4">
                  {st.title}
                </h3>
                <p className="text-sm text-text-secondary mt-2 leading-relaxed">{st.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Our guarantees */}
      <section className="py-16">
        <div className="max-w-container mx-auto px-6">
          <div className="text-center mb-10">
            <span className="section-label">Risk-Free Promise</span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary mt-2">
              Our guarantees
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {GUARANTEES.map((g) => {
              const Icon = g.icon;
              return (
                <div key={g.title} className="digi-card p-6">
                  <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/25 flex items-center justify-center text-accent mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-bold text-base text-text-primary">{g.title}</h3>
                  <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">{g.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7-Question FAQ Accordion */}
      <section className="pt-8">
        <div className="max-w-3xl mx-auto px-6">
          <div className="text-center mb-8">
            <span className="section-label inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Free Trial FAQs
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary mt-2">
              Common questions
            </h2>
          </div>
          <FaqAccordion faqs={trialFaqs} />
        </div>
      </section>
    </div>
  );
}
