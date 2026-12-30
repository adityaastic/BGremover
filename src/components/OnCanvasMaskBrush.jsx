'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Check, Loader2, Undo2, X } from 'lucide-react';

/**
 * Direct On-Canvas Free Cut (Lasso + Point-to-Point Polygon) & Mask Brush (NO popup modal!):
 * Mounts directly over the car inside the main editor stage so the user can:
 *  - Free Cut (freehand lasso): draw a loop around any car window and release to apply cleanly
 *  - Point Cut (polygonal lasso): click corners around the window frame and close to apply razor-sharp edges
 *  - Brush: circular soft brush for touch-ups / erasing
 *  - Live preview: immediately previews the real background through traced glass via `onLiveMaskPreview`
 *  - Exact `object-contain` coordinate mapping so cursor/lines match image pixels 1:1 at any zoom/aspect/flip
 */
const OnCanvasMaskBrush = forwardRef(function OnCanvasMaskBrush(
  {
    active = false,
    projectId,
    originalUrl,
    cutoutUrl,
    existingMaskUrl = '',
    maskTarget = 'glass', // 'glass' | 'cutout'
    drawTool = 'lasso', // 'lasso' | 'polygon' | 'brush'
    brushMode = 'front', // glass: 'front' | 'rear' | 'erase' ; cutout: 'restore' | 'erase'
    brushSize = 36,
    brushOpacity = 85,
    brushSoftness = 35,
    viewMode = 'overlay', // 'overlay' | 'clean' | 'ghost'
    flipX = false,
    spaceHeld = false,
    onHistoryChange,
    onDirtyChange,
    onSavingChange,
    onCutoutSaved,
    onGlassMaskSaved,
    onLiveMaskPreview,
    onSwitchTarget,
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

  // Free Cut (lasso) & Point Cut (polygon) live path state
  const lassoPtsRef = useRef([]);
  const polyPtsRef = useRef([]);
  const hoverPtRef = useRef(null);
  const [polyCount, setPolyCount] = useState(0);

  const [loading, setLoading] = useState(false);
  const [cursorPt, setCursorPt] = useState(null); // { xPct, yPct, rPx }

  const isGlass = maskTarget === 'glass';

  const getStrokeColor = () => {
    if (brushMode === 'erase') return { stroke: '#EF4444', fill: 'rgba(239,68,68,0.22)' };
    if (isGlass && brushMode === 'rear') return { stroke: '#D946EF', fill: 'rgba(217,70,239,0.24)' };
    if (isGlass) return { stroke: '#0EA5E9', fill: 'rgba(14,165,233,0.24)' };
    return { stroke: '#0B0D12', fill: 'rgba(11,13,18,0.22)' };
  };

  // Emit an encoded 2-zone glass mask data URL so VehicleGlassCanvas previews changes in real time (<15ms!)
  const emitLivePreview = useCallback(() => {
    if (!isGlass || !onLiveMaskPreview) return;
    const work = workCanvasRef.current;
    if (!work) return;
    try {
      const w = work.width;
      const h = work.height;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = w;
      outCanvas.height = h;
      const srcData = work.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h);
      const outCtx = outCanvas.getContext('2d');
      const outImg = outCtx.createImageData(w, h);
      const s = srcData.data;
      const d = outImg.data;
      for (let i = 0; i < s.length; i += 4) {
        const a = s[i + 3];
        if (a < 6) continue;
        const r = s[i];
        const g = s[i + 1];
        const isRear = g > r;
        const val = Math.min(255, Math.round(((isRear ? g : r) > 10 ? (isRear ? g : r) : a) * (a / 255)));
        d[i] = isRear ? 0 : val;
        d[i + 1] = isRear ? val : 0;
        d[i + 2] = 0;
        d[i + 3] = val;
      }
      outCtx.putImageData(outImg, 0, 0);
      onLiveMaskPreview(outCanvas.toDataURL('image/png'));
    } catch {
      // ignore preview errors
    }
  }, [isGlass, onLiveMaskPreview]);

  const syncFlags = useCallback(() => {
    const canUndo = historyIdxRef.current > 0;
    const canRedo = historyIdxRef.current < historyRef.current.length - 1;
    onHistoryChange?.({ canUndo, canRedo });
    onDirtyChange?.(historyIdxRef.current > 0);
  }, [onHistoryChange, onDirtyChange]);

  const renderOverlay = useCallback(
    (mode = viewMode) => {
      const disp = displayCanvasRef.current;
      const work = workCanvasRef.current;
      const orig = origCanvasRef.current;
      if (!disp || !work) return;

      const ctx = disp.getContext('2d');
      ctx.clearRect(0, 0, disp.width, disp.height);

      if (mode === 'ghost' && orig) {
        ctx.save();
        ctx.globalAlpha = 0.38;
        ctx.drawImage(orig, 0, 0, disp.width, disp.height);
        ctx.restore();
      }

      if (!isGlass) {
        ctx.drawImage(work, 0, 0, disp.width, disp.height);
      } else if (mode !== 'clean') {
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
            d[i] = 217;
            d[i + 1] = 70;
            d[i + 2] = 239;
            d[i + 3] = Math.round(a * 0.36);
          } else {
            d[i] = 14;
            d[i + 1] = 165;
            d[i + 2] = 233;
            d[i + 3] = Math.round(a * 0.32);
          }
        }
        ctx.putImageData(ov, 0, 0);
      }

      // Draw live Free Cut (Lasso) path
      const lassoPts = lassoPtsRef.current;
      if (lassoPts.length >= 2) {
        const { stroke, fill } = getStrokeColor();
        const lw = Math.max(2, disp.width / 420);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(lassoPts[0].x, lassoPts[0].y);
        for (let i = 1; i < lassoPts.length; i++) {
          ctx.lineTo(lassoPts[i].x, lassoPts[i].y);
        }
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();

        // Crisp dark outline + bright white/colored marching-ants dash so it's visible on light OR dark cars!
        ctx.lineWidth = lw * 1.7;
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.stroke();

        ctx.setLineDash([lw * 4, lw * 2.5]);
        ctx.lineWidth = lw;
        ctx.strokeStyle = stroke;
        ctx.stroke();

        // Start anchor dot
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(lassoPts[0].x, lassoPts[0].y, lw * 2.4, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = lw;
        ctx.strokeStyle = stroke;
        ctx.stroke();
        ctx.restore();
      }

      // Draw live Point Cut (Polygon) path + rubber-band segment + start snap halo
      const polyPts = polyPtsRef.current;
      if (polyPts.length >= 1) {
        const { stroke, fill } = getStrokeColor();
        const lw = Math.max(2, disp.width / 420);
        const hov = hoverPtRef.current;
        const nearStart =
          polyPts.length >= 3 &&
          hov &&
          Math.hypot(hov.x - polyPts[0].x, hov.y - polyPts[0].y) < Math.max(14, disp.width * 0.018);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(polyPts[0].x, polyPts[0].y);
        for (let i = 1; i < polyPts.length; i++) {
          ctx.lineTo(polyPts[i].x, polyPts[i].y);
        }
        if (hov) {
          ctx.lineTo(nearStart ? polyPts[0].x : hov.x, nearStart ? polyPts[0].y : hov.y);
        }
        if (polyPts.length >= 3) {
          ctx.save();
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.restore();
        }

        ctx.lineWidth = lw * 1.7;
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.stroke();

        ctx.lineWidth = lw;
        ctx.strokeStyle = stroke;
        ctx.stroke();

        // Vertex nodes
        for (let i = 0; i < polyPts.length; i++) {
          const isStart = i === 0;
          const r = isStart && nearStart ? lw * 4.2 : isStart ? lw * 3 : lw * 2.2;
          ctx.beginPath();
          ctx.arc(polyPts[i].x, polyPts[i].y, r, 0, Math.PI * 2);
          ctx.fillStyle = isStart && nearStart ? '#10B981' : '#FFFFFF';
          ctx.fill();
          ctx.lineWidth = lw;
          ctx.strokeStyle = isStart && nearStart ? '#FFFFFF' : stroke;
          ctx.stroke();
        }
        ctx.restore();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isGlass, viewMode, brushMode]
  );

  const pushStrokeHistory = useCallback(
    (notifyPreview = true) => {
      const work = workCanvasRef.current;
      if (!work) return;
      const snap = work.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, work.width, work.height);
      const trimmed = historyRef.current.slice(0, historyIdxRef.current + 1);
      trimmed.push(snap);
      if (trimmed.length > 28) trimmed.shift();
      historyRef.current = trimmed;
      historyIdxRef.current = trimmed.length - 1;
      syncFlags();
      if (notifyPreview) emitLivePreview();
    },
    [syncFlags, emitLivePreview]
  );

  // Fill a closed Free Cut / Point Cut polygon cleanly into `workCanvas` with smooth feathering
  const applyClosedPolygon = useCallback(
    (points) => {
      if (!points || points.length < 3) return;
      const work = workCanvasRef.current;
      const orig = origCanvasRef.current;
      if (!work || (!isGlass && !orig)) return;

      const w = work.width;
      const h = work.height;
      const ctx = work.getContext('2d', { willReadFrequently: true });
      const opacity = Math.max(0.15, Math.min(1, brushOpacity / 100));
      // Feather radius scales cleanly with image size & user Softness slider (0..100 -> 0..8px)
      const featherPx = Math.round((brushSoftness / 100) * Math.max(3, Math.min(9, Math.max(w, h) / 180)));

      // Draw crisp anti-aliased (and optionally feathered) polygon shape into a temporary alpha canvas
      const shapeCanvas = document.createElement('canvas');
      shapeCanvas.width = w;
      shapeCanvas.height = h;
      const sctx = shapeCanvas.getContext('2d');
      sctx.save();
      if (featherPx > 0) {
        sctx.filter = `blur(${featherPx}px)`;
      }
      sctx.beginPath();
      sctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        sctx.lineTo(points[i].x, points[i].y);
      }
      sctx.closePath();

      if (brushMode === 'erase') {
        sctx.fillStyle = `rgba(0,0,0,${opacity})`;
        sctx.fill();
        sctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(shapeCanvas, 0, 0);
        ctx.restore();
      } else if (isGlass) {
        // First erase any opposite glass zone inside the polygon so Front & Rear never muddy each other!
        sctx.fillStyle = 'rgba(0,0,0,1)';
        sctx.fill();
        sctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = opacity;
        ctx.drawImage(shapeCanvas, 0, 0);
        ctx.restore();

        // Now paint the selected glass zone cleanly (Red = Front, Green = Rear)
        const tintCanvas = document.createElement('canvas');
        tintCanvas.width = w;
        tintCanvas.height = h;
        const tctx = tintCanvas.getContext('2d');
        tctx.save();
        if (featherPx > 0) tctx.filter = `blur(${featherPx}px)`;
        tctx.beginPath();
        tctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) tctx.lineTo(points[i].x, points[i].y);
        tctx.closePath();
        tctx.fillStyle = brushMode === 'rear' ? `rgba(0,255,0,${opacity})` : `rgba(255,0,0,${opacity})`;
        tctx.fill();
        tctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(tintCanvas, 0, 0);
        ctx.restore();
      } else {
        // Cutout Restore mode: restore original car pixels inside polygon
        sctx.fillStyle = '#000000';
        sctx.fill();
        sctx.restore();

        const restoreCanvas = document.createElement('canvas');
        restoreCanvas.width = w;
        restoreCanvas.height = h;
        const rctx = restoreCanvas.getContext('2d');
        rctx.drawImage(orig, 0, 0, w, h);
        rctx.globalCompositeOperation = 'destination-in';
        rctx.drawImage(shapeCanvas, 0, 0);

        ctx.save();
        ctx.globalAlpha = opacity;
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(restoreCanvas, 0, 0);
        ctx.restore();
      }

      pushStrokeHistory(true);
      renderOverlay(viewMode);
    },
    [brushMode, brushOpacity, brushSoftness, isGlass, pushStrokeHistory, renderOverlay, viewMode]
  );

  const finishPolygon = useCallback(() => {
    const pts = polyPtsRef.current;
    if (pts.length < 3) {
      polyPtsRef.current = [];
      setPolyCount(0);
      renderOverlay(viewMode);
      return;
    }
    const copy = pts.slice();
    polyPtsRef.current = [];
    setPolyCount(0);
    applyClosedPolygon(copy);
  }, [applyClosedPolygon, renderOverlay, viewMode]);

  const cancelPolygon = useCallback(() => {
    polyPtsRef.current = [];
    setPolyCount(0);
    renderOverlay(viewMode);
  }, [renderOverlay, viewMode]);

  const undoLastPolyPoint = useCallback(() => {
    if (polyPtsRef.current.length === 0) return;
    polyPtsRef.current = polyPtsRef.current.slice(0, -1);
    setPolyCount(polyPtsRef.current.length);
    renderOverlay(viewMode);
  }, [renderOverlay, viewMode]);

  const handleUndo = () => {
    if (polyPtsRef.current.length > 0) {
      undoLastPolyPoint();
      return;
    }
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    workCanvasRef.current.getContext('2d').putImageData(historyRef.current[historyIdxRef.current], 0, 0);
    renderOverlay(viewMode);
    syncFlags();
    emitLivePreview();
  };

  const handleRedo = () => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    workCanvasRef.current.getContext('2d').putImageData(historyRef.current[historyIdxRef.current], 0, 0);
    renderOverlay(viewMode);
    syncFlags();
    emitLivePreview();
  };

  const handleReset = () => {
    polyPtsRef.current = [];
    lassoPtsRef.current = [];
    setPolyCount(0);
    if (historyRef.current.length === 0) return;
    historyIdxRef.current = 0;
    workCanvasRef.current.getContext('2d').putImageData(historyRef.current[0], 0, 0);
    renderOverlay(viewMode);
    syncFlags();
    emitLivePreview();
  };

  // 1-Click Clear Mask so users can Free Cut ONLY the exact windows they want from scratch (undoable!)
  const handleClearAll = () => {
    const work = workCanvasRef.current;
    if (!work || !isGlass) return;
    polyPtsRef.current = [];
    lassoPtsRef.current = [];
    setPolyCount(0);
    work.getContext('2d').clearRect(0, 0, work.width, work.height);
    pushStrokeHistory(true);
    renderOverlay(viewMode);
  };

  const handleSave = async () => {
    if (!workCanvasRef.current || !projectId) return false;
    // Auto-complete any open polygon with >= 3 points before saving
    if (polyPtsRef.current.length >= 3) {
      finishPolygon();
    } else if (polyPtsRef.current.length > 0) {
      cancelPolygon();
    }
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
    clearAll: handleClearAll,
    finishPolygon,
    cancelPolygon,
    save: handleSave,
  }));

  // Keyboard shortcuts for Point Cut polygon completion/cancel
  useEffect(() => {
    if (!active || drawTool !== 'polygon') return;
    const onKey = (e) => {
      if (e.key === 'Enter' && polyPtsRef.current.length >= 3) {
        e.preventDefault();
        finishPolygon();
      } else if (e.key === 'Escape' && polyPtsRef.current.length > 0) {
        e.preventDefault();
        cancelPolygon();
      } else if (e.key === 'Backspace' && polyPtsRef.current.length > 0) {
        e.preventDefault();
        undoLastPolyPoint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, drawTool, finishPolygon, cancelPolygon, undoLastPolyPoint]);

  // Clear pending polygon if user switches draw tool
  useEffect(() => {
    if (drawTool !== 'polygon' && polyPtsRef.current.length > 0) {
      polyPtsRef.current = [];
      setPolyCount(0);
      renderOverlay(viewMode);
    }
  }, [drawTool, renderOverlay, viewMode]);

  // Initialize canvases whenever brush/free-cut activates or target/URL changes
  useEffect(() => {
    if (!active || !cutoutUrl) return;
    if (!isGlass && !originalUrl) return;
    let cancelled = false;
    setLoading(true);
    polyPtsRef.current = [];
    lassoPtsRef.current = [];
    setPolyCount(0);

    const loadImg = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not load image for Free Cut tool.'));
        img.src = src;
      });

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
        pushStrokeHistory(false);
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
  }, [viewMode, active, loading, renderOverlay]);

  if (!active) return null;

  // Compute EXACT `object-contain` rendered image box inside the `<canvas>` element
  // so Free Cut / Point Cut / Brush coordinates match vehicle pixels 1:1 with ZERO letterbox offset!
  const getPoint = (e) => {
    const disp = displayCanvasRef.current;
    const rect = disp.getBoundingClientRect();
    const imgAspect = disp.width / Math.max(1, disp.height);
    const boxAspect = rect.width / Math.max(1, rect.height);
    let contentW = rect.width;
    let contentH = rect.height;
    let offsetX = 0;
    let offsetY = 0;
    if (imgAspect > boxAspect) {
      contentH = rect.width / imgAspect;
      offsetY = (rect.height - contentH) / 2;
    } else {
      contentW = rect.height * imgAspect;
      offsetX = (rect.width - contentW) / 2;
    }

    let nx = (e.clientX - (rect.left + offsetX)) / Math.max(1, contentW);
    const ny = (e.clientY - (rect.top + offsetY)) / Math.max(1, contentH);
    nx = Math.max(0, Math.min(1, nx));
    const clampedY = Math.max(0, Math.min(1, ny));
    const drawNx = flipX ? 1 - nx : nx;

    return {
      x: drawNx * disp.width,
      y: clampedY * disp.height,
      xPct: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100,
      yPct: ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100,
      rPx: (brushSize / 1000) * Math.max(contentW, contentH),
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
        const strokeAlpha = opacity * 0.82;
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
        // Soft feathered Restore from original photo (matches Brush Feather / Softness cleanly!)
        const stampSize = Math.max(8, Math.ceil(radius * 2 + 4));
        const half = stampSize / 2;
        const stamp = document.createElement('canvas');
        stamp.width = stampSize;
        stamp.height = stampSize;
        const stx = stamp.getContext('2d');
        stx.drawImage(
          orig,
          cx - half,
          cy - half,
          stampSize,
          stampSize,
          0,
          0,
          stampSize,
          stampSize
        );
        stx.globalCompositeOperation = 'destination-in';
        if (brushSoftness > 5) {
          const grad = stx.createRadialGradient(half, half, radius * innerRatio, half, half, radius);
          grad.addColorStop(0, `rgba(0,0,0,${opacity})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          stx.fillStyle = grad;
        } else {
          stx.fillStyle = `rgba(0,0,0,${opacity})`;
        }
        stx.beginPath();
        stx.arc(half, half, radius, 0, Math.PI * 2);
        stx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(stamp, cx - half, cy - half);
      }
      ctx.restore();
    }

    renderOverlay(viewMode);
  };

  const onPointerDown = (e) => {
    if (loading || spaceHeld || e.button === 1) return;
    e.stopPropagation();
    e.preventDefault();
    const pt = getPoint(e);
    setCursorPt(pt);

    if (drawTool === 'lasso') {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      drawingRef.current = true;
      lassoPtsRef.current = [{ x: pt.x, y: pt.y }];
      renderOverlay(viewMode);
      return;
    }

    if (drawTool === 'polygon') {
      const pts = polyPtsRef.current;
      const disp = displayCanvasRef.current;
      const snapDist = Math.max(14, (disp?.width || 800) * 0.018);
      if (pts.length >= 3 && Math.hypot(pt.x - pts[0].x, pt.y - pts[0].y) < snapDist) {
        finishPolygon();
        return;
      }
      polyPtsRef.current = [...pts, { x: pt.x, y: pt.y }];
      setPolyCount(polyPtsRef.current.length);
      hoverPtRef.current = { x: pt.x, y: pt.y };
      renderOverlay(viewMode);
      return;
    }

    // Standard circular Brush
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drawingRef.current = true;
    lastPtRef.current = pt;
    applyStroke(pt, pt);
  };

  const onPointerMove = (e) => {
    if (loading || spaceHeld) return;
    const pt = getPoint(e);
    setCursorPt(pt);

    if (drawTool === 'lasso') {
      if (!drawingRef.current) return;
      e.stopPropagation();
      const pts = lassoPtsRef.current;
      const prev = pts[pts.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 3) {
        pts.push({ x: pt.x, y: pt.y });
        renderOverlay(viewMode);
      }
      return;
    }

    if (drawTool === 'polygon') {
      hoverPtRef.current = { x: pt.x, y: pt.y };
      if (polyPtsRef.current.length > 0) {
        renderOverlay(viewMode);
      }
      return;
    }

    if (!drawingRef.current || !lastPtRef.current) return;
    e.stopPropagation();
    applyStroke(lastPtRef.current, pt);
    lastPtRef.current = pt;
  };

  const onPointerUp = (e) => {
    if (drawTool === 'lasso') {
      if (!drawingRef.current) return;
      e.stopPropagation();
      drawingRef.current = false;
      const pts = lassoPtsRef.current.slice();
      lassoPtsRef.current = [];
      if (pts.length >= 3) {
        applyClosedPolygon(pts);
      } else {
        renderOverlay(viewMode);
      }
      return;
    }

    if (drawTool === 'polygon') return;

    if (!drawingRef.current) return;
    e.stopPropagation();
    drawingRef.current = false;
    lastPtRef.current = null;
    pushStrokeHistory(true);
  };

  const onDoubleClick = (e) => {
    if (drawTool === 'polygon' && polyPtsRef.current.length >= 3) {
      e.stopPropagation();
      e.preventDefault();
      finishPolygon();
    }
  };

  return (
    <div
      className={`absolute inset-0 z-[25] ${spaceHeld ? 'pointer-events-none' : 'pointer-events-auto'}`}
      data-testid="on-canvas-mask-brush"
    >
      {loading ? (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 border border-gray-200 text-xs font-medium text-text-primary shadow-md">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" /> Loading Free Cut tool...
          </span>
        </div>
      ) : null}

      <canvas
        ref={displayCanvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onPointerLeave={() => {
          setCursorPt(null);
          hoverPtRef.current = null;
          if (drawTool === 'brush' && drawingRef.current) {
            drawingRef.current = false;
            lastPtRef.current = null;
            pushStrokeHistory(true);
          } else if (drawTool === 'polygon' && polyPtsRef.current.length > 0) {
            renderOverlay(viewMode);
          }
        }}
        data-testid="mask-refine-canvas"
        className={`w-full h-full object-contain touch-none ${
          drawTool === 'brush' ? 'cursor-none' : 'cursor-crosshair'
        }`}
        style={{
          transform: `scaleX(${flipX ? -1 : 1})`,
        }}
      />

      {/* Active Target Pill — prevents accidentally trying to erase car parts while in Glass mode */}
      {!loading ? (
        <div
          className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1 rounded-full bg-[#0B0D12]/85 text-white text-[11px] shadow-md border border-white/15 backdrop-blur-sm whitespace-nowrap"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span
              className={`w-2 h-2 rounded-full ${isGlass ? 'bg-sky-400' : 'bg-emerald-400'}`}
            />
            {isGlass
              ? `Editing: Window Glass (${brushMode === 'erase' ? 'Erase' : brushMode === 'rear' ? 'Rear' : 'Front'})`
              : `Editing: Car Cutout (${brushMode === 'erase' ? 'Remove Extra' : 'Restore Car'})`}
          </span>
          {onSwitchTarget ? (
            <button
              type="button"
              onClick={() => onSwitchTarget(isGlass ? 'cutout' : 'glass')}
              data-testid="canvas-switch-mask-target-btn"
              className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[10px] font-semibold text-white transition-colors"
            >
              {isGlass ? 'Switch to Car Cutout' : 'Switch to Window Glass'}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Floating Point Cut controls on canvas (desktop + mobile touch friendly) */}
      {drawTool === 'polygon' && polyCount > 0 ? (
        <div
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#0B0D12]/90 text-white shadow-lg border border-white/15 backdrop-blur-sm"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="text-[11px] font-mono text-white/75 pl-1">{polyCount} pts</span>
          <button
            type="button"
            onClick={undoLastPolyPoint}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px]"
            title="Undo last point (Backspace)"
          >
            <Undo2 className="w-3 h-3" /> Undo
          </button>
          {polyCount >= 3 ? (
            <button
              type="button"
              onClick={finishPolygon}
              data-testid="polygon-finish-btn"
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white font-semibold text-[11px]"
            >
              <Check className="w-3 h-3" /> Finish Cut
            </button>
          ) : (
            <span className="text-[10px] text-white/60 px-1">Add {3 - polyCount} more</span>
          )}
          <button
            type="button"
            onClick={cancelPolygon}
            className="inline-flex items-center justify-center p-1 rounded-full bg-white/10 hover:bg-red-500/80 text-white"
            title="Cancel (Esc)"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ) : null}

      {/* Crisp live circular brush cursor (only in Brush mode) */}
      {drawTool === 'brush' && cursorPt && !spaceHeld && !loading ? (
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
