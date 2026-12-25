'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import FaqAccordion from './FaqAccordion';

const CATEGORIES = ['All', 'General', 'Pricing', 'Process', 'Quality', 'Technical', 'Services', 'FreeTrial'];

export default function FaqHubClient({ faqs = [] }) {
  const [activeCat, setActiveCat] = useState('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return faqs.filter((f) => {
      const catOk = activeCat === 'All' || f.category === activeCat;
      const textOk =
        !q ||
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [faqs, activeCat, query]);

  return (
    <div className="space-y-8">
      {/* Search + Category pills */}
      <div className="space-y-4">
        <div className="relative max-w-xl mx-auto">
          <Search className="w-4 h-4 text-text-muted absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pricing, turnaround, NDA, formats, ghost mannequin..."
            className="digi-input pl-11"
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCat(cat)}
              className={`px-4 py-2 rounded-xl text-xs font-mono uppercase tracking-wider border transition-colors ${
                activeCat === cat
                  ? 'bg-accent text-[#06090F] border-accent font-semibold'
                  : 'bg-bg-card text-text-secondary border-slate-400/15 hover:border-accent/40 hover:text-text-primary'
              }`}
            >
              {cat === 'FreeTrial' ? 'Free Trial' : cat}
            </button>
          ))}
        </div>
      </div>

      {filtered.length > 0 ? (
        <FaqAccordion faqs={filtered} defaultOpenIndex={0} />
      ) : (
        <div className="digi-card p-8 text-center text-text-secondary text-sm">
          No FAQs matched &ldquo;{query}&rdquo;. Try another keyword or reach out on our Contact
          page.
        </div>
      )}
    </div>
  );
}
