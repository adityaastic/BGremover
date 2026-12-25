'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Upload,
  ImagePlus,
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  SplitSquareHorizontal,
  Car,
  Bike,
  Download,
  Save,
  CheckCircle2,
  Loader2,
  MoveHorizontal,
  Lock,
  ArrowLeft,
} from 'lucide-react';
import { BUILTIN_BACKGROUNDS, getBuiltinBackgroundById } from '@/lib/backgrounds';
import { useToast } from './ToastProvider';

export default function ImageEditorClient({ initialUser, initialProject = null, defaultVehicle = 'car' }) {
  const router = useRouter();
  const { toast } = useToast();

  const vehicleInputRef = useRef(null);
  const bgInputRef = useRef(null);
  const canvasRef = useRef(null);

  const [usage, setUsage] = useState(initialUser.usage);
  const [project, setProject] = useState(initialProject);
  const [projectName, setProjectName] = useState(initialProject?.name || 'Untitled Vehicle');
  const [vehicleType, setVehicleType] = useState(initialProject?.vehicleType || defaultVehicle);

  const [bgType, setBgType] = useState(initialProject?.backgroundType || 'transparent');
  const [bgId, setBgId] = useState(initialProject?.backgroundId || '');
  const [customBgUrl, setCustomBgUrl] = useState(initialProject?.customBackgroundUrl || '');

  const [transform, setTransform] = useState(
    initialProject?.transform || { x: 0, y: 0, scale: 0.85 }
  );
  const [zoom, setZoom] = useState(1);
  const [compareMode, setCompareMode] = useState(false);
  const [comparePercent, setComparePercent] = useState(50);
  const [format, setFormat] = useState('jpeg');

  const [processing, setProcessing] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [draggingVehicle, setDraggingVehicle] = useState(false);
  const dragStartRef = useRef({ clientX: 0, clientY: 0, startX: 0, startY: 0 });

  const activePreset = bgType === 'preset' ? getBuiltinBackgroundById(bgId) : null;
  const activeBgUrl =
    bgType === 'preset' ? activePreset?.url || '' : bgType === 'custom' ? customBgUrl : '';

  const hasImage = Boolean(project?.cutoutUrl);
  const isUnlimited = Boolean(usage?.isUnlimited);
  const isFreeLockedHd =
    !isUnlimited && (project ? Boolean(project.isFreeQuota) : usage.remainingFreeImages > 0);

  // 1. Upload & run real local AI background removal
  const handleVehicleUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessing(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('vehicleType', vehicleType);
      if (project?.id) fd.append('projectId', project.id);
      if (projectName && projectName !== 'Untitled Vehicle') {
        fd.append('projectName', projectName);
      }

      const res = await fetch('/api/remove-bg', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Background removal failed.');

      setProject(data.project);
      setProjectName(data.project.name);
      setVehicleType(data.project.vehicleType);
      setBgType('transparent');
      setBgId('');
      setTransform(data.project.transform || { x: 0, y: 0, scale: 0.85 });
      setCompareMode(false);
      setZoom(1);

      if (data.usage) setUsage(data.usage);

      toast({
        title: 'Background removed with local AI',
        description: `Completed in ${(data.ai.processingMs / 1000).toFixed(1)}s (${data.ai.width}×${data.ai.height})`,
      });

      if (!initialProject?.id && data.project?.id) {
        router.replace(`/editor/${data.project.id}`);
      }
    } catch (err) {
      toast({ title: 'Processing error', description: err.message, variant: 'error' });
    } finally {
      setProcessing(false);
    }
  };

  // 2. Upload custom background
  const handleCustomBgUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingBg(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      if (project?.id) fd.append('projectId', project.id);

      const res = await fetch('/api/backgrounds/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Background upload failed.');

      setCustomBgUrl(data.background.url);
      setBgType('custom');
      setBgId('');
      toast({ title: 'Custom background applied' });
    } catch (err) {
      toast({ title: 'Upload failed', description: err.message, variant: 'error' });
    } finally {
      setUploadingBg(false);
    }
  };

  // 3. Save project or move to completed
  const handleSaveProject = async (nextStatus) => {
    if (!project?.id) {
      toast({ title: 'Upload a vehicle image first', variant: 'error' });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: projectName.trim() || project.name,
          vehicleType,
          backgroundType: bgType,
          backgroundId: bgId,
          customBackgroundUrl: customBgUrl,
          transform,
          ...(nextStatus ? { status: nextStatus } : {}),
          renderFinal: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save project.');
      setProject(data.project);
      toast({
        title:
          nextStatus === 'completed'
            ? 'Saved to Completed Projects'
            : 'Project saved',
      });
    } catch (err) {
      toast({ title: 'Save failed', description: err.message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  // 4. Download final composited image (500 KB or HD)
  const handleDownload = async (quality) => {
    if (!project?.id || !hasImage) {
      toast({ title: 'Upload and process an image first', variant: 'error' });
      return;
    }
    setDownloading(quality);
    try {
      const res = await fetch(`/api/projects/${project.id}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          backgroundType: bgType,
          backgroundId: bgId,
          customBackgroundUrl: customBgUrl,
          transform,
          quality,
          format: bgType === 'transparent' ? 'png' : format,
          saveFinal: true,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Download failed.');
      }

      const blob = await res.blob();
      const kb = Math.round(blob.size / 1024);
      const ext = bgType === 'transparent' || (quality === 'hd' && format === 'png') ? 'png' : 'jpg';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(projectName || 'tsw-auto-ai-vehicle')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 48)}_${quality}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast({
        title: `Downloaded ${quality.toUpperCase()} (${kb} KB)`,
      });
    } catch (err) {
      toast({ title: 'Download restricted', description: err.message, variant: 'error' });
    } finally {
      setDownloading('');
    }
  };

  // Drag vehicle directly on canvas
  const onVehiclePointerDown = (e) => {
    if (compareMode || !hasImage) return;
    e.preventDefault();
    setDraggingVehicle(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startX: transform.x,
      startY: transform.y,
    };
  };

  const onVehiclePointerMove = (e) => {
    if (!draggingVehicle || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = (e.clientX - dragStartRef.current.clientX) / rect.width;
    const dy = (e.clientY - dragStartRef.current.clientY) / rect.height;
    setTransform((prev) => ({
      ...prev,
      x: Math.max(-0.5, Math.min(0.5, Math.round((dragStartRef.current.startX + dx) * 100) / 100)),
      y: Math.max(-0.5, Math.min(0.5, Math.round((dragStartRef.current.startY + dy) * 100) / 100)),
    }));
  };

  const onVehiclePointerUp = () => {
    setDraggingVehicle(false);
  };

  const handleReset = () => {
    setTransform({ x: 0, y: 0, scale: 0.85 });
    setZoom(1);
    setCompareMode(false);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col bg-bg">
      {/* Hidden file inputs */}
      <input
        ref={vehicleInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleVehicleUpload}
        className="hidden"
        data-testid="editor-vehicle-input"
      />
      <input
        ref={bgInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleCustomBgUpload}
        className="hidden"
        data-testid="editor-bg-input"
      />

      {/* Compact Top Project Bar */}
      <div className="border-b border-white/[0.07] bg-bg-card/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/projects"
            className="p-1.5 rounded-lg text-text-secondary hover:text-white hover:bg-white/[0.06]"
            title="Back to My Projects"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <input
            type="text"
            aria-label="Project name"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="bg-transparent border border-transparent hover:border-white/10 focus:border-accent rounded-md px-2 py-1 text-sm font-display font-semibold text-white outline-none w-48 sm:w-64 truncate"
          />
          {project?.status ? (
            <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-white/[0.06] text-text-secondary">
              {project.status}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!hasImage || saving}
            onClick={() => handleSaveProject()}
            className="btn-outline !py-1.5 !px-3 text-xs"
            data-testid="editor-save-btn"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save
          </button>
          <button
            type="button"
            disabled={!hasImage || saving}
            onClick={() => handleSaveProject('completed')}
            className="btn-primary !py-1.5 !px-3 text-xs"
            data-testid="editor-complete-btn"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Move to Completed
          </button>
        </div>
      </div>

      {/* Main 3-Column Editor Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT SIDEBAR: Upload + Background Gallery + Custom BG + Transparent */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-white/[0.07] bg-bg-card/40 p-4 space-y-5 overflow-y-auto">
          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
              Vehicle Image
            </p>
            <button
              type="button"
              disabled={processing}
              onClick={() => vehicleInputRef.current?.click()}
              className="btn-primary w-full !py-2.5 text-xs"
              data-testid="editor-upload-vehicle-btn"
            >
              {processing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {processing ? 'Processing Local AI...' : hasImage ? 'Upload New Image' : 'Upload Car / Bike'}
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
              Cutout Mode
            </p>
            <button
              type="button"
              onClick={() => {
                setBgType('transparent');
                setBgId('');
              }}
              data-testid="bg-transparent-btn"
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium border transition-colors ${
                bgType === 'transparent'
                  ? 'border-accent bg-accent/10 text-white'
                  : 'border-white/[0.08] bg-bg-surface text-text-secondary hover:text-white'
              }`}
            >
              <span className="w-5 h-5 rounded checkerboard border border-white/15 shrink-0" />
              <span>Transparent PNG (No Background)</span>
            </button>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                Studio Backgrounds
              </p>
              <Layers className="w-3.5 h-3.5 text-text-muted" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {BUILTIN_BACKGROUNDS.map((bg) => {
                const selected = bgType === 'preset' && bgId === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    data-testid={`bg-preset-${bg.id}`}
                    onClick={() => {
                      setBgType('preset');
                      setBgId(bg.id);
                    }}
                    className={`text-left rounded-lg overflow-hidden border transition-colors ${
                      selected
                        ? 'border-accent ring-1 ring-accent'
                        : 'border-white/[0.08] hover:border-white/25'
                    }`}
                  >
                    <div className="aspect-[16/10] bg-bg-surface overflow-hidden">
                      <img
                        src={bg.url}
                        alt={bg.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="px-2 py-1.5 text-[11px] text-text-secondary truncate bg-bg-card">
                      {bg.name}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/[0.07]">
            <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
              Custom Background
            </p>
            <button
              type="button"
              disabled={uploadingBg}
              onClick={() => bgInputRef.current?.click()}
              className="btn-outline w-full !py-2 text-xs"
              data-testid="editor-upload-bg-btn"
            >
              {uploadingBg ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImagePlus className="w-3.5 h-3.5" />
              )}
              {uploadingBg ? 'Uploading...' : 'Upload Own Background'}
            </button>
            {customBgUrl ? (
              <button
                type="button"
                onClick={() => {
                  setBgType('custom');
                  setBgId('');
                }}
                className={`w-full rounded-lg overflow-hidden border ${
                  bgType === 'custom' ? 'border-accent' : 'border-white/[0.08]'
                }`}
              >
                <img
                  src={customBgUrl}
                  alt="Custom background"
                  className="w-full h-16 object-cover"
                />
              </button>
            ) : null}
          </div>
        </aside>

        {/* CENTER: Large Image Preview + Checkerboard + Before/After Slider + Zoom + Reset */}
        <section className="lg:col-span-6 flex flex-col justify-between p-4 sm:p-6 gap-4 bg-[#07090D]">
          {/* Preview Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-bg-card border border-white/[0.08]">
              <button
                type="button"
                disabled={!hasImage}
                onClick={() => setCompareMode((v) => !v)}
                data-testid="editor-compare-toggle"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  compareMode
                    ? 'bg-accent text-[#06090F] font-semibold'
                    : 'text-text-secondary hover:text-white disabled:opacity-40'
                }`}
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5" />
                Before / After
              </button>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-bg-card border border-white/[0.08]">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100))}
                className="p-1.5 rounded text-text-secondary hover:text-white"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-mono text-text-secondary" data-testid="editor-zoom-label">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.15) * 100) / 100))}
                className="p-1.5 rounded text-text-secondary hover:text-white"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <div className="w-px h-4 bg-white/10 mx-1" />
              <button
                type="button"
                onClick={handleReset}
                data-testid="editor-reset-btn"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-text-secondary hover:text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Main Canvas Stage */}
          <div className="flex-1 flex items-center justify-center overflow-hidden min-h-[360px] sm:min-h-[460px]">
            {!hasImage ? (
              <div className="w-full max-w-lg studio-panel p-10 text-center space-y-4">
                <div className="w-12 h-12 mx-auto rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-accent">
                  {processing ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Upload className="w-6 h-6" />
                  )}
                </div>
                <div className="space-y-1">
                  <h2 className="font-display font-semibold text-lg text-white">
                    {processing ? 'Removing background locally...' : 'Upload a Car or Bike Photo'}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    {processing
                      ? 'Running local neural segmentation on server CPU to generate a transparent PNG.'
                      : 'JPG, PNG, or WEBP up to 15 MB. Background will be removed automatically.'}
                  </p>
                </div>
                {!processing ? (
                  <button
                    type="button"
                    onClick={() => vehicleInputRef.current?.click()}
                    className="btn-primary"
                  >
                    <Upload className="w-4 h-4" /> Select Vehicle Image
                  </button>
                ) : null}
              </div>
            ) : (
              <div
                ref={canvasRef}
                data-testid="editor-canvas"
                className="relative w-full max-w-4xl aspect-[16/10] rounded-xl overflow-hidden border border-white/[0.1] checkerboard select-none"
              >
                {/* Zoomable Composite Stage */}
                <div
                  className="absolute inset-0 transition-transform duration-75"
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                >
                  {/* Selected Background Layer */}
                  {activeBgUrl ? (
                    <img
                      src={activeBgUrl}
                      alt="Selected background"
                      draggable={false}
                      data-testid="editor-bg-layer"
                      className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                    />
                  ) : null}

                  {/* Transparent Vehicle Cutout Layer (aspect ratio strictly preserved, draggable) */}
                  <div
                    onPointerDown={onVehiclePointerDown}
                    onPointerMove={onVehiclePointerMove}
                    onPointerUp={onVehiclePointerUp}
                    onPointerCancel={onVehiclePointerUp}
                    className={`absolute inset-0 flex items-center justify-center ${
                      compareMode ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'
                    }`}
                  >
                    <img
                      src={project.cutoutUrl}
                      alt={projectName}
                      draggable={false}
                      data-testid="editor-cutout-img"
                      className="max-w-full max-h-full object-contain pointer-events-none"
                      style={{
                        transform: `translate(${transform.x * 100}%, ${transform.y * 100}%) scale(${transform.scale})`,
                      }}
                    />
                  </div>

                  {/* Before / After Original Overlay */}
                  {compareMode && project.originalUrl ? (
                    <>
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{ clipPath: `inset(0 ${100 - comparePercent}% 0 0)` }}
                      >
                        <img
                          src={project.originalUrl}
                          alt="Original vehicle"
                          draggable={false}
                          className="w-full h-full object-contain bg-[#090B10]"
                        />
                      </div>
                      <div
                        className="absolute top-0 bottom-0 z-20 w-[2px] bg-white pointer-events-none"
                        style={{ left: `${comparePercent}%` }}
                      >
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white text-[#06090F] flex items-center justify-center shadow-lg">
                          <MoveHorizontal className="w-4 h-4" />
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={comparePercent}
                        aria-label="Before and after slider"
                        data-testid="editor-compare-slider"
                        onChange={(e) => setComparePercent(Number(e.target.value))}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-30"
                      />
                    </>
                  ) : null}
                </div>

                {/* Processing overlay */}
                {processing ? (
                  <div className="absolute inset-0 bg-bg/80 backdrop-blur-sm z-40 flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-7 h-7 text-accent animate-spin" />
                    <p className="text-xs font-mono text-white">Running Local AI Model...</p>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {hasImage ? (
            <p className="text-center text-[11px] font-mono text-text-muted">
              Drag vehicle to reposition · {project.width}×{project.height}px · Model: {project.modelUsed || 'Local ONNX'}
            </p>
          ) : null}
        </section>

        {/* RIGHT SIDEBAR: Vehicle Type + Background Summary + Position/Scale + Download */}
        <aside className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-white/[0.07] bg-bg-card/40 p-4 space-y-5 overflow-y-auto">
          {/* Vehicle Type */}
          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
              Vehicle Type
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVehicleType('car')}
                data-testid="editor-type-car"
                className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-medium border ${
                  vehicleType === 'car'
                    ? 'border-accent bg-accent/10 text-white'
                    : 'border-white/[0.08] bg-bg-surface text-text-secondary hover:text-white'
                }`}
              >
                <Car className="w-3.5 h-3.5" /> Car
              </button>
              <button
                type="button"
                onClick={() => setVehicleType('bike')}
                data-testid="editor-type-bike"
                className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-medium border ${
                  vehicleType === 'bike'
                    ? 'border-accent bg-accent/10 text-white'
                    : 'border-white/[0.08] bg-bg-surface text-text-secondary hover:text-white'
                }`}
              >
                <Bike className="w-3.5 h-3.5" /> Bike
              </button>
            </div>
          </div>

          {/* Active Background Summary */}
          <div className="space-y-1.5 pt-3 border-t border-white/[0.07]">
            <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
              Active Background
            </p>
            <p className="text-xs text-white font-medium" data-testid="editor-active-bg-label">
              {bgType === 'transparent'
                ? 'Transparent PNG'
                : bgType === 'preset'
                  ? activePreset?.name || 'Studio Backdrop'
                  : 'Custom Uploaded Background'}
            </p>
          </div>

          {/* Position & Scale (No Distortion) */}
          <div className="space-y-3 pt-3 border-t border-white/[0.07]">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                Position & Scale
              </p>
              <button
                type="button"
                onClick={() => setTransform({ x: 0, y: 0, scale: 0.85 })}
                className="text-[11px] text-accent hover:underline"
              >
                Center
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>Scale</span>
                <span className="font-mono">{Math.round(transform.scale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1.4}
                step={0.05}
                value={transform.scale}
                onChange={(e) =>
                  setTransform((prev) => ({ ...prev, scale: Number(e.target.value) }))
                }
                data-testid="editor-scale-slider"
                className="w-full accent-[#1EA7FF]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>Horizontal (X)</span>
                <span className="font-mono">{Math.round(transform.x * 100)}%</span>
              </div>
              <input
                type="range"
                min={-0.4}
                max={0.4}
                step={0.02}
                value={transform.x}
                onChange={(e) => setTransform((prev) => ({ ...prev, x: Number(e.target.value) }))}
                className="w-full accent-[#1EA7FF]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>Vertical (Y)</span>
                <span className="font-mono">{Math.round(transform.y * 100)}%</span>
              </div>
              <input
                type="range"
                min={-0.4}
                max={0.4}
                step={0.02}
                value={transform.y}
                onChange={(e) => setTransform((prev) => ({ ...prev, y: Number(e.target.value) }))}
                className="w-full accent-[#1EA7FF]"
              />
            </div>
          </div>

          {/* Usage & Download Entitlement */}
          <div className="space-y-3 pt-3 border-t border-white/[0.07]">
            <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
              Download Options
            </p>

            {bgType !== 'transparent' ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormat('jpeg')}
                  className={`py-1.5 rounded-lg text-xs font-mono border ${
                    format === 'jpeg'
                      ? 'border-accent bg-accent/10 text-white'
                      : 'border-white/[0.08] text-text-secondary'
                  }`}
                >
                  JPG
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('png')}
                  className={`py-1.5 rounded-lg text-xs font-mono border ${
                    format === 'png'
                      ? 'border-accent bg-accent/10 text-white'
                      : 'border-white/[0.08] text-text-secondary'
                  }`}
                >
                  PNG
                </button>
              </div>
            ) : null}

            <button
              type="button"
              disabled={!hasImage || Boolean(downloading)}
              onClick={() => handleDownload('500kb')}
              data-testid="download-500kb-btn"
              className="btn-primary w-full !py-2.5 text-xs"
            >
              {downloading === '500kb' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {downloading === '500kb' ? 'Exporting...' : 'Download (Max 500 KB)'}
            </button>

            <button
              type="button"
              disabled={!hasImage || isFreeLockedHd || Boolean(downloading)}
              onClick={() => handleDownload('hd')}
              data-testid="download-hd-btn"
              className="btn-outline w-full !py-2.5 text-xs"
            >
              {downloading === 'hd' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isFreeLockedHd ? (
                <Lock className="w-3.5 h-3.5 text-text-muted" />
              ) : (
                <Download className="w-4 h-4 text-accent" />
              )}
              {isFreeLockedHd
                ? 'HD Export (Unlocked at $0.29/img)'
                : downloading === 'hd'
                  ? 'Exporting HD...'
                  : 'Download Full HD'}
            </button>

            <div className="p-3 rounded-lg bg-bg-surface border border-white/[0.06] space-y-1 text-[11px]">
              <div className="flex justify-between text-text-secondary">
                <span>Free Remaining</span>
                <span className="font-mono text-white" data-testid="editor-free-remaining">
                  {isUnlimited ? 'Unlimited' : `${usage.remainingFreeImages} / ${usage.freeLimit}`}
                </span>
              </div>
              <div className="flex justify-between text-text-secondary">
                <span>Processed Total</span>
                <span className="font-mono text-white" data-testid="editor-total-processed">
                  {usage.totalImagesProcessed}
                </span>
              </div>
              <div className="flex justify-between text-text-secondary">
                <span>{isUnlimited ? 'Account Plan' : 'Tracked ($0.29/img)'}</span>
                <span className="font-mono text-accent" data-testid="editor-billable-usd">
                  {isUnlimited ? 'Unlimited Free' : `$${usage.billableAmountUsd}`}
                </span>
              </div>
              <p className="text-[10px] text-text-muted pt-1">
                {isUnlimited
                  ? 'Owner Unlimited Free access — unlimited processing & Full HD exports enabled.'
                  : isFreeLockedHd
                    ? 'This image uses a free slot (max 500 KB download).'
                    : 'Billable image ($0.29 tracked — payment disabled during preview). Full HD unlocked.'}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
