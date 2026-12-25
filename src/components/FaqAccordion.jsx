'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export default function FaqAccordion({ faqs = [], defaultOpenIndex = 0 }) {
  const [openIndex, setOpenIndex] = useState(defaultOpenIndex);

  if (!faqs.length) return null;

  return (
    <div className="space-y-3">
      {faqs.map((faq, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div
            key={faq._id || faq.question || idx}
            className={`rounded-2xl border transition-colors ${
              isOpen
                ? 'bg-bg-card border-accent/35'
                : 'bg-bg-card/70 border-slate-400/10 hover:border-slate-400/25'
            }`}
          >
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? -1 : idx)}
              aria-expanded={isOpen}
              className="w-full flex items-center justify-between gap-4 px-5 sm:px-6 py-4 sm:py-5 text-left"
            >
              <span className="font-display font-semibold text-base text-text-primary leading-snug">
                {faq.question}
              </span>
              <ChevronDown
                className={`w-5 h-5 text-accent shrink-0 transition-transform duration-200 ${
                  isOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {isOpen ? (
              <div className="px-5 sm:px-6 pb-5 text-sm text-text-secondary leading-relaxed border-t border-slate-400/10 pt-3.5">
                {faq.answer}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
