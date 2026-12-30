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
 * Unified Non-Destructive Mask Editor supporting 3 modes:
 * - editKind='cutout': Restore Subject / Erase Background (saves transparent cutout PNG)
 * - editKind='glass':  Paint semi-transparent glass regions non-destructively (saves material mask PNG)
 * - editKind='chrome': Paint chrome/metal reflection regions non-destructively (saves material mask PNG)
 */
export default function MaskRefineModal({
  open,
  onClose,
  originalUrl,
  cutoutUrl,
  existingMaskUrl = '',
  backgroundPreviewUrl = '',
  projectId,
  editKind = 'cutout', // 'cutout' | 'glass' | 'chrome'
  onSaved,
  onMaterialMaskSaved,
}) {
  const displayCanvasRef = useRef(null);
  const workCanvasRef = useRef(null); // cutout RGBA OR 2-zone glass/chrome mask canvas
  const origCanvasRef = useRef(null); // aligned original image
  const cutBaseCanvasRef = useRef(null); // aligned cutout image (for glass/chrome preview)
  const bgPreviewImgRef = useRef(null); // optional showroom backdrop for live glass brush preview
  const historyRef = useRef([]);
  const historyIdxRef = useRef(-1);
  const drawingRef = useRef(false);
  const panningRef = useRef(false);
  const spaceHeldRef = useRef(false);
  const lastPtRef = useRef(null);
  const panStartRef = useRef({ clientX: 0, clientY: 0, startX: 0, startY: 0 });

  const [tool, setTool] = useState(editKind === 'cutout' ? 'restore' : 'paint');
  const [glassZone, setGlassZone] = useState('front'); // 'front' (lighter tint, R channel) | 'rear' (darker privacy, G channel)
  const [brushSize, setBrushSize] = useState(36);
  const [brushOpacity, setBrushOpacity] = useState(editKind === 'cutout' ? 100 : 65);
  const [edgeSoftness, setEdgeSoftness] = useState(55); // 0..100
  const [previewMode, setPreviewMode] = useState('checker'); // 'checker' | 'ghost' | 'original'
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [loadingImages, setLoadingImages] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [dimensions, setDimensions] = useState({ w: 0, h: 0 });

  const isMaterialMode = editKind === 'glass' || editKind === 'chrome';

  const syncHistoryFlags = () => {
    setCanUndo(historyIdxRef.current > 0);
    setCanRedo(historyIdxRef.current < historyRef.current.length - 1);
  };

  const renderDisplay = (mode = previewMode) => {
    const disp = displayCanvasRef.current;
    const work = workCanvasRef.current;
    const orig = origCanvasRef.current;
    const cutBase = cutBaseCanvasRef.current;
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

    if (!isMaterialMode) {
      ctx.drawImage(work, 0, 0, disp.width, disp.height);
      return;
    }

    // For Glass / Chrome non-destructive material mask mode:
    // Draw the product cutout, then visualize the painted mask live
    if (cutBase) {
      ctx.drawImage(cutBase, 0, 0, disp.width, disp.height);
    }

    if (editKind === 'glass') {
      // Show showroom background behind glass if available, else checkerboard
      const bgImg = bgPreviewImgRef.current;
      if (bgImg) {
        ctx.clearRect(0, 0, disp.width, disp.height);
        ctx.drawImage(bgImg, 0, 0, disp.width, disp.height);
      }

      // Draw cutout with live visual preview of the 2-zone glass mask:
      // Red channel (Front glass) shown in crisp cyan overlay; Green channel (Rear darker glass) shown in magenta overlay
      if (cutBase) {
        const tmp = document.createElement('canvas');
        tmp.width = disp.width;
        tmp.height = disp.height;
        const tctx = tmp.getContext('2d');
        tctx.drawImage(cutBase, 0, 0, disp.width, disp.height);
        tctx.globalCompositeOperation = 'destination-out';
        tctx.globalAlpha = bgImg ? 0.55 : 0.45;
        tctx.drawImage(work, 0, 0, disp.width, disp.height);
        ctx.drawImage(tmp, 0, 0);
      }

      // Color-coded zone tint overlay so user clearly sees Front (Cyan) vs Rear (Purple/Magenta) glass zones
      const wData = work.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, work.width, work.height);
      const ov = document.createElement('canvas');
      ov.width = work.width;
      ov.height = work.height;
      const octx = ov.getContext('2d');
      const oImg = octx.createImageData(work.width, work.height);
      for (let i = 0; i < wData.data.length; i += 4) {
        const a = wData.data[i + 3];
        if (a < 10) continue;
        const r = wData.data[i];
        const g = wData.data[i + 1];
        if (g > r) {
          // Rear privacy glass zone -> violet/magenta highlight
          oImg.data[i] = 192;
          oImg.data[i + 1] = 38;
          oImg.data[i + 2] = 211;
          oImg.data[i + 3] = Math.round(a * 0.42);
        } else {
          // Front glass zone -> sky cyan highlight
          oImg.data[i] = 14;
          oImg.data[i + 1] = 165;
          oImg.data[i + 2] = 233;
          oImg.data[i + 3] = Math.round(a * 0.38);
        }
      }
      octx.putImageData(oImg, 0, 0);
      ctx.drawImage(ov, 0, 0, disp.width, disp.height);
    } else {
      // Chrome reflection mask preview: soft sky-blue metallic overlay (original product remains opaque!)
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.drawImage(work, 0, 0, disp.width, disp.height);
      ctx.restore();
    }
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
    setTool(editKind === 'cutout' ? 'restore' : 'paint');
    setBrushOpacity(editKind === 'cutout' ? 100 : 65);

    const loadImg = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not load image for mask editor.'));
        img.src = src;
      });

    const loadImgOptional = (src) =>
      src
        ? loadImg(src).catch(() => null)
        : Promise.resolve(null);

    Promise.all([
      loadImg(originalUrl),
      loadImg(cutoutUrl),
      isMaterialMode ? loadImgOptional(existingMaskUrl) : Promise.resolve(null),
      editKind === 'glass' ? loadImgOptional(backgroundPreviewUrl) : Promise.resolve(null),
    ])
      .then(([origImg, cutImg, maskImg, bgPrevImg]) => {
        if (cancelled) return;
        bgPreviewImgRef.current = bgPrevImg || null;
        const maxSide = 2000;
        const scale = Math.min(1, maxSide / Math.max(cutImg.naturalWidth, cutImg.naturalHeight));
        const w = Math.max(64, Math.round(cutImg.naturalWidth * scale));
        const h = Math.max(64, Math.round(cutImg.naturalHeight * scale));
        setDimensions({ w, h });

        const cutBase = document.createElement('canvas');
        cutBase.width = w;
        cutBase.height = h;
        cutBase.getContext('2d', { willReadFrequently: true }).drawImage(cutImg, 0, 0, w, h);
        cutBaseCanvasRef.current = cutBase;

        const work = document.createElement('canvas');
        work.width = w;
        work.height = h;
        const wctx = work.getContext('2d', { willReadFrequently: true });
        if (!isMaterialMode) {
          wctx.drawImage(cutImg, 0, 0, w, h);
        } else if (maskImg) {
          // Pre-load the existing AI-generated or previously saved 2-zone glass/material mask!
          wctx.drawImage(maskImg, 0, 0, w, h);
        }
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
  }, [open, originalUrl, cutoutUrl, existingMaskUrl, backgroundPreviewUrl, editKind]);

  useEffect(() => {
    if (!loadingImages && open) {
      renderDisplay(previewMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewMode]);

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
      if (e.code === 'Space') spaceHeldRef.current = false;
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
    const opacity = Math.max(0.1, Math.min(1, brushOpacity / 100));
    const innerRatio = Math.max(0.05, 1 - (edgeSoftness / 100) * 0.9);

    const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const steps = Math.max(1, Math.ceil(dist / Math.max(2, radius * 0.25)));

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = p0.x + (p1.x - p0.x) * t;
      const cy = p0.y + (p1.y - p0.y) * t;

      ctx.save();
      if (tool === 'erase') {
        ctx.globalCompositeOperation = 'destination-out';
        if (edgeSoftness > 5) {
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
      } else if (isMaterialMode) {
        // Paint non-destructive 2-zone glass mask (R=255 Front Glass, G=255 Rear Glass) or chrome mask
        ctx.globalCompositeOperation = 'source-over';
        const rgb =
          editKind === 'glass'
            ? glassZone === 'rear'
              ? '0,255,0'
              : '255,0,0'
            : '56,189,248';
        const strokeAlpha = editKind === 'glass' ? opacity * 0.7 : opacity * 0.4;
        if (edgeSoftness > 5) {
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
        // Restore subject pixels from original image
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
      if (isMaterialMode) {
        // Preserve 2-zone RGBA channels for glass (R=front, G=rear, A=max) or clean white mask for chrome
        const w = workCanvasRef.current.width;
        const h = workCanvasRef.current.height;
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = w;
        exportCanvas.height = h;
        const srcData = workCanvasRef.current.getContext('2d').getImageData(0, 0, w, h);
        const outCtx = exportCanvas.getContext('2d');
        const outImg = outCtx.createImageData(w, h);
        for (let i = 0; i < srcData.data.length; i += 4) {
          const a = srcData.data[i + 3];
          if (editKind === 'glass') {
            const r = srcData.data[i];
            const g = srcData.data[i + 1];
            const isRear = g > r;
            outImg.data[i] = isRear ? 0 : Math.min(255, Math.round((r > 10 ? r : a) * (a / 255)));
            outImg.data[i + 1] = isRear ? Math.min(255, Math.round((g > 10 ? g : a) * (a / 255))) : 0;
            outImg.data[i + 2] = 0;
            outImg.data[i + 3] = Math.max(outImg.data[i], outImg.data[i + 1]);
          } else {
            outImg.data[i] = 255;
            outImg.data[i + 1] = 255;
            outImg.data[i + 2] = 255;
            outImg.data[i + 3] = Math.min(255, Math.round(a * 1.4));
          }
        }
        outCtx.putImageData(outImg, 0, 0);

        const blob = await new Promise((resolve) =>
          exportCanvas.toBlob((b) => resolve(b), 'image/png')
        );
        const fd = new FormData();
        fd.append('mask', blob, `material_${editKind}_${projectId}.png`);
        fd.append('mode', editKind);
        const res = await fetch(`/api/projects/${projectId}/material-mask`, {
          method: 'POST',
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not save mask.');
        onMaterialMaskSaved?.(
          editKind === 'glass' ? data.glassMaskUrl || data.materialMaskUrl : data.materialMaskUrl,
          editKind
        );
        onClose?.();
      } else {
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
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const titleText =
    editKind === 'glass'
      ? 'Glass Transparency Mask Editor'
      : editKind === 'chrome'
        ? 'Chrome Reflection Mask Editor'
        : 'Mask Editor — Refine Cutout';
  const subtitleText =
    editKind === 'glass'
      ? 'Paint areas of glass or bottles where the new background should show through. Non-destructive — original image stays intact.'
      : editKind === 'chrome'
        ? 'Paint reflective chrome or polished metal surfaces to blend subtle background reflections while preserving original highlights.'
        : 'Paint to restore product details or erase background edges · Scroll to zoom · Hold Space to pan.';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={titleText}
      data-testid="mask-refine-modal"
    >
      <div className="bg-white border border-gray-200 rounded-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3 border-b border-gray-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-text-primary">{titleText}</h2>
            <p className="text-xs text-text-secondary">{subtitleText}</p>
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
          <div className="flex flex-wrap items-center gap-2">
            {editKind === 'glass' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setTool('paint');
                    setGlassZone('front');
                  }}
                  data-testid="mask-brush-front-glass"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                    tool === 'paint' && glassZone === 'front'
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <Brush className="w-3.5 h-3.5" /> Front Glass
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTool('paint');
                    setGlassZone('rear');
                  }}
                  data-testid="mask-brush-rear-glass"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                    tool === 'paint' && glassZone === 'rear'
                      ? 'bg-fuchsia-600 text-white border-fuchsia-600'
                      : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <Brush className="w-3.5 h-3.5" /> Rear Glass (Darker)
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setTool(isMaterialMode ? 'paint' : 'restore')}
                data-testid="mask-brush-restore"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  tool === 'restore' || tool === 'paint'
                    ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                    : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                }`}
              >
                <Brush className="w-3.5 h-3.5" />
                {editKind === 'chrome' ? 'Paint Reflective' : 'Restore'}
              </button>
            )}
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
              <Eraser className="w-3.5 h-3.5" /> {editKind === 'glass' ? 'Erase (Keep Solid)' : isMaterialMode ? 'Erase Mask' : 'Remove'}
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

            <div className="flex flex-wrap items-center gap-3 pl-2 border-l border-gray-200">
              <label className="flex items-center gap-1.5 text-xs text-text-secondary">
                <span>Size</span>
                <input
                  type="range"
                  min={6}
                  max={140}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="w-20 accent-[#0284C7]"
                />
                <span className="font-mono text-text-primary w-7">{brushSize}</span>
              </label>

              <label className="flex items-center gap-1.5 text-xs text-text-secondary">
                <span>Opacity</span>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={brushOpacity}
                  onChange={(e) => setBrushOpacity(Number(e.target.value))}
                  className="w-20 accent-[#0284C7]"
                />
                <span className="font-mono text-text-primary w-8">{brushOpacity}%</span>
              </label>

              <label className="flex items-center gap-1.5 text-xs text-text-secondary">
                <span>Softness</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={edgeSoftness}
                  onChange={(e) => setEdgeSoftness(Number(e.target.value))}
                  className="w-20 accent-[#0284C7]"
                />
                <span className="font-mono text-text-primary w-8">{edgeSoftness}%</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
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
                Transparency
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
              title="Redo (Ctrl+Shift+Z)"
              data-testid="mask-redo-btn"
              className="p-1.5 rounded-lg border border-gray-200 bg-white text-text-primary disabled:opacity-35"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleResetEdits}
              title="Restore original mask"
              className="p-1.5 rounded-lg border border-gray-200 bg-white text-text-secondary hover:text-text-primary"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Zoomable & Pannable Canvas Viewport */}
        <div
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
                <Loader2 className="w-5 h-5 animate-spin text-accent" /> Loading canvas...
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
            {dimensions.w > 0 ? `${dimensions.w}×${dimensions.h}px` : 'Preparing...'} · Zoom{' '}
            {Math.round(zoom * 100)}% · Shortcuts: [ / ] Brush Size · Ctrl+Z Undo · Space Pan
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
              {saving
                ? 'Saving...'
                : isMaterialMode
                  ? 'Apply Non-Destructive Mask'
                  : 'Save Corrected PNG'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
