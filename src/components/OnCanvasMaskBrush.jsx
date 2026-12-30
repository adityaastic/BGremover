'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Direct On-Canvas Mask Brush (NO popup modal!):
 * Mounts directly over the car inside the main editor stage so the user can zoom with scroll wheel,
 * pan with Space+drag (or 2 fingers on mobile), and paint Glass Mask (Front / Rear / Erase)
 * or Cutout Mask (Restore / Remove) live on the actual canvas.
 */
const OnCanvasMaskBrush = forwardRef(function OnCanvasMaskBrush(
  {
    active = false,
    projectId,
    originalUrl,
    cutoutUrl,
    existingMaskUrl = '',
    maskTarget = 'glass', // 'glass' | 'cutout'
    brushMode = 'front', // glass: 'front' | 'rear' | 'erase' ; cutout: 'restore' | 'erase'
    brushSize = 36,
    brushOpacity = 75,
    brushSoftness = 50,
    viewMode = 'overlay', // 'overlay' | 'ghost'
    flipX = false,
    spaceHeld = false,
    onHistoryChange,
    onDirtyChange,
    onSavingChange,
    onCutoutSaved,
    onGlassMaskSaved,
    onError,
  },
  ref
) {
  const displayCanvasRef = useRef(null);
  const workCanvasRef = useRef(null);
  const origCanvasRef = useRef(null);
  const cutBaseCanvasRef = useRef(null);
  const historyRef = useRef([]);
  const historyIdxRef = useRef(-1);
  const drawingRef = useRef(false);
  const lastPtRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [cursorPt, setCursorPt] = useState(null); // { xPct, yPct, rPx }

  const isGlass = maskTarget === 'glass';

  const syncFlags = () => {
    const canUndo = historyIdxRef.current > 0;
    const canRedo = historyIdxRef.current < historyRef.current.length - 1;
    onHistoryChange?.({ canUndo, canRedo });
    onDirtyChange?.(historyIdxRef.current > 0);
  };

  const renderOverlay = (mode = viewMode) => {
    const disp = displayCanvasRef.current;
    const work = workCanvasRef.current;
    const orig = origCanvasRef.current;
    if (!disp || !work) return;

    const ctx = disp.getContext('2d');
    ctx.clearRect(0, 0, disp.width, disp.height);

    if (mode === 'ghost' && orig) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.drawImage(orig, 0, 0, disp.width, disp.height);
      ctx.restore();
    }

    if (!isGlass) {
      // Cutout brush mode: draw edited cutout directly on canvas
      ctx.drawImage(work, 0, 0, disp.width, disp.height);
      return;
    }

    // Glass mask mode: draw crisp semi-transparent color-coded mask (Cyan = Front, Magenta = Rear)
    const wData = work
      .getContext('2d', { willReadFrequently: true })
      .getImageData(0, 0, work.width, work.height);
    const ov = ctx.createImageData(disp.width, disp.height);
    const s = wData.data;
    const d = ov.data;
    for (let i = 0; i < s.length; i += 4) {
      const a = s[i + 3];
      if (a < 10) continue;
      const r = s[i];
      const g = s[i + 1];
      if (g > r) {
        // Rear privacy glass zone -> vivid fuchsia/magenta
        d[i] = 217;
        d[i + 1] = 70;
        d[i + 2] = 239;
        d[i + 3] = Math.round(a * 0.5);
      } else {
        // Front glass zone -> crisp sky cyan
        d[i] = 14;
        d[i + 1] = 165;
        d[i + 2] = 233;
        d[i + 3] = Math.round(a * 0.45);
      }
    }
    ctx.putImageData(ov, 0, 0);
  };

  const pushStrokeHistory = () => {
    const work = workCanvasRef.current;
    if (!work) return;
    const snap = work.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, work.width, work.height);
    const trimmed = historyRef.current.slice(0, historyIdxRef.current + 1);
    trimmed.push(snap);
    if (trimmed.length > 24) trimmed.shift();
    historyRef.current = trimmed;
    historyIdxRef.current = trimmed.length - 1;
    syncFlags();
  };

  const handleUndo = () => {
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    workCanvasRef.current.getContext('2d').putImageData(historyRef.current[historyIdxRef.current], 0, 0);
    renderOverlay(viewMode);
    syncFlags();
  };

  const handleRedo = () => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    workCanvasRef.current.getContext('2d').putImageData(historyRef.current[historyIdxRef.current], 0, 0);
    renderOverlay(viewMode);
    syncFlags();
  };

  const handleReset = () => {
    if (historyRef.current.length === 0) return;
    historyIdxRef.current = 0;
    workCanvasRef.current.getContext('2d').putImageData(historyRef.current[0], 0, 0);
    renderOverlay(viewMode);
    syncFlags();
  };

  const handleSave = async () => {
    if (!workCanvasRef.current || !projectId) return false;
    onSavingChange?.(true);
    try {
      const work = workCanvasRef.current;
      const w = work.width;
      const h = work.height;

      if (isGlass) {
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = w;
        exportCanvas.height = h;
        const srcData = work.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h);
        const outCtx = exportCanvas.getContext('2d');
        const outImg = outCtx.createImageData(w, h);
        for (let i = 0; i < srcData.data.length; i += 4) {
          const a = srcData.data[i + 3];
          const r = srcData.data[i];
          const g = srcData.data[i + 1];
          const isRear = g > r;
          outImg.data[i] = isRear ? 0 : Math.min(255, Math.round((r > 10 ? r : a) * (a / 255)));
          outImg.data[i + 1] = isRear ? Math.min(255, Math.round((g > 10 ? g : a) * (a / 255))) : 0;
          outImg.data[i + 2] = 0;
          outImg.data[i + 3] = Math.max(outImg.data[i], outImg.data[i + 1]);
        }
        outCtx.putImageData(outImg, 0, 0);

        const blob = await new Promise((resolve) => exportCanvas.toBlob((b) => resolve(b), 'image/png'));
        const fd = new FormData();
        fd.append('mask', blob, `glass_${projectId}.png`);
        fd.append('mode', 'glass');
        const res = await fetch(`/api/projects/${projectId}/material-mask`, { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not save glass mask.');
        onGlassMaskSaved?.(data.glassMaskUrl || data.materialMaskUrl);
      } else {
        const blob = await new Promise((resolve) => work.toBlob((b) => resolve(b), 'image/png'));
        if (!blob) throw new Error('Failed to encode cutout PNG.');
        const fd = new FormData();
        fd.append('image', blob, `refined_${projectId}.png`);
        const res = await fetch(`/api/projects/${projectId}/mask`, { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not save cutout mask.');
        onCutoutSaved?.(data.cutoutUrl);
      }

      // Collapse history baseline to saved state
      const savedSnap = work.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h);
      historyRef.current = [savedSnap];
      historyIdxRef.current = 0;
      syncFlags();
      return true;
    } catch (err) {
      onError?.(err.message);
      return false;
    } finally {
      onSavingChange?.(false);
    }
  };

  useImperativeHandle(ref, () => ({
    undo: handleUndo,
    redo: handleRedo,
    reset: handleReset,
    save: handleSave,
  }));

  // Initialize canvases whenever brush activates or target/URL changes
  useEffect(() => {
    if (!active || !cutoutUrl) return;
    if (!isGlass && !originalUrl) return;
    let cancelled = false;
    setLoading(true);

    const loadImg = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not load image for brush.'));
        img.src = src;
      });

    // In Glass Mask mode, only cutout + glassMask are needed immediately; load original lazily in background for Ghost view!
    Promise.all([
      isGlass ? Promise.resolve(null) : loadImg(originalUrl),
      loadImg(cutoutUrl),
      isGlass && existingMaskUrl ? loadImg(existingMaskUrl).catch(() => null) : Promise.resolve(null),
    ])
      .then(([origImg, cutImg, maskImg]) => {
        if (cancelled) return;
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(cutImg.naturalWidth, cutImg.naturalHeight));
        const w = Math.max(64, Math.round(cutImg.naturalWidth * scale));
        const h = Math.max(64, Math.round(cutImg.naturalHeight * scale));

        const cutBase = document.createElement('canvas');
        cutBase.width = w;
        cutBase.height = h;
        cutBase.getContext('2d', { willReadFrequently: true }).drawImage(cutImg, 0, 0, w, h);
        cutBaseCanvasRef.current = cutBase;

        const work = document.createElement('canvas');
        work.width = w;
        work.height = h;
        const wctx = work.getContext('2d', { willReadFrequently: true });
        if (!isGlass) {
          wctx.drawImage(cutImg, 0, 0, w, h);
        } else if (maskImg) {
          wctx.drawImage(maskImg, 0, 0, w, h);
        }
        workCanvasRef.current = work;

        if (origImg) {
          const orig = document.createElement('canvas');
          orig.width = w;
          orig.height = h;
          orig.getContext('2d', { willReadFrequently: true }).drawImage(origImg, 0, 0, w, h);
          origCanvasRef.current = orig;
        } else if (originalUrl) {
          origCanvasRef.current = null;
          loadImg(originalUrl)
            .then((lazyOrig) => {
              if (cancelled) return;
              const orig = document.createElement('canvas');
              orig.width = w;
              orig.height = h;
              orig.getContext('2d', { willReadFrequently: true }).drawImage(lazyOrig, 0, 0, w, h);
              origCanvasRef.current = orig;
            })
            .catch(() => {});
        }

        const disp = displayCanvasRef.current;
        if (disp) {
          disp.width = w;
          disp.height = h;
        }

        historyRef.current = [];
        historyIdxRef.current = -1;
        pushStrokeHistory();
        renderOverlay(viewMode);
        setLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false);
          onError?.(err.message);
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, originalUrl, cutoutUrl, existingMaskUrl, maskTarget]);

  useEffect(() => {
    if (active && !loading) {
      renderOverlay(viewMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, active, loading]);

  if (!active) return null;

  const getPoint = (e) => {
    const disp = displayCanvasRef.current;
    const rect = disp.getBoundingClientRect();
    let nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    if (flipX) nx = 1 - nx;
    return {
      x: nx * disp.width,
      y: ny * disp.height,
      xPct: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100,
      yPct: ny * 100,
      rPx: (brushSize / 1000) * Math.max(rect.width, rect.height),
    };
  };

  const applyStroke = (p0, p1) => {
    const work = workCanvasRef.current;
    const orig = origCanvasRef.current;
    if (!work || (!isGlass && !orig)) return;
    const ctx = work.getContext('2d', { willReadFrequently: true });
    const radius = Math.max(4, (brushSize / 1000) * Math.max(work.width, work.height));
    const opacity = Math.max(0.1, Math.min(1, brushOpacity / 100));
    const innerRatio = Math.max(0.05, 1 - (brushSoftness / 100) * 0.9);

    const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const steps = Math.max(1, Math.ceil(dist / Math.max(2, radius * 0.25)));

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = p0.x + (p1.x - p0.x) * t;
      const cy = p0.y + (p1.y - p0.y) * t;

      ctx.save();
      if (brushMode === 'erase') {
        ctx.globalCompositeOperation = 'destination-out';
        if (brushSoftness > 5) {
          const grad = ctx.createRadialGradient(cx, cy, radius * innerRatio, cx, cy, radius);
          grad.addColorStop(0, `rgba(0,0,0,${opacity})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = `rgba(0,0,0,${opacity})`;
        }
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (isGlass) {
        ctx.globalCompositeOperation = 'source-over';
        const rgb = brushMode === 'rear' ? '0,255,0' : '255,0,0';
        const strokeAlpha = opacity * 0.78;
        if (brushSoftness > 5) {
          const grad = ctx.createRadialGradient(cx, cy, radius * innerRatio, cx, cy, radius);
          grad.addColorStop(0, `rgba(${rgb},${strokeAlpha})`);
          grad.addColorStop(1, `rgba(${rgb},0)`);
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = `rgba(${rgb},${strokeAlpha})`;
        }
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Restore cutout pixels from original image
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.globalAlpha = opacity;
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(orig, 0, 0, work.width, work.height);
      }
      ctx.restore();
    }

    renderOverlay(viewMode);
  };

  const onPointerDown = (e) => {
    if (loading || spaceHeld || e.button === 1) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    setCursorPt(pt);
    lastPtRef.current = pt;
    applyStroke(pt, pt);
  };

  const onPointerMove = (e) => {
    if (loading || spaceHeld) return;
    const pt = getPoint(e);
    setCursorPt(pt);
    if (!drawingRef.current || !lastPtRef.current) return;
    e.stopPropagation();
    applyStroke(lastPtRef.current, pt);
    lastPtRef.current = pt;
  };

  const onPointerUp = (e) => {
    if (!drawingRef.current) return;
    e.stopPropagation();
    drawingRef.current = false;
    lastPtRef.current = null;
    pushStrokeHistory();
  };

  return (
    <div
      className={`absolute inset-0 z-[25] ${spaceHeld ? 'pointer-events-none' : 'pointer-events-auto'}`}
      data-testid="on-canvas-mask-brush"
    >
      {loading ? (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 border border-gray-200 text-xs font-medium text-text-primary shadow-md">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" /> Loading brush...
          </span>
        </div>
      ) : null}

      <canvas
        ref={displayCanvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          setCursorPt(null);
          if (drawingRef.current) {
            drawingRef.current = false;
            lastPtRef.current = null;
            pushStrokeHistory();
          }
        }}
        data-testid="mask-refine-canvas"
        className="w-full h-full object-contain touch-none cursor-none"
        style={{
          transform: `scaleX(${flipX ? -1 : 1})`,
        }}
      />

      {/* Crisp live circular brush cursor */}
      {cursorPt && !spaceHeld && !loading ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full border-2 shadow-sm"
          style={{
            left: `${cursorPt.xPct}%`,
            top: `${cursorPt.yPct}%`,
            width: `${Math.max(8, cursorPt.rPx * 2)}px`,
            height: `${Math.max(8, cursorPt.rPx * 2)}px`,
            transform: 'translate(-50%, -50%)',
            borderColor:
              brushMode === 'erase'
                ? '#EF4444'
                : isGlass && brushMode === 'rear'
                  ? '#D946EF'
                  : '#0284C7',
            backgroundColor:
              brushMode === 'erase'
                ? 'rgba(239,68,68,0.12)'
                : isGlass && brushMode === 'rear'
                  ? 'rgba(217,70,239,0.16)'
                  : 'rgba(2,132,199,0.14)',
          }}
        />
      ) : null}
    </div>
  );
});

export default OnCanvasMaskBrush;
