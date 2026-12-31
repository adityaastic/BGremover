'use client';

import { useEffect, useRef, useState } from 'react';
import { compositeSeeThroughGlassInPlace } from '@/lib/vehicle-glass-compositor';

/**
 * Live Browser Automotive Glass Opacity Layer:
 * Uses the exact same `compositeSeeThroughGlassInPlace` engine as server-side `compositor.js`
 * to lower the alpha/opacity strictly inside the smooth 2-zone glass mask so the live background
 * behind the car naturally shows through at 60 FPS with zero seam offset, zero stretch, and zero distortion.
 */
export default function VehicleGlassCanvas({
  cutoutUrl,
  glassMaskUrl,
  transform = { x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 },
  material = {},
  active = false,
  onReadyChange,
}) {
  const canvasRef = useRef(null);
  const cutoutImgRef = useRef(null);
  const maskImgRef = useRef(null);
  const offMaskRef = useRef(null);
  const rafRef = useRef(0);

  const [cutVer, setCutVer] = useState(0);
  const [maskVer, setMaskVer] = useState(0);

  // Load cutout image once per URL
  useEffect(() => {
    if (!cutoutUrl) {
      cutoutImgRef.current = null;
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      cutoutImgRef.current = img;
      setCutVer((v) => v + 1);
    };
    img.src = cutoutUrl;
    return () => {
      cancelled = true;
    };
  }, [cutoutUrl]);

  // Load 2-zone glass mask PNG once per URL
  useEffect(() => {
    if (!glassMaskUrl) {
      maskImgRef.current = null;
      setMaskVer((v) => v + 1);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      maskImgRef.current = img;
      setMaskVer((v) => v + 1);
    };
    img.onerror = () => {
      if (!cancelled) {
        maskImgRef.current = null;
        setMaskVer((v) => v + 1);
      }
    };
    img.src = glassMaskUrl;
    return () => {
      cancelled = true;
    };
  }, [glassMaskUrl]);

  // Apply smooth glass opacity reduction whenever cutout, mask, or tint sliders change.
  // Native browser alpha compositing lets the real background show through automatically while dragging/zooming/rotating!
  useEffect(() => {
    if (!active) {
      onReadyChange?.(false);
      return;
    }
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    rafRef.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const cutImg = cutoutImgRef.current;
      const maskImg = maskImgRef.current;
      if (!canvas || !cutImg || !maskImg) return;

      const natW = cutImg.naturalWidth || 800;
      const natH = cutImg.naturalHeight || 600;
      const maxWork = 1200;
      const workScale = Math.min(1, maxWork / Math.max(natW, natH));
      const w = Math.max(64, Math.round(natW * workScale));
      const h = Math.max(64, Math.round(natH * workScale));

      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(cutImg, 0, 0, w, h);
      const carImgData = ctx.getImageData(0, 0, w, h);

      let mCanvas = offMaskRef.current;
      if (!mCanvas) {
        mCanvas = document.createElement('canvas');
        offMaskRef.current = mCanvas;
      }
      if (mCanvas.width !== w || mCanvas.height !== h) {
        mCanvas.width = w;
        mCanvas.height = h;
      }
      const mctx = mCanvas.getContext('2d', { willReadFrequently: true });
      mctx.clearRect(0, 0, w, h);
      mctx.drawImage(maskImg, 0, 0, w, h);
      const maskImgData = mctx.getImageData(0, 0, w, h);

      compositeSeeThroughGlassInPlace({
        carRgba: carImgData.data,
        carW: w,
        carH: h,
        glassMaskRgba: maskImgData.data,
        options: {
          frontTint: material?.frontGlassTint ?? 42,
          rearTint: material?.rearGlassTint ?? 58,
          isChromaCutout: material?.glassSource === 'chroma-cutout',
        },
      });

      ctx.putImageData(carImgData, 0, 0);
      onReadyChange?.(true);
    });

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [
    active,
    cutVer,
    maskVer,
    material?.frontGlassTint,
    material?.rearGlassTint,
    material?.glassSource,
  ]);

  if (!active || !cutoutUrl || !glassMaskUrl) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="editor-glass-composite-canvas"
      className="absolute inset-0 w-full h-full object-contain pointer-events-none z-[15]"
      style={{
        transform: `scaleX(${transform?.flipX ? -1 : 1})`,
      }}
    />
  );
}
