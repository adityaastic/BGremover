'use client';

import { useEffect, useRef, useState } from 'react';
import { compositeSeeThroughGlassInPlace } from '@/lib/vehicle-glass-compositor';

function parseHexRgb(hex = '#FFFFFF') {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || '').trim());
  if (!m) return [225, 228, 232];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

/**
 * Live Browser See-Through Automotive Glass Compositor:
 * Uses the exact same `compositeSeeThroughGlassInPlace` engine as server-side `compositor.js`
 * so switching backgrounds, moving/scaling/flipping the car, or adjusting Front/Rear tint
 * updates the see-through windows live in real time — 1:1 with Downloads & Bulk Mode.
 */
export default function VehicleGlassCanvas({
  cutoutUrl,
  glassMaskUrl,
  bgType = 'transparent',
  bgUrl = '',
  bgColor = '#FFFFFF',
  bgTransform = { x: 0, y: 0, scale: 1 },
  transform = { x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 },
  floorOffsetY = 0.05,
  material = {},
  stageRef,
  zoom = 1,
  active = false,
  onReadyChange,
}) {
  const canvasRef = useRef(null);
  const cutoutImgRef = useRef(null);
  const maskImgRef = useRef(null);
  const bgImgRef = useRef(null);
  const offBgRef = useRef(null);
  const offMaskRef = useRef(null);
  const offSliceRef = useRef(null);
  const rafRef = useRef(0);

  const [cutVer, setCutVer] = useState(0);
  const [maskVer, setMaskVer] = useState(0);
  const [bgVer, setBgVer] = useState(0);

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

  // Load background image once per URL
  useEffect(() => {
    if (!bgUrl || bgType === 'solid' || bgType === 'transparent') {
      bgImgRef.current = null;
      setBgVer((v) => v + 1);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      bgImgRef.current = img;
      setBgVer((v) => v + 1);
    };
    img.src = bgUrl;
    return () => {
      cancelled = true;
    };
  }, [bgUrl, bgType]);

  // Live 60 FPS RAF recomposition whenever background, car transform, or tint changes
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
      const maxWork = 900;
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

      // Prepare aligned glass mask ImageData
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

      // Sample exact aligned background pixels directly behind this car canvas on the live stage!
      let bgRgba = null;
      let bgW = 0;
      let bgH = 0;
      let pasteLeft = 0;
      let pasteTop = 0;
      const solidRgb = bgType === 'solid' ? parseHexRgb(bgColor) : null;

      const bgImg = bgImgRef.current;
      const stageEl = stageRef?.current;
      if (bgImg && bgType !== 'solid' && bgType !== 'transparent') {
        const stageRect = stageEl?.getBoundingClientRect();
        const carRect = canvas.getBoundingClientRect();

        // Render transformed background into reusable stage buffer matching stage aspect
        const stageAspect =
          stageRect && stageRect.height > 10 ? stageRect.width / stageRect.height : 1.6;
        bgW = 960;
        bgH = Math.max(240, Math.round(bgW / stageAspect));

        let bCanvas = offBgRef.current;
        if (!bCanvas) {
          bCanvas = document.createElement('canvas');
          offBgRef.current = bCanvas;
        }
        if (bCanvas.width !== bgW || bCanvas.height !== bgH) {
          bCanvas.width = bgW;
          bCanvas.height = bgH;
        }
        const bctx = bCanvas.getContext('2d', { willReadFrequently: true });
        bctx.clearRect(0, 0, bgW, bgH);

        // Match CSS `object-cover` + `bgTransform` (translate + scale around center)
        const bNatW = bgImg.naturalWidth || bgW;
        const bNatH = bgImg.naturalHeight || bgH;
        const coverScale = Math.max(bgW / bNatW, bgH / bNatH);
        const drawW = bNatW * coverScale;
        const drawH = bNatH * coverScale;

        bctx.save();
        bctx.translate(
          bgW / 2 + (bgTransform?.x || 0) * bgW,
          bgH / 2 + (bgTransform?.y || 0) * bgH
        );
        bctx.scale(bgTransform?.scale || 1, bgTransform?.scale || 1);
        bctx.drawImage(bgImg, -drawW / 2, -drawH / 2, drawW, drawH);
        bctx.restore();

        // Project the exact `object-contain` rendered image rectangle (NOT the outer letterboxed canvas box!)
        // directly into the car canvas's (w x h) local space so wall seams & horizon lines align 1:1 with zero stretch!
        let relLeft = 0.08;
        let relTop = 0.12;
        let relW = 0.84;
        let relH = 0.76;

        if (stageRect && carRect && stageRect.width > 10 && stageRect.height > 10 && carRect.width > 10 && carRect.height > 10) {
          const boxW = carRect.width;
          const boxH = carRect.height;
          const imgAspect = w / Math.max(1, h);
          const boxAspect = boxW / Math.max(1, boxH);
          let contentW = boxW;
          let contentH = boxH;
          let offsetX = 0;
          let offsetY = 0;
          if (imgAspect > boxAspect) {
            contentH = boxW / imgAspect;
            offsetY = (boxH - contentH) / 2;
          } else {
            contentW = boxH * imgAspect;
            offsetX = (boxW - contentW) / 2;
          }
          relLeft = (carRect.left + offsetX - stageRect.left) / stageRect.width;
          relTop = (carRect.top + offsetY - stageRect.top) / stageRect.height;
          relW = contentW / stageRect.width;
          relH = contentH / stageRect.height;
        } else {
          const effS = (transform?.scale || 0.85) * 0.94;
          relW = 0.88 * effS;
          relH = 0.72 * effS;
          relLeft = (1 - relW) / 2 + (transform?.x || 0);
          relTop = (1 - relH) / 2 + (transform?.y || 0) + floorOffsetY;
        }

        // Extract the background region matching the car's exact content box, and flip horizontally if car is flipped
        // (because this canvas itself is flipped via CSS scaleX(-1) to stay locked with the cutout!)
        let bgSliceCanvas = offSliceRef.current;
        if (!bgSliceCanvas) {
          bgSliceCanvas = document.createElement('canvas');
          offSliceRef.current = bgSliceCanvas;
        }
        if (bgSliceCanvas.width !== w || bgSliceCanvas.height !== h) {
          bgSliceCanvas.width = w;
          bgSliceCanvas.height = h;
        }
        const sctx = bgSliceCanvas.getContext('2d', { willReadFrequently: true });
        sctx.save();
        sctx.clearRect(0, 0, w, h);
        if (transform?.flipX) {
          sctx.translate(w, 0);
          sctx.scale(-1, 1);
        }
        sctx.drawImage(
          bCanvas,
          relLeft * bgW,
          relTop * bgH,
          Math.max(1, relW * bgW),
          Math.max(1, relH * bgH),
          0,
          0,
          w,
          h
        );
        sctx.restore();
        bgRgba = sctx.getImageData(0, 0, w, h).data;
        bgW = w;
        bgH = h;
        pasteLeft = 0;
        pasteTop = 0;
      }

      compositeSeeThroughGlassInPlace({
        carRgba: carImgData.data,
        carW: w,
        carH: h,
        glassMaskRgba: maskImgData.data,
        bgRgba,
        bgW,
        bgH,
        bgChannels: 4,
        pasteLeft,
        pasteTop,
        solidBgRgb: solidRgb,
        options: {
          frontTint: material?.frontGlassTint ?? 24,
          rearTint: material?.rearGlassTint ?? 54,
          glarePreserve: material?.glassGlarePreserve ?? 45,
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
    bgVer,
    bgType,
    bgColor,
    bgTransform?.x,
    bgTransform?.y,
    bgTransform?.scale,
    transform?.x,
    transform?.y,
    transform?.scale,
    transform?.flipX,
    transform?.rotate,
    floorOffsetY,
    zoom,
    material?.frontGlassTint,
    material?.rearGlassTint,
    material?.glassGlarePreserve,
    stageRef,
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
