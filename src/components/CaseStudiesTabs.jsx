'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Quote, ChevronRight, Globe } from 'lucide-react';
import BeforeAfterSlider from './BeforeAfterSlider';

export default function CaseStudiesTabs({ caseStudies = [] }) {
  const [activeSlug, setActiveSlug] = useState(caseStudies[0]?.slug || '');
  const active = caseStudies.find((c) => c.slug === activeSlug) || caseStudies[0];

  if (!active) return null;

  return (
    <div className="space-y-8">
      {/* Interactive Client Tabs */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {caseStudies.map((cs) => {
          const selected = cs.slug === active.slug;
          return (
            <button
              key={cs.slug}
              type="button"
              onClick={() => setActiveSlug(cs.slug)}
              className={`px-5 py-2.5 rounded-xl font-display font-semibold text-sm border transition-all ${
                selected
                  ? 'bg-accent text-[#06090F] border-accent shadow-accent'
                  : 'bg-bg-card text-text-secondary border-slate-400/15 hover:border-accent/40 hover:text-text-primary'
              }`}
            >
              {cs.clientName}
            </button>
          );
        })}
      </div>

      {/* Active Case Study Spotlight */}
      <article className="digi-card p-6 sm:p-10 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-8 lg:gap-10 items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <span className="pill-badge">{active.industry}</span>
              {active.country ? (
                <span className="inline-flex items-center gap-1 text-xs font-mono text-text-muted">
                  <Globe className="w-3.5 h-3.5 text-accent" /> {active.country}
                </span>
              ) : null}
            </div>

            <h2 className="font-display font-bold text-2xl sm:text-3xl text-text-primary leading-tight">
              {active.headline}
            </h2>
            <p className="text-text-secondary mt-3 leading-relaxed">{active.summary}</p>

            {/* KPI Metrics */}
            {active.metrics?.length ? (
              <div className="grid grid-cols-3 gap-3 mt-6">
                {active.metrics.map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl bg-bg-surface border border-slate-400/15 p-3.5 text-center"
                  >
                    <p className="font-display font-bold text-lg sm:text-2xl text-accent">
                      {m.value}
                    </p>
                    <p className="text-[11px] font-mono text-text-muted mt-0.5">{m.label}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <BeforeAfterSlider
            beforeImage={active.beforeImage}
            afterImage={active.afterImage}
            caption={`${active.clientName} — Production comparison`}
            alt={`${active.clientName} photo editing case study`}
            aspectClass="aspect-[4/3]"
          />
        </div>

        {/* Challenge / Solution / Results */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-6 border-t border-slate-400/10">
          <div className="rounded-2xl bg-bg-surface/60 border border-slate-400/10 p-5">
            <span className="section-label text-coral">The Challenge</span>
            <p className="text-sm text-text-secondary mt-2.5 leading-relaxed">{active.challenge}</p>
          </div>
          <div className="rounded-2xl bg-bg-surface/60 border border-slate-400/10 p-5">
            <span className="section-label text-blue">Digi5 Solution</span>
            <p className="text-sm text-text-secondary mt-2.5 leading-relaxed">{active.solution}</p>
          </div>
          <div className="rounded-2xl bg-bg-surface/60 border border-accent/25 p-5">
            <span className="section-label">Verified Results</span>
            <ul className="mt-2.5 space-y-2">
              {(active.results || []).map((r) => (
                <li key={r} className="flex items-start gap-2 text-sm text-text-primary">
                  <CheckCircle2 className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {active.quote ? (
          <blockquote className="rounded-2xl bg-accent/[0.06] border border-accent/25 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Quote className="w-6 h-6 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-sm sm:text-base text-text-primary italic leading-relaxed">
                  &ldquo;{active.quote}&rdquo;
                </p>
                {active.quoteAuthor ? (
                  <footer className="text-xs font-mono text-text-muted mt-2">
                    — {active.quoteAuthor}
                  </footer>
                ) : null}
              </div>
            </div>
            <Link href="/free-trial" className="btn-primary shrink-0 text-sm py-3">
              Try 3 Images Free <ChevronRight className="w-4 h-4" />
            </Link>
          </blockquote>
        ) : null}
      </article>
    </div>
  );
}
