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
  const PAD_BOT_RATIO = 0.50;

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

    const shadowIntensity = Math.max(0, Math.min(100, Number(realism?.shadowIntensity ?? 84)));
    const reflIntensity = Math.max(0, Math.min(100, Number(realism?.reflectionIntensity ?? 48)));
    const shadowFactor = shadowIntensity / 100;
    const reflMaxOpacity = Math.max(0, Math.min(0.68, (reflIntensity / 100) * 0.84));

    const sizeScale = Math.max(0.65, Math.min(1.45, Number(realism?.shadowSize ?? 100) / 100));
    const vehW = Math.max(30, geom.vehW);
    const vehH = Math.max(24, geom.vehH);
    const distPx = ((Number(realism?.shadowDistance ?? 1) - 1) / 100) * vehH * 0.35;
    const dirShiftPx =
      ((Number(realism?.shadowDirection ?? 0) / 100) * vehW * 0.22) * (flipX ? -1 : 1);
    const blurScale = Math.max(0.4, Math.min(2.2, Number(realism?.shadowBlur ?? 12) / 12));

    const drawRibbon = (xStart, xEnd, topFn, botFn, shiftX) => {
      const leftBound = Math.max(geom.minX, Math.round(xStart));
      const rightBound = Math.min(geom.maxX, Math.round(xEnd));
      const span = Math.max(1, rightBound - leftBound);
      const samples = 56;
      const upper = [];
      const lower = [];

      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const lx = Math.max(0, Math.min(w - 1, Math.round(leftBound + span * t)));
        const gy = geom.groundY[lx] + distPx;
        const by = geom.bottomY[lx] !== -1 ? geom.bottomY[lx] + distPx : gy;
        const taper = Math.pow(Math.max(0, Math.sin(Math.PI * t)), 0.65);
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

    // PASS 1 (BELOW reflection): Tucked ambient floor shadow + velvety undercarriage umbra (ZERO side whiskers!)
    if (shadowFactor > 0.02) {
      const outerInset = Math.round(vehW * 0.025);
      ctx.save();
      ctx.filter = `blur(${Math.max(6, Math.round(w * 0.020 * blurScale))}px)`;
      ctx.fillStyle = `rgba(7, 11, 19, ${(0.24 * shadowFactor).toFixed(3)})`;
      drawRibbon(
        geom.minX + outerInset,
        geom.maxX - outerInset,
        (gy, by, taper) => Math.min(gy - vehH * 0.085 * sizeScale * taper, by - vehH * 0.015 * taper),
        (gy, _by, taper) => gy + vehH * 0.026 * sizeScale * taper,
        dirShiftPx
      );
      ctx.restore();

      const umbraInset = Math.round(vehW * 0.032);
      ctx.save();
      ctx.filter = `blur(${Math.max(3.5, Math.round(w * 0.010 * blurScale))}px)`;
      ctx.fillStyle = `rgba(3, 5, 9, ${(0.76 * shadowFactor).toFixed(3)})`;
      drawRibbon(
        geom.minX + umbraInset,
        geom.maxX - umbraInset,
        (gy, by, taper) => Math.min(gy - vehH * 0.075 * taper, by - vehH * 0.01 * taper),
        (gy, _by, taper) => gy + vehH * 0.013 * sizeScale * taper,
        dirShiftPx * 0.3
      );
      ctx.restore();
    }

    // PASS 2 (BETWEEN soft floor shadow & tire contact AO): Dual-sharpness glossy concrete floor reflection
    if (reflMaxOpacity > 0.015) {
      const reflBlur = Math.max(0.8, Math.min(10, Number(realism?.reflectionBlur ?? 2.0)));
      const fadeExp = Math.max(0.95, Math.min(2.6, Number(realism?.reflectionFade ?? 60) / 44));
      const reflOffsetY = Math.round((Number(realism?.reflectionOffset ?? 0) / 100) * vehH);
      const reflDepth = Math.max(24, Math.round(vehH * 0.50));

      const nearCanvas = document.createElement('canvas');
      nearCanvas.width = cw;
      nearCanvas.height = ch;
      const nctx = nearCanvas.getContext('2d');
      const nearImg = nctx.createImageData(cw, ch);

      const farCanvas = document.createElement('canvas');
      farCanvas.width = cw;
      farCanvas.height = ch;
      const fctx = farCanvas.getContext('2d');
      const farImg = fctx.createImageData(cw, ch);

      const src = imgData.data;
      const nDst = nearImg.data;
      const fDst = farImg.data;

      for (let lx = geom.minX; lx <= geom.maxX; lx++) {
        const gy = geom.groundY[lx];
        const hNorm = (lx - geom.minX) / Math.max(1, vehW - 1);
        const hFade = hNorm < 0.025 ? hNorm / 0.025 : hNorm > 0.975 ? (1 - hNorm) / 0.025 : 1;

        for (let dy = 0; dy < reflDepth; dy++) {
          const sy = Math.round(gy - dy * 1.04);
          if (sy < 0 || sy >= h) continue;

          const sIdx = (sy * w + lx) * 4;
          const srcA = src[sIdx + 3];
          if (srcA < 16) continue;

          const oy = Math.round(gy + dy + reflOffsetY);
          if (oy < 0 || oy >= ch) continue;

          const p = dy / Math.max(1, reflDepth - 1);
          const t = 1 - p;
          const r0 = src[sIdx];
          const g0 = src[sIdx + 1];
          const b0 = src[sIdx + 2];
          const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;
          const fresnelLift = 0.94 + lum * 0.24;

          const totalFade = Math.min(0.82, reflMaxOpacity * fresnelLift) * hFade * Math.pow(t, fadeExp);
          const baseA = srcA * totalFade;
          if (baseA <= 1.5) continue;

          const gray = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
          const rr = Math.min(255, Math.round((r0 * 0.92 + gray * 0.08) * 1.03));
          const rg = Math.min(255, Math.round((g0 * 0.92 + gray * 0.08) * 1.03));
          const rb = Math.min(255, Math.round((b0 * 0.93 + gray * 0.07) * 1.04));

          const farRatio = p <= 0.18 ? 0 : p >= 0.54 ? 1 : (p - 0.18) / 0.36;
          const nearRatio = 1 - farRatio;

          const dIdx = (oy * cw + (padX + lx)) * 4;
          if (nearRatio > 0.01) {
            nDst[dIdx] = rr;
            nDst[dIdx + 1] = rg;
            nDst[dIdx + 2] = rb;
            nDst[dIdx + 3] = Math.min(255, Math.round(baseA * nearRatio));
          }
          if (farRatio > 0.01) {
            fDst[dIdx] = rr;
            fDst[dIdx + 1] = rg;
            fDst[dIdx + 2] = rb;
            fDst[dIdx + 3] = Math.min(255, Math.round(baseA * farRatio));
          }
        }
      }

      nctx.putImageData(nearImg, 0, 0);
      fctx.putImageData(farImg, 0, 0);

      ctx.save();
      ctx.filter = `blur(${Math.max(1.8, reflBlur * 1.55).toFixed(1)}px)`;
      ctx.drawImage(farCanvas, 0, 0);
      ctx.restore();

      ctx.save();
      ctx.filter = `blur(${Math.max(0.5, reflBlur * 0.35).toFixed(1)}px)`;
      ctx.drawImage(nearCanvas, 0, 0);
      ctx.restore();
    }

    // PASS 3 (ABOVE reflection): Pitch-black tire contact cushions + tight inner chassis crease
    if (shadowFactor > 0.02) {
      const innerInset = Math.round(Math.max(0, (geom.contactMaxX - geom.contactMinX) * 0.03));
      ctx.save();
      ctx.filter = `blur(${Math.max(1.6, w * 0.004 * Math.min(1.3, blurScale)).toFixed(1)}px)`;
      ctx.fillStyle = `rgba(1, 2, 4, ${(0.82 * shadowFactor).toFixed(3)})`;
      drawRibbon(
        geom.contactMinX + innerInset,
        geom.contactMaxX - innerInset,
        (gy, _by, taper) => gy - vehH * 0.038 * taper,
        (gy, _by, taper) => gy + vehH * 0.008 * sizeScale * taper,
        dirShiftPx * 0.1
      );

      for (const tc of (geom.tireContacts || []).slice(0, 4)) {
        const rxOuter = Math.max(8, tc.w * 0.56 * sizeScale);
        const ryOuter = Math.max(3, vehH * 0.019 * sizeScale);
        const rxCore = Math.max(5, tc.w * 0.40 * sizeScale);
        const ryCore = Math.max(1.8, vehH * 0.009 * sizeScale);
        const cx = padX + tc.cx + dirShiftPx * 0.08;
        const cy = tc.contactY + distPx + ryOuter * 0.08;
        const lx0 = Math.max(0, tc.startX);
        const lx1 = Math.min(w - 1, tc.endX);
        const angleRad = Math.max(
          -0.32,
          Math.min(0.32, Math.atan2(geom.groundY[lx1] - geom.groundY[lx0], Math.max(1, lx1 - lx0)))
        );

        ctx.fillStyle = `rgba(2, 3, 6, ${(0.88 * shadowFactor).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rxOuter, ryOuter, angleRad, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, 0.98 * shadowFactor).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 0.5, rxCore, ryCore, angleRad, 0, Math.PI * 2);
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
