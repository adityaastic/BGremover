import Link from 'next/link';
import { CheckCircle2, AlertTriangle, ChevronRight, Sparkles } from 'lucide-react';
import BeforeAfterSlider from '@/components/BeforeAfterSlider';

export const metadata = {
  title: 'Human vs AI Photo Editing — 99.8% First-Pass Accuracy',
  description:
    'Compare 100% human-verified commercial photo editing (99.8% accuracy) against automated AI editing tools (71-84% accuracy) across jewelry, apparel, and cars.',
  alternates: { canonical: '/human-vs-ai-editing' },
};

const COMPARE = [
  { metric: 'First-Pass Commercial Approval', human: '99.8%', ai: '71% – 84%' },
  { metric: 'Jewelry, Glass & Fine Hair Edges', human: 'Hand-traced Photoshop paths + alpha masks', ai: 'Frequent jagged halos & missing edges' },
  { metric: 'Multi-SKU Brand Color Fidelity', human: 'Pantone / swatch calibrated across sets', ai: 'Frame-by-frame exposure & tint drift' },
  { metric: 'Ghost Mannequin Neck Joints', human: 'Realistic 3D interior shading & seam match', ai: 'Distorted collars & synthetic artifacts' },
  { metric: 'Automotive Glass & Reflections', human: 'Clean showroom reflections & true shadows', ai: 'Warped windshields & floating tires' },
  { metric: 'Custom Brand Style Guides', human: 'Dedicated PM follows exact margin & shadow rules', ai: 'Generic one-size-fits-all presets' },
];

export default function HumanVsAiEditingPage() {
  return (
    <div className="hero-ambient pb-24">
      <section className="pt-12 pb-14">
        <div className="max-w-container mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <span className="pill-badge mb-5">
              <Sparkles className="w-3.5 h-3.5" /> Quality Benchmark
            </span>
            <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-[-0.03em] text-text-primary leading-tight">
              Human vs AI photo editing: <span className="text-accent">99.8% accuracy</span> vs
              costly rework
            </h1>
            <p className="text-text-secondary text-base sm:text-lg mt-5 leading-relaxed">
              Automated AI background removers fail on reflective jewelry, sheer apparel, flyaway
              hair, and color-critical fashion — leaving teams to manually fix 1 in 4 images. Digi5
              Studios pairs smart workflow routing with 100% human retouching starting at
              $0.20/image.
            </p>
            <div className="flex flex-wrap gap-4 mt-8">
              <Link href="/free-trial" className="btn-primary">
                Test Human Quality Free <ChevronRight className="w-4 h-4" />
              </Link>
              <Link href="/pricing-order" className="btn-outline">
                See Pricing
              </Link>
            </div>
          </div>

          <BeforeAfterSlider
            beforeImage="/images/showcase/clipping-before.jpg"
            afterImage="/images/showcase/clipping-after.jpg"
            caption="Fine jewelry facets & metal edges require precision human pen paths"
            alt="Human retouching jewelry comparison"
          />
        </div>
      </section>

      <section className="pb-16">
        <div className="max-w-4xl mx-auto px-6">
          <div className="rounded-2xl bg-bg-card border border-slate-400/15 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[620px]">
              <thead>
                <tr className="border-b border-slate-400/15 bg-bg-surface/80 text-xs font-mono uppercase tracking-wider">
                  <th className="py-4 px-6 text-text-muted">Criteria</th>
                  <th className="py-4 px-6 text-accent">Digi5 Human-Verified</th>
                  <th className="py-4 px-6 text-coral">AI-Only Tools</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400/10 text-sm">
                {COMPARE.map((c) => (
                  <tr key={c.metric} className="hover:bg-bg-surface/40">
                    <td className="py-4 px-6 font-display font-semibold text-text-primary">
                      {c.metric}
                    </td>
                    <td className="py-4 px-6 text-text-primary">
                      <span className="inline-flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
                        {c.human}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-text-muted">
                      <span className="inline-flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-coral shrink-0" />
                        {c.ai}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
