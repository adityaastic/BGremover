'use client';

import { useState } from 'react';
import BeforeAfterSlider from './BeforeAfterSlider';

const SHOWCASE_EXAMPLES = [
  {
    id: 'car-transparent',
    tab: 'Car → Transparent',
    title: 'Original Dealership Bay Photo → Transparent PNG',
    subtitle: 'White BMW X1 isolated cleanly from a busy service bay with crisp edges around tires, mirrors, and glass.',
    before: '/images/showcase/dealer-bmw-before.webp',
    after: '/images/showcase/dealer-bmw-cutout.webp',
    beforeLabel: 'ORIGINAL CAR',
    afterLabel: 'TRANSPARENT PNG',
    beforeCheckerboard: false,
    afterCheckerboard: true,
  },
  {
    id: 'car-studio',
    tab: 'Transparent → Dealership Showroom',
    title: 'Transparent Car → Branded LED Showroom',
    subtitle: 'Honda Civic composited onto Lallier Honda Chambly LED showroom with realistic tire shadow and glossy floor reflection.',
    before: '/images/showcase/dealer-civic-cutout.webp',
    after: '/images/showcase/dealer-civic-after.webp',
    beforeLabel: 'TRANSPARENT PNG',
    afterLabel: 'DEALERSHIP SHOWROOM',
    beforeCheckerboard: true,
    afterCheckerboard: false,
  },
  {
    id: 'bike-transparent',
    tab: 'Bike → Transparent',
    title: 'Original Bike Photo → Transparent PNG',
    subtitle: 'Ducati SuperSport lifted cleanly from a dim garage with sharp spokes, mirrors, and fairings.',
    before: '/images/showcase/bike-ducati-before.webp',
    after: '/images/showcase/bike-ducati-cutout.webp',
    beforeLabel: 'ORIGINAL BIKE',
    afterLabel: 'TRANSPARENT PNG',
    beforeCheckerboard: false,
    afterCheckerboard: true,
  },
  {
    id: 'bike-outdoor',
    tab: 'Bike → Cinematic',
    title: 'Transparent Bike → Cinematic Outdoor Background',
    subtitle: 'Harley-Davidson LiveWire placed directly onto a red-rock canyon sunset highway.',
    before: '/images/showcase/bike-livewire-cutout.webp',
    after: '/images/showcase/bike-livewire-after.webp',
    beforeLabel: 'TRANSPARENT PNG',
    afterLabel: 'CINEMATIC OUTDOOR',
    beforeCheckerboard: true,
    afterCheckerboard: false,
  },
];

export default function LandingShowcase({ examples = SHOWCASE_EXAMPLES }) {
  const list = Array.isArray(examples) && examples.length > 0 ? examples : SHOWCASE_EXAMPLES;
  const [activeId, setActiveId] = useState(list[0].id);
  const current = list.find((ex) => ex.id === activeId) || list[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {list.map((ex) => {
          const active = ex.id === activeId;
          return (
            <button
              key={ex.id}
              type="button"
              onClick={() => setActiveId(ex.id)}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors ${
                active
                  ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                  : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400 hover:text-text-primary'
              }`}
            >
              {ex.tab}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-8">
          <BeforeAfterSlider
            key={current.id}
            beforeImage={current.before}
            afterImage={current.after}
            beforeLabel={current.beforeLabel}
            afterLabel={current.afterLabel}
            beforeCheckerboard={current.beforeCheckerboard}
            afterCheckerboard={current.afterCheckerboard}
            alt={current.title}
            aspectClass={current.id.startsWith('car-') ? 'aspect-[4/3]' : 'aspect-[16/10]'}
          />
        </div>
        <div className="lg:col-span-4 space-y-4">
          <p className="section-label">Interactive Comparison</p>
          <h3 className="font-display font-bold text-2xl text-text-primary leading-snug">
            {current.title}
          </h3>
          <p className="text-sm text-text-secondary leading-relaxed">{current.subtitle}</p>
          <p className="text-xs font-mono text-text-muted pt-2 border-t border-gray-200">
            Drag the handle left or right to inspect edge accuracy around tires, mirrors, and glass.
          </p>
        </div>
      </div>
    </div>
  );
}
