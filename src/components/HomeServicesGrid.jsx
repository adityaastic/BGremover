'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';
import BeforeAfterSlider from './BeforeAfterSlider';
import { ServiceEnquiryModal } from './Modals';
import { ScrollReveal } from './MotionPrimitives';

export default function HomeServicesGrid({ services = [] }) {
  const [modalService, setModalService] = useState(null);

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {services.map((svc, idx) => (
          <ScrollReveal key={svc._id || svc.slug} delay={idx * 60}>
            <article className="digi-card overflow-hidden flex flex-col h-full hover:border-accent/35 transition-all group">
              <div className="p-3 pb-0">
                <BeforeAfterSlider
                  beforeImage={svc.beforeImage}
                  afterImage={svc.afterImage}
                  caption=""
                  alt={svc.title}
                  aspectClass="aspect-[4/3]"
                  initialPosition={48}
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-warm">
                    From ${svc.startingPrice}/img
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-text-muted">
                    <Sparkles className="w-3 h-3 text-accent" /> 24hr SLA
                  </span>
                </div>
                <h3 className="font-display text-xl font-bold text-text-primary group-hover:text-accent transition-colors">
                  <Link href={`/${svc.slug}`}>{svc.title}</Link>
                </h3>
                <p className="text-sm text-text-secondary mt-2 leading-relaxed flex-1">
                  {svc.shortDescription}
                </p>
                <div className="mt-5 pt-4 border-t border-slate-400/10 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setModalService(svc.title)}
                    className="px-4 py-2 rounded-xl bg-accent/10 border border-accent/30 text-accent text-xs font-display font-semibold hover:bg-accent hover:text-[#06090F] transition-colors"
                  >
                    Get Started
                  </button>
                  <Link
                    href={`/${svc.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-text-secondary hover:text-accent transition-colors"
                  >
                    View details <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </article>
          </ScrollReveal>
        ))}
      </div>

      <ServiceEnquiryModal
        open={Boolean(modalService)}
        serviceName={modalService || ''}
        onClose={() => setModalService(null)}
        sourcePage="/"
      />
    </>
  );
}
