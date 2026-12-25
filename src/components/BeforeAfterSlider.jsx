'use client';

import { useCallback, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

export default function BeforeAfterSlider({
  beforeImage,
  afterImage,
  beforeLabel = 'ORIGINAL',
  afterLabel = 'TSW AUTO AI',
  caption = '',
  alt = 'Vehicle background removal before and after comparison',
  aspectClass = 'aspect-[16/10]',
  initialPosition = 48,
  priority = false,
  beforeCheckerboard = false,
  afterCheckerboard = false,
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
      className={`relative w-full ${aspectClass} overflow-hidden rounded-2xl border border-gray-200 bg-gray-100 select-none cursor-ew-resize touch-none group`}
    >
      {/* After Layer (Right / Base) */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          afterCheckerboard ? 'checkerboard' : 'bg-gray-100'
        }`}
      >
        <img
          src={afterImage}
          alt={`${alt} — After`}
          draggable={false}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          className="w-full h-full object-cover"
        />
      </div>

      {/* Before Layer (Left / Clipped) */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          beforeCheckerboard ? 'checkerboard' : 'bg-gray-100'
        }`}
        style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
      >
        <img
          src={beforeImage}
          alt={`${alt} — Before`}
          draggable={false}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          className="w-full h-full object-cover"
        />
      </div>

      {/* Labels */}
      <span className="absolute top-3.5 left-3.5 z-10 px-2.5 py-1 rounded-md text-[10px] font-mono font-semibold tracking-wider uppercase bg-gray-950/80 text-white backdrop-blur-sm">
        {beforeLabel}
      </span>
      <span className="absolute top-3.5 right-3.5 z-10 px-2.5 py-1 rounded-md text-[10px] font-mono font-semibold tracking-wider uppercase bg-accent text-white">
        {afterLabel}
      </span>

      {/* Divider Line & Handle */}
      <div
        className="absolute top-0 bottom-0 z-20 w-[2px] bg-white shadow-[0_0_8px_rgba(0,0,0,0.35)] pointer-events-none"
        style={{ left: `${percent}%` }}
      >
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white border border-gray-200 text-gray-900 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
          <MoveHorizontal className="w-4 h-4 text-gray-900" strokeWidth={2.25} />
        </div>
      </div>

      {/* Optional Caption */}
      {caption ? (
        <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-30 max-w-[90%] px-3.5 py-1 rounded-full bg-gray-950/80 backdrop-blur-sm text-[11px] text-white font-medium truncate pointer-events-none">
          {caption}
        </div>
      ) : null}
    </div>
  );
}
