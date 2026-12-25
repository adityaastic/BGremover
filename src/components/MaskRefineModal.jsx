'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Brush,
  Eraser,
  Hand,
  Undo2,
  Redo2,
  Eye,
  ZoomIn,
  ZoomOut,
  Maximize2,
  X,
  Check,
  Loader2,
  RotateCcw,
} from 'lucide-react';

/**
 * Layer 3 — Interactive Manual Mask Correction Editor:
 * - Restore Subject brush (paints original pixels back onto cutout)
 * - Remove Background brush (erases alpha to transparent)
 * - Pan tool (+ Spacebar-drag & middle-mouse pan)
 * - Zoom in / Zoom out / Mouse-wheel zoom (50% - 400%) & Fit Reset
 * - Adjustable brush size + feathered/crisp brush hardness
 * - Undo / Redo (20-step stack + Ctrl+Z / Ctrl+Y shortcuts)
 * - Original image preview (Checkerboard / Ghost Overlay / Full Original)
 * - Real-time mask updates & Save corrected transparent PNG
 */
export default function MaskRefineModal({
  open,
  onClose,
  originalUrl,
  cutoutUrl,
  projectId,
  onSaved,
}) {
  const viewportRef = useRef(null);
  const displayCanvasRef = useRef(null);
  const workCanvasRef = useRef(null);
  const origCanvasRef = useRef(null);
  const historyRef = useRef([]);
  const historyIdxRef = useRef(-1);
  const drawingRef = useRef(false);
  const panningRef = useRef(false);
  const spaceHeldRef = useRef(false);
  const lastPtRef = useRef(null);
  const panStartRef = useRef({ clientX: 0, clientY: 0, startX: 0, startY: 0 });

  const [tool, setTool] = useState('restore'); // 'restore' | 'erase' | 'pan'
  const [brushSize, setBrushSize] = useState(36);
  const [softBrush, setSoftBrush] = useState(true);
  const [previewMode, setPreviewMode] = useState('checker'); // 'checker' | 'ghost' | 'original'
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [loadingImages, setLoadingImages] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [dimensions, setDimensions] = useState({ w: 0, h: 0 });

  const syncHistoryFlags = () => {
    setCanUndo(historyIdxRef.current > 0);
    setCanRedo(historyIdxRef.current < historyRef.current.length - 1);
  };

  const renderDisplay = (mode = previewMode) => {
    const disp = displayCanvasRef.current;
    const work = workCanvasRef.current;
    const orig = origCanvasRef.current;
    if (!disp || !work) return;
    const ctx = disp.getContext('2d');
    ctx.clearRect(0, 0, disp.width, disp.height);
    if (mode === 'original' && orig) {
      ctx.drawImage(orig, 0, 0, disp.width, disp.height);
      return;
    }
    if (mode === 'ghost' && orig) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.drawImage(orig, 0, 0, disp.width, disp.height);
      ctx.restore();
    }
    ctx.drawImage(work, 0, 0, disp.width, disp.height);
  };

  const pushHistory = () => {
    const work = workCanvasRef.current;
    if (!work) return;
    const ctx = work.getContext('2d', { willReadFrequently: true });
    const snap = ctx.getImageData(0, 0, work.width, work.height);
    const trimmed = historyRef.current.slice(0, historyIdxRef.current + 1);
    trimmed.push(snap);
    if (trimmed.length > 20) trimmed.shift();
    historyRef.current = trimmed;
    historyIdxRef.current = trimmed.length - 1;
    syncHistoryFlags();
  };

  const handleUndo = () => {
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    const snap = historyRef.current[historyIdxRef.current];
    workCanvasRef.current.getContext('2d').putImageData(snap, 0, 0);
    renderDisplay(previewMode);
    syncHistoryFlags();
  };

  const handleRedo = () => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    const snap = historyRef.current[historyIdxRef.current];
    workCanvasRef.current.getContext('2d').putImageData(snap, 0, 0);
    renderDisplay(previewMode);
    syncHistoryFlags();
  };

  const handleResetEdits = () => {
    if (historyRef.current.length === 0) return;
    historyIdxRef.current = 0;
    const snap = historyRef.current[0];
    workCanvasRef.current.getContext('2d').putImageData(snap, 0, 0);
    renderDisplay(previewMode);
    syncHistoryFlags();
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    if (!open || !originalUrl || !cutoutUrl) return;
    let cancelled = false;
    setLoadingImages(true);
    setError('');
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setPreviewMode('checker');

    const loadImg = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not load image for mask editor.'));
        img.src = src;
      });

    Promise.all([loadImg(originalUrl), loadImg(cutoutUrl)])
      .then(([origImg, cutImg]) => {
        if (cancelled) return;
        // Preserve high resolution up to 2400px while keeping instant interactive brush performance
        const maxSide = 2400;
        const scale = Math.min(1, maxSide / Math.max(cutImg.naturalWidth, cutImg.naturalHeight));
        const w = Math.max(64, Math.round(cutImg.naturalWidth * scale));
        const h = Math.max(64, Math.round(cutImg.naturalHeight * scale));
        setDimensions({ w, h });

        const work = document.createElement('canvas');
        work.width = w;
        work.height = h;
        work.getContext('2d', { willReadFrequently: true }).drawImage(cutImg, 0, 0, w, h);
        workCanvasRef.current = work;

        const orig = document.createElement('canvas');
        orig.width = w;
        orig.height = h;
        orig.getContext('2d', { willReadFrequently: true }).drawImage(origImg, 0, 0, w, h);
        origCanvasRef.current = orig;

        const disp = displayCanvasRef.current;
        if (disp) {
          disp.width = w;
          disp.height = h;
        }

        historyRef.current = [];
        historyIdxRef.current = -1;
        pushHistory();
        renderDisplay('checker');
        setLoadingImages(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setLoadingImages(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, originalUrl, cutoutUrl]);

  useEffect(() => {
    if (!loadingImages && open) {
      renderDisplay(previewMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewMode]);

  // Keyboard shortcuts: Ctrl+Z / Ctrl+Y / [ / ] / Space-to-pan
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.code === 'Space' && !e.repeat) {
        spaceHeldRef.current = true;
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        handleRedo();
      } else if (e.key === '[') {
        setBrushSize((s) => Math.max(6, s - 6));
      } else if (e.key === ']') {
        setBrushSize((s) => Math.min(140, s + 6));
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') {
        spaceHeldRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, previewMode]);

  if (!open) return null;

  const getCanvasPoint = (e) => {
    const disp = displayCanvasRef.current;
    const rect = disp.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * disp.width,
      y: ((e.clientY - rect.top) / rect.height) * disp.height,
    };
  };

  const applyStroke = (p0, p1) => {
    const work = workCanvasRef.current;
    const orig = origCanvasRef.current;
    if (!work || !orig) return;
    const ctx = work.getContext('2d', { willReadFrequently: true });
    const radius = Math.max(4, (brushSize / 1000) * Math.max(work.width, work.height));

    const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const steps = Math.max(1, Math.ceil(dist / Math.max(2, radius * 0.25)));

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = p0.x + (p1.x - p0.x) * t;
      const cy = p0.y + (p1.y - p0.y) * t;

      ctx.save();
      if (tool === 'erase') {
        ctx.globalCompositeOperation = 'destination-out';
        if (softBrush) {
          const grad = ctx.createRadialGradient(cx, cy, radius * 0.55, cx, cy, radius);
          grad.addColorStop(0, 'rgba(0,0,0,1)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = 'rgba(0,0,0,1)';
        }
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(orig, 0, 0, work.width, work.height);
      }
      ctx.restore();
    }

    renderDisplay(previewMode === 'original' ? 'checker' : previewMode);
  };

  const handlePointerDown = (e) => {
    if (loadingImages) return;
    e.preventDefault();
    const shouldPan = tool === 'pan' || spaceHeldRef.current || e.button === 1;
    if (shouldPan) {
      panningRef.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      panStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        startX: pan.x,
        startY: pan.y,
      };
      return;
    }

    if (previewMode === 'original') setPreviewMode('checker');
    drawingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const pt = getCanvasPoint(e);
    lastPtRef.current = pt;
    applyStroke(pt, pt);
  };

  const handlePointerMove = (e) => {
    if (panningRef.current) {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      setPan({ x: panStartRef.current.startX + dx, y: panStartRef.current.startY + dy });
      return;
    }
    if (!drawingRef.current || !lastPtRef.current) return;
    const pt = getCanvasPoint(e);
    applyStroke(lastPtRef.current, pt);
    lastPtRef.current = pt;
  };

  const handlePointerUp = () => {
    if (panningRef.current) {
      panningRef.current = false;
      return;
    }
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPtRef.current = null;
    pushHistory();
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    setZoom((z) => Math.max(0.5, Math.min(4, Math.round((z + delta) * 100) / 100)));
  };

  const handleSave = async () => {
    if (!workCanvasRef.current || !projectId) return;
    setSaving(true);
    setError('');
    try {
      const blob = await new Promise((resolve) =>
        workCanvasRef.current.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Failed to encode refined PNG.');

      const fd = new FormData();
      fd.append('image', blob, `refined_${projectId}.png`);
      const res = await fetch(`/api/projects/${projectId}/mask`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save refined mask.');
      onSaved?.(data.cutoutUrl);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Manual Mask Correction"
      data-testid="mask-refine-modal"
    >
      <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3 border-b border-gray-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-text-primary">
              Layer 3 — Manual Mask Correction
            </h2>
            <p className="text-xs text-text-secondary">
              Paint to restore subject details or remove background · Scroll to zoom · Hold Space or pick Pan to drag.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mask editor"
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-gray-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-5 py-2.5 border-b border-gray-200 bg-bg-subtle flex flex-wrap items-center justify-between gap-3">
          {/* Drawing & Pan Tools */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTool('restore')}
              data-testid="mask-brush-restore"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                tool === 'restore'
                  ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                  : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
              }`}
            >
              <Brush className="w-3.5 h-3.5" /> Restore
            </button>
            <button
              type="button"
              onClick={() => setTool('erase')}
              data-testid="mask-brush-erase"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                tool === 'erase'
                  ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                  : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" /> Remove
            </button>
            <button
              type="button"
              onClick={() => setTool('pan')}
              data-testid="mask-tool-pan"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                tool === 'pan'
                  ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                  : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
              }`}
            >
              <Hand className="w-3.5 h-3.5" /> Pan
            </button>

            <div className="flex items-center gap-2 pl-2 border-l border-gray-200">
              <label htmlFor="maskBrushSize" className="text-xs text-text-secondary">
                Brush
              </label>
              <input
                id="maskBrushSize"
                type="range"
                min={6}
                max={140}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-24 accent-[#0284C7]"
              />
              <span className="text-xs font-mono text-text-primary w-8">{brushSize}</span>
              <button
                type="button"
                onClick={() => setSoftBrush((v) => !v)}
                title="Toggle soft feathered edge vs hard brush"
                className={`px-2 py-1 rounded text-[11px] font-medium border ${
                  softBrush
                    ? 'bg-accent-soft text-accent border-accent'
                    : 'bg-white text-text-secondary border-gray-200'
                }`}
              >
                {softBrush ? 'Soft' : 'Hard'}
              </button>
            </div>
          </div>

          {/* Preview Modes + Zoom + Undo/Redo */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Preview Switcher */}
            <div className="inline-flex items-center rounded-lg border border-gray-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setPreviewMode('checker')}
                className={`px-2 py-1 rounded text-[11px] font-medium ${
                  previewMode === 'checker'
                    ? 'bg-[#0B0D12] text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Cutout
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode((m) => (m === 'ghost' ? 'checker' : 'ghost'))}
                data-testid="mask-toggle-original"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium ${
                  previewMode === 'ghost'
                    ? 'bg-accent text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Eye className="w-3 h-3" /> Ghost
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode((m) => (m === 'original' ? 'checker' : 'original'))}
                data-testid="mask-preview-original"
                className={`px-2 py-1 rounded text-[11px] font-medium ${
                  previewMode === 'original'
                    ? 'bg-accent text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Original
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="inline-flex items-center rounded-lg border border-gray-200 bg-white px-1 py-0.5">
              <button
                type="button"
                aria-label="Mask zoom out"
                data-testid="mask-zoom-out"
                onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
                className="p-1 text-text-secondary hover:text-text-primary"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span
                className="px-1.5 text-[11px] font-mono text-text-primary min-w-[42px] text-center"
                data-testid="mask-zoom-label"
              >
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Mask zoom in"
                data-testid="mask-zoom-in"
                onClick={() => setZoom((z) => Math.min(4, Math.round((z + 0.25) * 100) / 100))}
                className="p-1 text-text-secondary hover:text-text-primary"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Reset zoom and pan"
                data-testid="mask-reset-view"
                onClick={handleResetView}
                title="Fit view (100%)"
                className="p-1 text-text-secondary hover:text-text-primary border-l border-gray-200 ml-0.5 pl-1.5"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* History Controls */}
            <button
              type="button"
              disabled={!canUndo}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              data-testid="mask-undo-btn"
              className="p-1.5 rounded-lg border border-gray-200 bg-white text-text-primary disabled:opacity-35"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={handleRedo}
              title="Redo (Ctrl+Y)"
              data-testid="mask-redo-btn"
              className="p-1.5 rounded-lg border border-gray-200 bg-white text-text-primary disabled:opacity-35"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleResetEdits}
              title="Reset brush edits"
              className="p-1.5 rounded-lg border border-gray-200 bg-white text-text-secondary hover:text-text-primary"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Zoomable & Pannable Interactive Canvas Viewport */}
        <div
          ref={viewportRef}
          onWheel={handleWheel}
          className="flex-1 overflow-hidden p-4 bg-[#E5E8EE] flex items-center justify-center min-h-[380px] relative select-none"
        >
          {error ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs z-20">
              {error}
            </div>
          ) : null}

          <div
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
            className="relative rounded-xl overflow-hidden border border-gray-300 checkerboard shadow-md transition-transform duration-75"
          >
            {loadingImages ? (
              <div className="w-[520px] max-w-full h-[340px] flex items-center justify-center gap-2 text-xs text-text-secondary">
                <Loader2 className="w-5 h-5 animate-spin text-accent" /> Loading cutout canvas...
              </div>
            ) : null}
            <canvas
              ref={displayCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              data-testid="mask-refine-canvas"
              className={`block max-w-[78vw] max-h-[60vh] w-auto h-auto touch-none ${
                tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
              } ${loadingImages ? 'hidden' : ''}`}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-gray-200 bg-white flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-[11px] font-mono text-text-muted">
            {dimensions.w > 0 ? `${dimensions.w}×${dimensions.h}px PNG` : 'Preparing canvas...'} ·
            Zoom {Math.round(zoom * 100)}%
          </p>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={onClose} className="btn-outline !py-2 text-xs">
              Cancel
            </button>
            <button
              type="button"
              disabled={loadingImages || saving}
              onClick={handleSave}
              data-testid="mask-save-btn"
              className="btn-primary !py-2 text-xs"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              {saving ? 'Saving Transparent PNG...' : 'Save Corrected PNG'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
