'use client';

import { useEffect, useRef, useState } from 'react';
import { detectShowroomLights } from '@/lib/showroom-lighting';
import { analyzeVehicleGroundGeometry } from '@/lib/vehicle-ground-geometry';

/**
 * Live Browser Preview Layer 1B:
 * Scans the active background image once for glowing vertical wall LED bars & ceiling lights,
 * then projects specular floor light reflections directly onto the glossy concrete floor.
 */
export function ShowroomFloorLightOverlay({
  bgUrl,
  bgTransform = { x: 0, y: 0, scale: 1 },
  intensity = 68,
  hasBanner = false,
}) {
  const canvasRef = useRef(null);
  const lightsRef = useRef(null);
  const [readyVersion, setReadyVersion] = useState(0);

  // Step 1: Load & scan background image once per bgUrl
  useEffect(() => {
    if (!bgUrl) {
      lightsRef.current = null;
      setReadyVersion((v) => v + 1);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const off = document.createElement('canvas');
        off.width = 320;
        off.height = 240;
        const octx = off.getContext('2d', { willReadFrequently: true });
        octx.drawImage(img, 0, 0, 320, 240);
        const data = octx.getImageData(0, 0, 320, 240).data;
        lightsRef.current = detectShowroomLights(data, 320, 240);
        setReadyVersion((v) => v + 1);
      } catch {
        lightsRef.current = null;
        setReadyVersion((v) => v + 1);
      }
    };
    img.src = bgUrl;

    return () => {
      cancelled = true;
    };
  }, [bgUrl]);

  // Step 2: Repaint instantaneously at 60 FPS when slider or banner changes
  useEffect(() => {
    const canvas = canvasRef.current;
    const bgLights = lightsRef.current;
    if (!canvas) return;
    const cw = 960;
    const ch = 600;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);

    const factor = Math.max(0, Math.min(100, Number(intensity ?? 68))) / 100;
    if (!bgLights || factor <= 0.02) return;

    const clipY = hasBanner ? Math.round(ch * 0.88) : ch;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cw, clipY);
    ctx.clip();

    // Subtle overhead ceiling floor sheen
    if (bgLights.ceilingBrightness >= 0.58) {
      const [cr, cg, cb] = bgLights.ceilingTint || [255, 252, 246];
      const op = 0.14 * factor * Math.min(1, bgLights.ceilingBrightness);
      const grad = ctx.createRadialGradient(cw * 0.5, clipY * 0.8, 10, cw * 0.5, clipY * 0.8, cw * 0.34);
      grad.addColorStop(0, `rgba(${cr},${cg},${cb},${op.toFixed(3)})`);
      grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, clipY * 0.55, cw, clipY * 0.45);
    }

    // Vertical wall LED floor streaks (soft halo + bright core)
    for (const bar of bgLights.lightBars || []) {
      const cx = bar.cxNorm * cw;
      const barW = Math.max(4, bar.widthNorm * cw);
      const startY = Math.max(0, bar.baseYNorm * ch - 3);
      const endY = clipY;
      const coreW = Math.max(5, barW * 1.15);
      const haloW = Math.max(22, barW * 4.2);

      const col = `${Math.min(255, bar.r + 10)},${Math.min(255, bar.g + 10)},${Math.min(255, bar.b + 12)}`;
      const isSideWall = bar.cxNorm < 0.20 || bar.cxNorm > 0.80 || bar.baseYNorm > 0.55;
      const depthBoost = isSideWall ? 1.28 : 0.72;

      // Wide halo
      ctx.save();
      ctx.filter = 'blur(12px)';
      const hGrad = ctx.createLinearGradient(0, startY, 0, endY);
      hGrad.addColorStop(0, `rgba(248,250,255,${Math.min(0.45, 0.32 * factor * depthBoost).toFixed(3)})`);
      hGrad.addColorStop(0.55, `rgba(241,245,253,${Math.min(0.24, 0.16 * factor * depthBoost).toFixed(3)})`);
      hGrad.addColorStop(1, 'rgba(241,245,253,0)');
      ctx.fillStyle = hGrad;
      ctx.beginPath();
      ctx.moveTo(cx - haloW / 2, startY);
      ctx.lineTo(cx + haloW / 2, startY);
      ctx.lineTo(cx + (haloW * 1.75) / 2, endY);
      ctx.lineTo(cx - (haloW * 1.75) / 2, endY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Crisp core streak
      ctx.save();
      ctx.filter = 'blur(2.6px)';
      const cGrad = ctx.createLinearGradient(0, startY, 0, endY);
      cGrad.addColorStop(0, `rgba(${col},${Math.min(0.88, 0.68 * factor * depthBoost).toFixed(3)})`);
      cGrad.addColorStop(0.48, `rgba(${col},${Math.min(0.58, 0.38 * factor * depthBoost).toFixed(3)})`);
      cGrad.addColorStop(1, `rgba(${col},${Math.min(0.24, 0.13 * factor * depthBoost).toFixed(3)})`);
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.moveTo(cx - coreW / 2, startY);
      ctx.lineTo(cx + coreW / 2, startY);
      ctx.lineTo(cx + (coreW * 1.9) / 2, endY);
      ctx.lineTo(cx - (coreW * 1.9) / 2, endY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }, [readyVersion, intensity, hasBanner]);

  if (!bgUrl || Number(intensity ?? 0) <= 0) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="editor-floor-light-canvas"
      className="absolute inset-0 w-full h-full pointer-events-none z-[2]"
      style={{
        mixBlendMode: 'screen',
        transform: `translate(${(bgTransform?.x || 0) * 100}%, ${(bgTransform?.y || 0) * 100}%) scale(${bgTransform?.scale || 1})`,
      }}
    />
  );
}

