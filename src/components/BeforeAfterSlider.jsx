'use client';

import { useCallback, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

export default function BeforeAfterSlider({
  beforeImage,
  afterImage,
  beforeLabel = 'BEFORE',
  afterLabel = 'AFTER',
  caption = 'Retouched — clean, vibrant, ready to sell',
  alt = 'Photo editing before and after comparison',
  aspectClass = 'aspect-[4/3]',
  initialPosition = 46,
  priority = false,
}) {
  const containerRef = useRef(null);
  const [percent, setPercent] = useState(initialPosition);
  const [dragging, setDragging] = useState(false);

  const updatePosition = useCallback((clientX) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    setPercent(Math.round((x / rect.width) * 1000) / 10);
  }, []);

  const handlePointerDown = (e) => {
    setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updatePosition(e.clientX);
  };

  const handlePointerMove = (e) => {
    if (!dragging) return;
    updatePosition(e.clientX);
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setPercent((p) => Math.max(0, p - 5));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setPercent((p) => Math.min(100, p + 5));
    }
  };

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label={alt}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`relative w-full ${aspectClass} overflow-hidden rounded-2xl border border-slate-400/15 bg-bg-card select-none cursor-ew-resize touch-none group shadow-2xl`}
    >
      {/* After Image (Base layer) */}
      <img
        src={afterImage}
        alt={`${alt} - After retouching`}
        draggable={false}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      {/* Before Image (Clipped overlay) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
      >
        <img
          src={beforeImage}
          alt={`${alt} - Before retouching`}
          draggable={false}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          className="w-full h-full object-cover"
        />
      </div>

      {/* Top Labels */}
      <span className="absolute top-3.5 left-3.5 z-10 px-2.5 py-1 rounded-md text-[10px] font-mono font-semibold tracking-wider uppercase bg-coral/90 text-white shadow">
        {beforeLabel}
      </span>
      <span className="absolute top-3.5 right-3.5 z-10 px-2.5 py-1 rounded-md text-[10px] font-mono font-semibold tracking-wider uppercase bg-accent text-[#06090F] shadow">
        {afterLabel}
      </span>

      {/* Divider Line & Circular Handle */}
      <div
        className="absolute top-0 bottom-0 z-20 w-[2px] bg-white/95 shadow-[0_0_12px_rgba(0,0,0,0.65)] pointer-events-none"
        style={{ left: `${percent}%` }}
      >
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white border-2 border-accent text-[#06090F] flex items-center justify-center shadow-[0_0_24px_rgba(0,212,170,0.5)] group-hover:scale-105 transition-transform">
          <MoveHorizontal className="w-5 h-5 text-accent-dim" strokeWidth={2.5} />
        </div>
      </div>

      {/* Caption pill (z-30 sits cleanly above divider line) */}
      {caption ? (
        <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-30 max-w-[90%] px-4 py-1.5 rounded-full bg-[#06090F]/88 backdrop-blur-md border border-slate-400/20 text-xs text-accent font-medium truncate pointer-events-none shadow-lg">
          {caption}
        </div>
      ) : null}
    </div>
  );
}
