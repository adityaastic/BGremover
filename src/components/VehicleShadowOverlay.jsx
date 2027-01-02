'use client';

import { useEffect, useRef, useState } from 'react';
import {
  analyzeVehicleGroundGeometry,
  extractVehicleLowerPaintProfile,
} from '@/lib/vehicle-ground-geometry';

/**
 * Real-time 60 FPS HTML5 Canvas renderer that mirrors server-side compositor.js 1:1:
 *  1. Tucked 3/4 perspective ambient floor shadow & undercarriage umbra
 *  2. Exact car paint-color reflection / GI bounce INSIDE the shadow pool
 *  3. Dual-sharpness true-color glossy concrete floor reflection (crisp near tires -> smooth fade)
 *  4. Pitch-black dual-ring tire contact occlusion cushions
 *
 * Optimizations:
 *  - Pre-computes geometry & lower-body paint profile once per cutout
 *  - Reuses offscreen canvases (zero DOM/GC allocations while dragging sliders)
 *  - Coalesces slider updates via requestAnimationFrame for silky 60 FPS responsiveness
 */
export default function VehicleShadowOverlay({
  cutoutUrl,
  visible = false,
  flipX = false,
  realism = {},
  onDominantColor,
}) {
  const canvasRef = useRef(null);
  const analysisRef = useRef(null);
  const offscreenRef = useRef({ near: null, far: null, bounce: null });
  const rafRef = useRef(0);
  const onColorRef = useRef(onDominantColor);
  onColorRef.current = onDominantColor;
  const [readyVersion, setReadyVersion] = useState(0);

  // Padding ratios around the vehicle cutout box so soft shadows & floor reflections never clip
  const PAD_X_RATIO = 0.14;
  const PAD_BOT_RATIO = 0.50;

  // Step 1: Load cutout image once and extract exact perspective ground geometry + paint color profile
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
        const maxSide = 520;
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
        const paint = extractVehicleLowerPaintProfile(imgData.data, w, h, geom);

        analysisRef.current = { w, h, imgData, geom, paint };
        if (paint?.dominantHex) {
          onColorRef.current?.(paint.dominantHex);
        }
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

  // Step 2: 60 FPS RAF-throttled repaint whenever sliders/presets change
  useEffect(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    rafRef.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const info = analysisRef.current;
      if (!canvas || !info) return;

      const { w, h, imgData, geom, paint } = info;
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

      const getReusableCanvas = (key) => {
        let c = offscreenRef.current[key];
        if (!c) {
          c = document.createElement('canvas');
          offscreenRef.current[key] = c;
        }
        if (c.width !== cw || c.height !== ch) {
          c.width = cw;
          c.height = ch;
        }
        return c;
      };

      const shadowIntensity = Math.max(0, Math.min(100, Number(realism?.shadowIntensity ?? 88)));
      const reflIntensity = Math.max(0, Math.min(100, Number(realism?.reflectionIntensity ?? 0)));
      const colorReflIntensity = Math.max(0, Math.min(100, Number(realism?.colorReflectionIntensity ?? 0)));
      const shadowFactor = shadowIntensity / 100;
      const colorFactor = colorReflIntensity / 100;
      const reflMaxOpacity = Math.max(0, Math.min(0.68, (reflIntensity / 100) * 0.84));

      const sizeScale = Math.max(0.65, Math.min(1.45, Number(realism?.shadowSize ?? 100) / 100));
      const vehW = Math.max(30, geom.vehW);
      const vehH = Math.max(24, geom.vehH);
      const distPx = ((Number(realism?.shadowDistance ?? 1) - 1) / 100) * vehH * 0.35;
      const dirShiftPx =
        ((Number(realism?.shadowDirection ?? 0) / 100) * vehW * 0.22) * (flipX ? -1 : 1);
      const blurScale = Math.max(0.35, Math.min(2.5, Number(realism?.shadowBlur ?? 14) / 14));

      // Use shared 3D view geometry from vehicle-ground-geometry.js
      const isPerspective34 = Boolean(geom.isPerspective34);
      const isSideProfile = Boolean(geom.isSideProfile);
      const isFrontRear = Boolean(geom.isFrontRear);
      const sGround = geom.shadowGroundY || geom.groundY;
      const rGround = geom.reflGroundY || geom.groundY;

      const footprintL = isFrontRear
        ? Math.max(geom.minX + Math.round(vehW * 0.07), geom.contactMinX + Math.round(vehW * 0.012))
        : isSideProfile
          ? Math.max(geom.minX + Math.round(vehW * 0.05), geom.contactMinX - Math.round(vehW * 0.015))
          : Math.max(geom.minX + Math.round(vehW * 0.045), geom.contactMinX + Math.round(vehW * 0.008));
      const footprintR = isFrontRear
        ? Math.min(geom.maxX - Math.round(vehW * 0.07), geom.contactMaxX - Math.round(vehW * 0.012))
        : isSideProfile
          ? Math.min(geom.maxX - Math.round(vehW * 0.05), geom.contactMaxX + Math.round(vehW * 0.015))
          : Math.min(geom.maxX - Math.round(vehW * 0.05), geom.contactMaxX - Math.round(vehW * 0.018));

      const drawRibbon = (xStart, xEnd, topFn, botFn, shiftX, taperPow = 0.65) => {
        const leftBound = Math.max(geom.minX, Math.round(xStart));
        const rightBound = Math.min(geom.maxX, Math.round(xEnd));
        const span = Math.max(1, rightBound - leftBound);
        const samples = 64;
        const upper = [];
        const lower = [];

        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const lx = Math.max(0, Math.min(w - 1, Math.round(leftBound + span * t)));
          const gy = sGround[lx] + distPx;
          const by = geom.bottomY[lx] !== -1 ? geom.bottomY[lx] + distPx : gy;
          const taper = Math.pow(Math.max(0, Math.sin(Math.PI * t)), taperPow);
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

      // Helper to fill a smooth rounded 3D footprint quad beneath 3/4 cars (eliminates floating front bumper & crooked shadow!)
      const drawFootprintQuad = (expandX, expandY, shiftX) => {
        const q = geom.footprintQuad;
        if (!q || q.length !== 4) return;
        const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4;
        const cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
        const pts = q.map((p) => ({
          x: padX + cx + (p.x - cx) * expandX + shiftX,
          y: cy + (p.y - cy) * expandY + distPx,
        }));
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const prev = pts[(i + 3) % 4];
          const curr = pts[i];
          const next = pts[(i + 1) % 4];
          const mx1 = (prev.x + curr.x) * 0.5;
          const my1 = (prev.y + curr.y) * 0.5;
          const mx2 = (curr.x + next.x) * 0.5;
          const my2 = (curr.y + next.y) * 0.5;
          if (i === 0) ctx.moveTo(mx1, my1);
          ctx.quadraticCurveTo(curr.x, curr.y, mx2, my2);
        }
        ctx.closePath();
        ctx.fill();
      };

      // PASS 1 (Tucked Under-Car Shadow — ZERO protruding blobs below front tire or behind rear tire!)
      if (shadowFactor > 0.02) {
        // Subtle tucked ambient shadow (strictly inside wheel footprint, never spilling past tire treads)
        const ambBottomRatio = isSideProfile ? 0.048 : isFrontRear ? 0.028 : 0.024;
        ctx.save();
        ctx.filter = `blur(${Math.max(7, Math.round(w * 0.021 * blurScale))}px)`;
        ctx.fillStyle = `rgba(8, 11, 16, ${(0.16 * shadowFactor).toFixed(3)})`;
        if (geom.footprintQuad) {
          drawFootprintQuad(0.93 * sizeScale, 0.88 * sizeScale, dirShiftPx * 0.35);
        }
        drawRibbon(
          footprintL,
          footprintR,
          (gy, by, taper) => Math.min(gy - vehH * 0.12 * sizeScale * taper, by - vehH * 0.015 * taper),
          (gy, by, taper) => {
            const atTire = Math.abs(by - gy) < vehH * 0.035;
            const drop = atTire ? vehH * 0.006 : vehH * ambBottomRatio;
            return gy + drop * sizeScale * taper;
          },
          dirShiftPx * 0.35,
          0.85
        );
        ctx.restore();

        // Deep tucked under-chassis shadow (keeps the clean dark cavity under bumper & between wheels!)
        const umbraInset = Math.round((footprintR - footprintL) * 0.045);
        const umbraStartX = Math.max(footprintL, geom.contactMinX + umbraInset * 0.4);
        const umbraEndX = Math.min(footprintR, geom.contactMaxX - umbraInset * 0.6);
        const umbraBottomRatio = isSideProfile ? 0.036 : isFrontRear ? 0.02 : 0.016;
        ctx.save();
        ctx.filter = `blur(${Math.max(5, Math.round(w * 0.014 * blurScale))}px)`;
        ctx.fillStyle = `rgba(3, 5, 8, ${(0.76 * shadowFactor).toFixed(3)})`;
        if (geom.footprintQuad) {
          drawFootprintQuad(0.90 * sizeScale, 0.84 * sizeScale, dirShiftPx * 0.15);
        }
        drawRibbon(
          umbraStartX,
          umbraEndX,
          (gy, by, taper) =>
            Math.min(gy - vehH * (isSideProfile ? 0.135 : 0.115) * taper, by - vehH * 0.012 * taper),
          (gy, by, taper) => {
            const atTire = Math.abs(by - gy) < vehH * 0.035;
            const drop = atTire ? vehH * 0.003 : vehH * umbraBottomRatio;
            return gy + drop * sizeScale * taper;
          },
          dirShiftPx * 0.15,
          0.82
        );
        ctx.restore();
      }

      // PASS 1B (INSIDE SHADOW): Exact Car Paint Color Reflection / GI Floor Bounce
      if (colorFactor > 0.03 && paint && (shadowFactor > 0.02 || reflMaxOpacity > 0.015)) {
        const bounceCanvas = getReusableCanvas('bounce');
        const bctx = bounceCanvas.getContext('2d');
        const bounceImg = bctx.createImageData(cw, ch);
        const bDst = bounceImg.data;
        const bounceStrength = colorFactor * Math.max(0.35, shadowFactor);

        const upReach = Math.max(4, Math.round(vehH * 0.035));
        const downReach = Math.max(10, Math.round(vehH * 0.135 * sizeScale));

        for (let lx = geom.minX; lx <= geom.maxX; lx++) {
          const pw = paint.paintWeight[lx];
          if (pw <= 0.02) continue;
          const gy = sGround[lx] + distPx;
          const hNorm = (lx - geom.minX) / Math.max(1, vehW - 1);
          const hTaper = Math.pow(Math.max(0, Math.sin(Math.PI * hNorm)), 0.45);

          const r0 = paint.paintR[lx];
          const g0 = paint.paintG[lx];
          const b0 = paint.paintB[lx];
          const gray = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
          const chroma = paint.paintChroma[lx];
          const boost = 1.24;
          const rr = Math.max(0, Math.min(255, Math.round(gray + (r0 - gray) * boost)));
          const rg = Math.max(0, Math.min(255, Math.round(gray + (g0 - gray) * boost)));
          const rb = Math.max(0, Math.min(255, Math.round(gray + (b0 - gray) * boost)));

          const chromaScale = 0.42 + Math.min(1, chroma * 2.4) * 0.58;
          const colPeakAlpha = Math.min(0.46, 0.34 * bounceStrength * pw * hTaper * chromaScale);
          if (colPeakAlpha <= 0.008) continue;

          for (let dy = -upReach; dy <= downReach; dy++) {
            const oy = Math.round(gy + dy);
            if (oy < 0 || oy >= ch) continue;
            const vFalloff =
              dy < 0
                ? Math.pow(1 + dy / Math.max(1, upReach), 1.4)
                : Math.pow(Math.max(0, 1 - dy / Math.max(1, downReach)), 1.55);
            const outA = Math.round(255 * colPeakAlpha * vFalloff);
            if (outA <= 1) continue;

            const dIdx = (oy * cw + (padX + lx)) * 4;
            bDst[dIdx] = rr;
            bDst[dIdx + 1] = rg;
            bDst[dIdx + 2] = rb;
            bDst[dIdx + 3] = outA;
          }
        }

        bctx.putImageData(bounceImg, 0, 0);
        ctx.save();
        ctx.filter = `blur(${Math.max(4, Math.round(w * 0.011))}px)`;
        ctx.drawImage(bounceCanvas, 0, 0);
        ctx.restore();
      }

      // PASS 2 (BETWEEN soft floor shadow & tire contact AO): Dual-sharpness true-color glossy floor reflection
      if (reflMaxOpacity > 0.015) {
        const reflBlur = Math.max(0.8, Math.min(10, Number(realism?.reflectionBlur ?? 2.0)));
        const fadeExp = Math.max(0.95, Math.min(2.6, Number(realism?.reflectionFade ?? 58) / 44));
        const reflOffsetY = Math.round((Number(realism?.reflectionOffset ?? 0) / 100) * vehH);
        const reflDepth = Math.max(24, Math.round(vehH * 0.50));

        const nearCanvas = getReusableCanvas('near');
        const nctx = nearCanvas.getContext('2d');
        const nearImg = nctx.createImageData(cw, ch);

        const farCanvas = getReusableCanvas('far');
        const fctx = farCanvas.getContext('2d');
        const farImg = fctx.createImageData(cw, ch);

        const src = imgData.data;
        const nDst = nearImg.data;
        const fDst = farImg.data;
        const satGain = 0.78 + colorFactor * 0.42;
        const lumGain = 1.02 + colorFactor * 0.04;

        for (let lx = geom.minX; lx <= geom.maxX; lx++) {
          const gy = rGround[lx];
          const hNorm = (lx - geom.minX) / Math.max(1, vehW - 1);
          const hFade = hNorm < 0.025 ? hNorm / 0.025 : hNorm > 0.975 ? (1 - hNorm) / 0.025 : 1;

          for (let dy = 0; dy < reflDepth; dy++) {
            const sy = Math.round(gy - dy * 1.02);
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
            const rr = Math.max(0, Math.min(255, Math.round((gray + (r0 - gray) * satGain) * lumGain)));
            const rg = Math.max(0, Math.min(255, Math.round((gray + (g0 - gray) * satGain) * lumGain)));
            const rb = Math.max(0, Math.min(255, Math.round((gray + (b0 - gray) * satGain) * lumGain)));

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

      // PASS 3 (ABOVE reflection): Tucked under-chassis core + razor-tight tyre contact lines (zero outer blobs!)
      if (shadowFactor > 0.02) {
        const coreInset = Math.round(Math.max(0, (geom.contactMaxX - geom.contactMinX) * 0.045));
        ctx.save();
        ctx.filter = `blur(${Math.max(3, w * 0.008 * blurScale).toFixed(1)}px)`;
        ctx.fillStyle = `rgba(1, 2, 4, ${(0.72 * shadowFactor).toFixed(3)})`;
        drawRibbon(
          geom.contactMinX + coreInset,
          geom.contactMaxX - coreInset,
          (gy, by, taper) => Math.min(gy - vehH * (isSideProfile ? 0.105 : 0.072) * taper, by),
          (gy, by, taper) => {
            const atTire = Math.abs(by - gy) < vehH * 0.035;
            const drop = atTire ? vehH * 0.002 : vehH * (isSideProfile ? 0.022 : 0.012);
            return gy + drop * sizeScale * taper;
          },
          dirShiftPx * 0.05,
          0.75
        );
        ctx.restore();

        ctx.save();
        ctx.filter = `blur(${Math.max(1.0, w * 0.0022 * Math.min(1.25, blurScale)).toFixed(1)}px)`;
        for (const tc of (geom.tireContacts || []).slice(0, 4)) {
          const rxOuter = Math.max(6, Math.min(tc.w * 0.42, vehW * 0.058) * sizeScale);
          const ryOuter = Math.max(1.8, vehH * (isSideProfile ? 0.011 : 0.008) * sizeScale);
          const rxCore = Math.max(4, rxOuter * 0.72);
          const ryCore = Math.max(1.1, ryOuter * 0.52);
          const cx = padX + tc.cx + dirShiftPx * 0.02;
          const cy = tc.contactY + distPx - ryOuter * 0.45;
          const lx0 = Math.max(0, tc.startX);
          const lx1 = Math.min(w - 1, tc.endX);
          const angleRad = Math.max(
            -0.14,
            Math.min(0.14, Math.atan2(sGround[lx1] - sGround[lx0], Math.max(1, lx1 - lx0)))
          );

          ctx.fillStyle = `rgba(2, 3, 5, ${(0.90 * shadowFactor).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rxOuter, ryOuter, angleRad, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, 0.96 * shadowFactor).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(cx, cy - 0.5, rxCore, ryCore, angleRad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    });

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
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