/**
 * Live Browser Preview Layer 3B (sits directly over car <img> with mix-blend-mode: screen):
 * Renders crisp angled white studio LED reflections strictly inside dark tinted car windows
 * plus subtle overhead softbox sheen across the upper roofline/hood.
 */
export function VehicleGlassLightOverlay({
  cutoutUrl,
  visible = false,
  flipX = false,
  intensity = 68,
  hasGlassMask = false,
}) {
  const canvasRef = useRef(null);
  const infoRef = useRef(null);
  const [readyVersion, setReadyVersion] = useState(0);

  // Step 1: Load & analyze cutout once per cutoutUrl
  useEffect(() => {
    if (!cutoutUrl) {
      infoRef.current = null;
      setReadyVersion((v) => v + 1);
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
        const scale = Math.min(1, 520 / Math.max(natW, natH));
        const w = Math.max(32, Math.round(natW * scale));
        const h = Math.max(32, Math.round(natH * scale));
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const octx = off.getContext('2d', { willReadFrequently: true });
        octx.drawImage(img, 0, 0, w, h);
        const imgData = octx.getImageData(0, 0, w, h);
        const geom = analyzeVehicleGroundGeometry(imgData.data, w, h, 64);
        infoRef.current = { w, h, imgData, geom };
        setReadyVersion((v) => v + 1);
      } catch {
        infoRef.current = null;
        setReadyVersion((v) => v + 1);
      }
    };
    img.src = cutoutUrl;

    return () => {
      cancelled = true;
    };
  }, [cutoutUrl]);

  // Step 2: Repaint instantaneously when visibility or intensity changes
  useEffect(() => {
    const canvas = canvasRef.current;
    const info = infoRef.current;
    if (!canvas || !info) return;
    const { w, h, imgData, geom } = info;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    const factor = Math.max(0, Math.min(100, Number(intensity ?? 68))) / 100;
    if (!visible || factor <= 0.02 || geom.vehW < 30) return;

    // 1. Draw angled LED tube mask onto offscreen canvas
    const tubeCanvas = document.createElement('canvas');
    tubeCanvas.width = w;
    tubeCanvas.height = h;
    const tctx = tubeCanvas.getContext('2d', { willReadFrequently: true });
    tctx.save();
    tctx.translate(geom.minX, geom.minY);
    tctx.filter = `blur(${Math.max(2, geom.vehH * 0.009).toFixed(1)}px)`;

    const tGrad = tctx.createLinearGradient(0, 0, geom.vehW, geom.vehH * 0.4);
    tGrad.addColorStop(0, 'rgba(255,255,255,0)');
    tGrad.addColorStop(0.22, 'rgba(255,255,255,0.95)');
    tGrad.addColorStop(0.78, 'rgba(246,250,255,0.95)');
    tGrad.addColorStop(1, 'rgba(255,255,255,0)');

    tctx.strokeStyle = tGrad;
    tctx.lineCap = 'round';
    tctx.lineWidth = Math.max(2.5, geom.vehH * 0.014);
    tctx.beginPath();
    tctx.moveTo(geom.vehW * 0.14, geom.vehH * 0.31);
    tctx.quadraticCurveTo(geom.vehW * 0.34, geom.vehH * 0.19, geom.vehW * 0.56, geom.vehH * 0.24);
    tctx.stroke();

    tctx.lineWidth = Math.max(2, geom.vehH * 0.012);
    tctx.beginPath();
    tctx.moveTo(geom.vehW * 0.44, geom.vehH * 0.18);
    tctx.quadraticCurveTo(geom.vehW * 0.65, geom.vehH * 0.23, geom.vehW * 0.84, geom.vehH * 0.34);
    tctx.stroke();

    tctx.fillStyle = 'rgba(255,255,255,0.32)';
    tctx.beginPath();
    tctx.ellipse(geom.vehW * 0.52, geom.vehH * 0.21, geom.vehW * 0.32, geom.vehH * 0.09, 0, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();

    const tubeData = tctx.getImageData(0, 0, w, h).data;
    const src = imgData.data;
    const out = ctx.createImageData(w, h);
    const dst = out.data;

    const yGlassStart = Math.max(0, Math.round(geom.minY + geom.vehH * 0.07));
    const yGlassEnd = Math.min(h - 1, Math.round(geom.minY + geom.vehH * 0.50));
    const xInsetL = geom.minX + geom.vehW * 0.08;
    const xInsetR = geom.minX + geom.vehW * 0.92;
    const glassMax = Math.min(0.76, 0.68 * factor);
    const bodyMax = 0.15 * factor;

    for (let y = geom.minY; y <= yGlassEnd; y++) {
      const relY = (y - geom.minY) / geom.vehH;
      const rowOff = y * w;
      for (let x = geom.minX; x <= geom.maxX; x++) {
        const idx = (rowOff + x) * 4;
        if (src[idx + 3] < 180) continue;

        const r = src[idx];
        const g = src[idx + 1];
        const b = src[idx + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const sat = maxC > 1 ? (maxC - minC) / maxC : 0;

        let amt = 0;
        // NEVER run the legacy dark-pixel luminance heuristic over windows when true see-through
        // glass compositing is active — it reads raw old garage trusses from cutoutUrl and stamps
        // speckled white ghosts directly on top of the clean composited windows!
        if (!hasGlassMask && y >= yGlassStart && x >= xInsetL && x <= xInsetR && lum < 0.38 && sat < 0.28) {
          const ta = tubeData[idx + 3] / 255;
          if (ta > 0.02) {
            const gw = lum < 0.24 ? 1 : Math.max(0, (0.38 - lum) / 0.14);
            const vf = relY > 0.40 ? Math.max(0, (0.50 - relY) / 0.10) : 1;
            amt = Math.max(amt, ta * gw * vf * glassMax);
          }
        }
        if (relY < 0.36 && lum > 0.14 && lum < 0.90) {
          const tf = Math.pow(1 - relY / 0.36, 1.85);
          const pg = Math.min(1, (lum - 0.12) / 0.45);
          amt = Math.max(amt, tf * pg * bodyMax);
        }

        if (amt > 0.005) {
          dst[idx] = 252;
          dst[idx + 1] = 253;
          dst[idx + 2] = 255;
          dst[idx + 3] = Math.min(255, Math.round(amt * 255));
        }
      }
    }

    ctx.putImageData(out, 0, 0);
  }, [readyVersion, visible, intensity, hasGlassMask]);

  if (!visible || !cutoutUrl || Number(intensity ?? 0) <= 0) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="editor-glass-light-canvas"
      className="absolute inset-0 w-full h-full object-contain pointer-events-none z-20"
      style={{
        mixBlendMode: 'screen',
        transform: `scaleX(${flipX ? -1 : 1})`,
      }}
    />
  );
}
