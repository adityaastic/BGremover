'use client';

import { useEffect, useRef, useState } from 'react';
import { analyzeVehicleGroundGeometry } from '@/lib/vehicle-ground-geometry';

/**
 * Real-time HTML5 Canvas renderer that mirrors server-side compositor.js 1:1:
 *  1. Per-column perspective-grounded polished concrete floor reflection
 *  2. 3-Layer Dealership Showroom Shadow (Penumbra -> Undercarriage Umbra -> Tire Contact AO)
 *
 * Sits directly behind the vehicle cutout <img> inside the same transform container
 * so dragging, resizing, and flipping stay locked to every tire at 60 FPS.
 */
export default function VehicleShadowOverlay({
  cutoutUrl,
  visible = false,
  flipX = false,
  realism = {},
}) {
  const canvasRef = useRef(null);
  const analysisRef = useRef(null);
  const [readyVersion, setReadyVersion] = useState(0);

  // Padding ratios around the vehicle cutout box so soft shadows & floor reflections never clip
  const PAD_X_RATIO = 0.14;
  const PAD_BOT_RATIO = 0.44;

  // Step 1: Load cutout image once and extract exact perspective ground geometry
  useEffect(() => {
    if (!cutoutUrl) {
      analysisRef.current = null;
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const natW = img.naturalWidth || 600;
        const natH = img.naturalHeight || 400;
        const maxSide = 540;
        const scale = Math.min(1, maxSide / Math.max(natW, natH));
        const w = Math.max(32, Math.round(natW * scale));
        const h = Math.max(32, Math.round(natH * scale));

        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const octx = off.getContext('2d', { willReadFrequently: true });
        octx.clearRect(0, 0, w, h);
        octx.drawImage(img, 0, 0, w, h);
        const imgData = octx.getImageData(0, 0, w, h);
        const geom = analyzeVehicleGroundGeometry(imgData.data, w, h, 64);

        analysisRef.current = { w, h, imgData, geom };
        setReadyVersion((v) => v + 1);
      } catch {
        analysisRef.current = null;
      }
    };
    img.src = cutoutUrl;

    return () => {
      cancelled = true;
    };
  }, [cutoutUrl]);

  // Step 2: Repaint reflection + 3-layer studio shadow whenever sliders/presets change
  useEffect(() => {
    const canvas = canvasRef.current;
    const info = analysisRef.current;
    if (!canvas || !info) return;

    const { w, h, imgData, geom } = info;
    const padX = Math.round(w * PAD_X_RATIO);
    const padBot = Math.round(h * PAD_BOT_RATIO);
    const cw = w + padX * 2;
    const ch = h + padBot;

    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);
    if (!visible) return;

    const shadowIntensity = Math.max(0, Math.min(100, Number(realism?.shadowIntensity ?? 82)));
    const reflIntensity = Math.max(0, Math.min(100, Number(realism?.reflectionIntensity ?? 32)));
    const shadowFactor = shadowIntensity / 100;
    const reflMaxOpacity = Math.max(0, Math.min(0.62, (reflIntensity / 100) * 1.05));

    const sizeScale = Math.max(0.65, Math.min(1.45, Number(realism?.shadowSize ?? 100) / 100));
    const vehW = Math.max(30, geom.vehW);
    const vehH = Math.max(24, geom.vehH);
    const distPx = ((Number(realism?.shadowDistance ?? 1) - 1) / 100) * vehH * 0.35;
    const dirShiftPx =
      ((Number(realism?.shadowDirection ?? 0) / 100) * vehW * 0.22) * (flipX ? -1 : 1);
    const blurScale = Math.max(0.4, Math.min(2.2, Number(realism?.shadowBlur ?? 12) / 12));

    // PASS 1: Perspective-grounded polished concrete floor reflection
    if (reflMaxOpacity > 0.015) {
      const reflBlur = Math.max(1.2, Math.min(10, Number(realism?.reflectionBlur ?? 2.4)));
      const fadeExp = Math.max(0.8, Math.min(2.6, Number(realism?.reflectionFade ?? 68) / 56));
      const reflOffsetY = Math.round((Number(realism?.reflectionOffset ?? 0) / 100) * vehH);
      const reflDepth = Math.max(16, Math.round(vehH * 0.42));

      const reflCanvas = document.createElement('canvas');
      reflCanvas.width = cw;
      reflCanvas.height = ch;
      const rctx = reflCanvas.getContext('2d');
      const outImg = rctx.createImageData(cw, ch);
      const src = imgData.data;
      const dst = outImg.data;

      for (let lx = geom.minX; lx <= geom.maxX; lx++) {
        const gy = geom.groundY[lx];
        const hNorm = (lx - geom.minX) / Math.max(1, vehW - 1);
        const hFade = hNorm < 0.03 ? hNorm / 0.03 : hNorm > 0.97 ? (1 - hNorm) / 0.03 : 1;

        for (let dy = 0; dy < reflDepth; dy++) {
          const sy = Math.round(gy - dy * 1.12);
          if (sy < 0 || sy >= h) continue;

          const sIdx = (sy * w + lx) * 4;
          const srcA = src[sIdx + 3];
          if (srcA < 16) continue;

          const oy = Math.round(gy + dy + reflOffsetY);
          if (oy < 0 || oy >= ch) continue;

          const t = 1 - dy / Math.max(1, reflDepth - 1);
          const fade = reflMaxOpacity * hFade * Math.pow(t, fadeExp);
          const outA = Math.round(srcA * fade);
          if (outA <= 1) continue;

          const dIdx = (oy * cw + (padX + lx)) * 4;
          const r = src[sIdx];
          const g = src[sIdx + 1];
          const b = src[sIdx + 2];
          const gray = 0.299 * r + 0.587 * g + 0.114 * b;
          dst[dIdx] = Math.round(r * 0.80 + gray * 0.20);
          dst[dIdx + 1] = Math.round(g * 0.80 + gray * 0.20);
          dst[dIdx + 2] = Math.round(b * 0.82 + gray * 0.18);
          dst[dIdx + 3] = outA;
        }
      }

      rctx.putImageData(outImg, 0, 0);
      ctx.save();
      ctx.filter = `blur(${Math.max(1, reflBlur * 0.8).toFixed(1)}px)`;
      ctx.drawImage(reflCanvas, 0, 0);
      ctx.restore();
    }

    // PASS 2: 3-Layer Dealership Showroom Shadow (Lallier Vimont Standard)
    if (shadowFactor > 0.02) {
      const drawRibbon = (xStart, xEnd, expandX, topFn, botFn, shiftX) => {
        const leftBound = Math.max(geom.minX, Math.round(xStart - expandX));
        const rightBound = Math.min(geom.maxX, Math.round(xEnd + expandX));
        const span = Math.max(1, rightBound - leftBound);
        const samples = 48;
        const upper = [];
        const lower = [];

        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const lx = Math.max(0, Math.min(w - 1, Math.round(leftBound + span * t)));
          const gy = geom.groundY[lx] + distPx;
          const by = geom.bottomY[lx] !== -1 ? geom.bottomY[lx] + distPx : gy;
          const taper = Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.55);
          const cx = padX + lx + shiftX;

          upper.push([cx, Math.min(gy - 1, topFn(gy, by, taper))]);
          lower.push([cx, Math.max(gy + 0.5, botFn(gy, by, taper))]);
        }

        ctx.beginPath();
        ctx.moveTo(upper[0][0], upper[0][1]);
        for (let i = 1; i < upper.length; i++) ctx.lineTo(upper[i][0], upper[i][1]);
        for (let i = lower.length - 1; i >= 0; i--) ctx.lineTo(lower[i][0], lower[i][1]);
        ctx.closePath();
        ctx.fill();
      };

      // Layer A: Subtle ambient floor spill
      ctx.save();
      ctx.filter = `blur(${Math.max(7, Math.round(w * 0.025 * blurScale))}px)`;
      ctx.fillStyle = `rgba(8, 12, 20, ${(0.28 * shadowFactor).toFixed(3)})`;
      drawRibbon(
        geom.contactMinX,
        geom.contactMaxX,
        vehW * 0.03 * sizeScale,
        (gy, _by, taper) => gy - vehH * 0.08 * sizeScale * taper,
        (gy, _by, taper) => gy + vehH * 0.034 * sizeScale * taper,
        dirShiftPx
      );
      ctx.restore();

      // Layer B: Core angled undercarriage umbra
      ctx.save();
      ctx.filter = `blur(${Math.max(4, Math.round(w * 0.013 * blurScale))}px)`;
      ctx.fillStyle = `rgba(4, 6, 10, ${(0.75 * shadowFactor).toFixed(3)})`;
      drawRibbon(
        geom.contactMinX,
        geom.contactMaxX,
        vehW * 0.01 * sizeScale,
        (gy, by, taper) => Math.min(gy - vehH * 0.072 * taper, by - vehH * 0.02 * taper),
        (gy, _by, taper) => gy + vehH * 0.022 * sizeScale * taper,
        dirShiftPx * 0.35
      );
      ctx.restore();

      // Layer C: Smooth tire contact cushions + tucked chassis occlusion
      const innerInset = Math.round(Math.max(0, (geom.contactMaxX - geom.contactMinX) * 0.028));
      ctx.save();
      ctx.filter = `blur(${Math.max(2.2, w * 0.0055 * Math.min(1.4, blurScale)).toFixed(1)}px)`;
      ctx.fillStyle = `rgba(1, 2, 4, ${(0.78 * shadowFactor).toFixed(3)})`;
      drawRibbon(
        geom.contactMinX + innerInset,
        geom.contactMaxX - innerInset,
        0,
        (gy, _by, taper) => gy - vehH * 0.036 * taper,
        (gy, _by, taper) => gy + vehH * 0.01 * sizeScale * taper,
        dirShiftPx * 0.1
      );

      ctx.fillStyle = `rgba(1, 2, 4, ${(0.95 * shadowFactor).toFixed(3)})`;
      for (const tc of (geom.tireContacts || []).slice(0, 4)) {
        const rx = Math.max(8, tc.w * 0.58 * sizeScale);
        const ry = Math.max(3, vehH * 0.021 * sizeScale);
        const cx = padX + tc.cx + dirShiftPx * 0.08;
        const cy = tc.contactY + distPx + ry * 0.12;
        const lx0 = Math.max(0, tc.startX);
        const lx1 = Math.min(w - 1, tc.endX);
        const angleRad = Math.max(
          -0.32,
          Math.min(0.32, Math.atan2(geom.groundY[lx1] - geom.groundY[lx0], Math.max(1, lx1 - lx0)))
        );
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, angleRad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }, [readyVersion, visible, flipX, realism]);

  if (!visible || !cutoutUrl) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="editor-ground-shadow-canvas"
      className="absolute pointer-events-none z-0"
      style={{
        left: `${-PAD_X_RATIO * 100}%`,
        top: '0%',
        width: `${(1 + PAD_X_RATIO * 2) * 100}%`,
        height: `${(1 + PAD_BOT_RATIO) * 100}%`,
        transform: `scaleX(${flipX ? -1 : 1})`,
      }}
    />
  );
}
