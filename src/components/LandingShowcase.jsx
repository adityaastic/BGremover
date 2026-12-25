'use client';

import { useState } from 'react';
import { Car, Bike } from 'lucide-react';
import BeforeAfterSlider from './BeforeAfterSlider';

const SAMPLES = {
  car: {
    label: 'Car',
    before: '/images/autocut/car-before.jpg',
    after: '/images/autocut/car-after.jpg',
    caption: 'AI Cutout + Obsidian Showroom',
  },
  bike: {
    label: 'Bike',
    before: '/images/autocut/bike-before.jpg',
    after: '/images/autocut/bike-after.jpg',
    caption: 'AI Cutout + Pure White Studio',
  },
};

export default function LandingShowcase() {
  const [active, setActive] = useState('car');
  const current = SAMPLES[active];

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-bg-card border border-white/[0.08]">
        <button
          type="button"
          onClick={() => setActive('car')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
            active === 'car'
              ? 'bg-accent text-[#06090F] font-semibold'
              : 'text-text-secondary hover:text-white'
          }`}
        >
          <Car className="w-3.5 h-3.5" />
          Cars
        </button>
        <button
          type="button"
          onClick={() => setActive('bike')}
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
            active === 'bike'
              ? 'bg-accent text-[#06090F] font-semibold'
              : 'text-text-secondary hover:text-white'
          }`}
        >
          <Bike className="w-3.5 h-3.5" />
          Bikes / Motorcycles
        </button>
      </div>

      <BeforeAfterSlider
        key={active}
        beforeImage={current.before}
        afterImage={current.after}
        beforeLabel="ORIGINAL"
        afterLabel="AUTOCUT AI"
        caption={current.caption}
        alt={`AutoCut Studio ${current.label} background removal comparison`}
        aspectClass="aspect-[16/10]"
        priority
      />
    </div>
  );
}
