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
  Brush,
  AlertTriangle,
  FlipHorizontal2,
  Sun,
  Sparkles,
  BadgeCheck,
} from 'lucide-react';
import {
  BUILTIN_BACKGROUNDS,
  BACKGROUND_CATEGORIES,
  getBuiltinBackgroundById,
} from '@/lib/backgrounds';
import MaskRefineModal from './MaskRefineModal';
import { useToast } from './ToastProvider';

export default function ImageEditorClient({
  initialUser,
  initialProject = null,
  defaultVehicle = 'car',
}) {
  const router = useRouter();
  const { toast } = useToast();

  const vehicleInputRef = useRef(null);
  const bgInputRef = useRef(null);
  const logoInputRef = useRef(null);
  const canvasRef = useRef(null);

  const [usage, setUsage] = useState(initialUser.usage);
  const [project, setProject] = useState(initialProject);
  const [projectName, setProjectName] = useState(initialProject?.name || 'Untitled Vehicle');
  const [vehicleType, setVehicleType] = useState(initialProject?.vehicleType || defaultVehicle);

  const [bgType, setBgType] = useState(initialProject?.backgroundType || 'transparent');
  const [bgId, setBgId] = useState(initialProject?.backgroundId || '');
  const [bgCategory, setBgCategory] = useState('All');
  const [customBgUrl, setCustomBgUrl] = useState(initialProject?.customBackgroundUrl || '');

  const [transform, setTransform] = useState({
    x: initialProject?.transform?.x ?? 0,
    y: initialProject?.transform?.y ?? 0,
    scale: initialProject?.transform?.scale ?? 0.85,
    flipX: Boolean(initialProject?.transform?.flipX),
  });
  const [realism, setRealism] = useState({
    shadowIntensity: initialProject?.realism?.shadowIntensity ?? 75,
    reflectionIntensity: initialProject?.realism?.reflectionIntensity ?? 35,
    matchLighting: initialProject?.realism?.matchLighting !== false,
  });
  const defaultBrand = initialProject?.branding?.enabled
    ? initialProject.branding
    : initialUser?.branding || {
        enabled: false,
        logoUrl: '',
        logoPosition: 'top-left',
        logoScale: 18,
        logoOpacity: 95,
        bannerEnabled: false,
        dealershipName: initialUser?.company || '',
        website: '',
        phone: initialUser?.phone || '',
        accentColor: '#0F172A',
      };
  const [branding, setBranding] = useState(defaultBrand);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingBrandKit, setSavingBrandKit] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [compareMode, setCompareMode] = useState(false);
  const [comparePercent, setComparePercent] = useState(50);
  const [format, setFormat] = useState('jpeg');
  const [dragActive, setDragActive] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [progressInfo, setProgressInfo] = useState({ percent: 0, detail: '' });
  const [aiMeta, setAiMeta] = useState(null);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [maskModalOpen, setMaskModalOpen] = useState(false);
  const [aiWarning, setAiWarning] = useState('');
  const [draggingVehicle, setDraggingVehicle] = useState(false);
  const dragStartRef = useRef({ clientX: 0, clientY: 0, startX: 0, startY: 0 });

  const activePreset = bgType === 'preset' ? getBuiltinBackgroundById(bgId) : null;
  const activeBgUrl =
    bgType === 'preset' ? activePreset?.url || '' : bgType === 'custom' ? customBgUrl : '';

  const hasImage = Boolean(project?.cutoutUrl);
  const isUnlimited = Boolean(usage?.isUnlimited);
  const isFreeLockedHd =
    !isUnlimited && (project ? Boolean(project.isFreeQuota) : usage.remainingFreeImages > 0);

  // 1. Upload & run real three-layer local AI background removal with live worker progress
  const processVehicleFile = async (file) => {
    if (!file) return;
    const jobId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    setProcessing(true);
    setProgressInfo({ percent: 6, detail: 'Uploading & validating image...' });

    const pollTimer = setInterval(async () => {
      try {
        const pr = await fetch(`/api/remove-bg/progress?jobId=${encodeURIComponent(jobId)}`, {
          cache: 'no-store',
        });
        if (!pr.ok) return;
        const pdata = await pr.json();
        if (pdata?.progress) {
          setProgressInfo({
            percent: Number(pdata.progress.percent || 10),
            detail: pdata.progress.detail || 'Running three-layer AI pipeline...',
          });
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 350);

    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('vehicleType', vehicleType);
      fd.append('jobId', jobId);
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
      setAiMeta(data.ai || null);
      setAiWarning(
        data.ai?.lowConfidence
          ? data.ai.warning || 'Some edges had low confidence — optional Refine Mask is available.'
          : ''
      );

      if (data.usage) setUsage(data.usage);

      const l2Label = data.ai?.layer2?.alphaMattingApplied
        ? 'RGB Alpha Matting'
        : 'Hard-Edge Refinement';
      toast({
        title: 'Background removed with local AI',
        description: `${l2Label} · ${(data.ai.processingMs / 1000).toFixed(1)}s (${data.ai.width}×${data.ai.height})`,
      });

      if (!initialProject?.id && data.project?.id) {
        router.replace(`/editor/${data.project.id}`);
      }
    } catch (err) {
      toast({ title: 'Processing error', description: err.message, variant: 'error' });
    } finally {
      clearInterval(pollTimer);
      setProcessing(false);
      setProgressInfo({ percent: 0, detail: '' });
    }
  };

  const handleVehicleUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) processVehicleFile(file);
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

  // 2B. Upload custom dealership logo & save Brand Kit
  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await fetch('/api/branding/logo', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Logo upload failed.');
      setBranding((prev) => ({ ...prev, enabled: true, logoUrl: data.logoUrl }));
      toast({ title: 'Dealership logo uploaded' });
    } catch (err) {
      toast({ title: 'Logo upload failed', description: err.message, variant: 'error' });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveBrandKit = async () => {
    setSavingBrandKit(true);
    try {
      const res = await fetch('/api/branding', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branding }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save brand kit.');
      setBranding(data.branding);
      toast({ title: 'Brand Kit saved', description: 'Will apply by default across Editor & Bulk Studio.' });
    } catch (err) {
      toast({ title: 'Brand Kit error', description: err.message, variant: 'error' });
    } finally {
      setSavingBrandKit(false);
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
          realism,
          branding,
          ...(nextStatus ? { status: nextStatus } : {}),
          renderFinal: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save project.');
      setProject(data.project);
      toast({
        title: nextStatus === 'completed' ? 'Saved to Completed Projects' : 'Project saved',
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
          realism,
          branding,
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
      const ext =
        bgType === 'transparent' || (quality === 'hd' && format === 'png') ? 'png' : 'jpg';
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

      toast({ title: `Downloaded ${quality.toUpperCase()} (${kb} KB)` });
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

  const onVehiclePointerUp = () => setDraggingVehicle(false);

  const handleReset = () => {
    setTransform({ x: 0, y: 0, scale: 0.85 });
    setZoom(1);
    setCompareMode(false);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col bg-bg-subtle">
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
      <input
        ref={logoInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        onChange={handleLogoUpload}
        className="hidden"
        data-testid="editor-logo-input"
      />

      {/* Compact Top Project Bar */}
      <div className="border-b border-gray-200 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/projects"
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-gray-100"
            title="Back to My Projects"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <input
            type="text"
            aria-label="Project name"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="bg-transparent border border-transparent hover:border-gray-200 focus:border-accent rounded-md px-2 py-1 text-sm font-display font-semibold text-text-primary outline-none w-48 sm:w-64 truncate"
          />
          {project?.status ? (
            <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-gray-100 text-text-secondary border border-gray-200">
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
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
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
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-gray-200 bg-white p-4 space-y-5 overflow-y-auto">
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
              {processing
                ? 'Processing Local AI...'
                : hasImage
                  ? 'Upload New Image'
                  : 'Upload Car / Bike'}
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
                  ? 'border-accent bg-accent-soft text-text-primary font-semibold'
                  : 'border-gray-200 bg-white text-text-secondary hover:border-gray-400 hover:text-text-primary'
              }`}
            >
              <span className="w-5 h-5 rounded checkerboard border border-gray-300 shrink-0" />
              <span>Transparent PNG (No Background)</span>
            </button>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                Background Gallery ({BUILTIN_BACKGROUNDS.length})
              </p>
              <Layers className="w-3.5 h-3.5 text-text-muted" />
            </div>

            <div className="flex flex-wrap gap-1">
              {BACKGROUND_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBgCategory(cat)}
                  className={`px-2 py-1 rounded-md text-[10px] font-medium border transition-colors ${
                    bgCategory === cat
                      ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                      : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
              {BUILTIN_BACKGROUNDS.filter(
                (bg) => bgCategory === 'All' || bg.category === bgCategory
              ).map((bg) => {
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
                        : 'border-gray-200 hover:border-gray-400'
                    }`}
                  >
                    <div className="aspect-[16/10] bg-gray-100 overflow-hidden">
                      <img
                        src={bg.url}
                        alt={bg.name}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="px-2 py-1.5 text-[11px] font-medium text-text-primary truncate bg-white">
                      {bg.name}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-gray-200">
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
                  bgType === 'custom' ? 'border-accent ring-1 ring-accent' : 'border-gray-200'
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
        <section className="lg:col-span-6 flex flex-col justify-between p-4 sm:p-6 gap-4 bg-[#EEF0F4]">
          {/* Preview Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-gray-200">
              <button
                type="button"
                disabled={!hasImage}
                onClick={() => setCompareMode((v) => !v)}
                data-testid="editor-compare-toggle"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  compareMode
                    ? 'bg-[#0B0D12] text-white'
                    : 'text-text-secondary hover:text-text-primary disabled:opacity-40'
                }`}
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5" />
                Before / After
              </button>
              <button
                type="button"
                disabled={!hasImage || !project?.id}
                onClick={() => setMaskModalOpen(true)}
                data-testid="editor-refine-mask-btn"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-gray-100 disabled:opacity-40 transition-colors"
              >
                <Brush className="w-3.5 h-3.5" />
                Refine Mask
              </button>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-gray-200">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100))}
                className="p-1.5 rounded text-text-secondary hover:text-text-primary"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span
                className="px-2 text-xs font-mono text-text-primary"
                data-testid="editor-zoom-label"
              >
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.15) * 100) / 100))}
                className="p-1.5 rounded text-text-secondary hover:text-text-primary"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <div className="w-px h-4 bg-gray-200 mx-1" />
              <button
                type="button"
                onClick={handleReset}
                data-testid="editor-reset-btn"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-text-secondary hover:text-text-primary"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>

          {aiWarning ? (
            <div className="px-3.5 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                {aiWarning}
              </span>
              <button
                type="button"
                onClick={() => setMaskModalOpen(true)}
                className="font-semibold underline shrink-0"
              >
                Open Refine Mask
              </button>
            </div>
          ) : null}

          {/* Main Canvas Stage */}
          <div className="flex-1 flex items-center justify-center overflow-hidden min-h-[360px] sm:min-h-[470px]">
            {!hasImage ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  if (!processing && e.dataTransfer?.files?.[0]) {
                    processVehicleFile(e.dataTransfer.files[0]);
                  }
                }}
                onClick={() => !processing && vehicleInputRef.current?.click()}
                className={`w-full max-w-lg studio-panel p-12 text-center space-y-4 border-2 border-dashed cursor-pointer transition-colors ${
                  dragActive ? 'border-accent bg-accent-soft' : 'border-gray-300 hover:border-gray-400'
                }`}
              >
                <div className="w-12 h-12 mx-auto rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-accent">
                  {processing ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Upload className="w-6 h-6" />
                  )}
                </div>
                <div className="space-y-1">
                  <h2 className="font-display font-semibold text-lg text-text-primary">
                    {processing
                      ? `Three-Layer AI Pipeline (${progressInfo.percent || 10}%)`
                      : 'Drop a Car or Bike Photo'}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    {processing
                      ? progressInfo.detail || 'Running local BiRefNet segmentation and adaptive edge refinement.'
                      : 'JPG, PNG, or WEBP up to 25 MB. Click or drag and drop to start.'}
                  </p>
                </div>
                {processing ? (
                  <div className="max-w-xs mx-auto pt-1">
                    <div className="h-2 rounded-full bg-gray-200 overflow-hidden">
                      <div
                        className="h-full bg-accent transition-all duration-300"
                        style={{ width: `${Math.max(6, Math.min(100, progressInfo.percent || 8))}%` }}
                      />
                    </div>
                  </div>
                ) : null}
                {!processing ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      vehicleInputRef.current?.click();
                    }}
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
                className="relative w-full max-w-4xl aspect-[16/10] rounded-xl overflow-hidden border border-gray-300 checkerboard select-none shadow-sm"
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

                  {/* Transparent Vehicle Cutout Layer (with realistic floor shadow, reflection & flip preview) */}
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
                        transform: `translate(${transform.x * 100}%, ${
                          (transform.y +
                            (activeBgUrl
                              ? activePreset?.category === 'Dealership' ||
                                (branding.enabled && branding.bannerEnabled)
                                ? 0.035
                                : 0.08
                              : 0)) *
                          100
                        }%) scale(${activeBgUrl ? transform.scale * 0.88 : transform.scale}) scaleX(${
                          transform.flipX ? -1 : 1
                        })`,
                        filter:
                          activeBgUrl && realism.shadowIntensity > 0
                            ? `drop-shadow(0 18px 14px rgba(4, 7, 12, ${(
                                0.65 *
                                (realism.shadowIntensity / 100)
                              ).toFixed(2)})) drop-shadow(0 6px 6px rgba(4, 7, 12, ${(
                                0.52 *
                                (realism.shadowIntensity / 100)
                              ).toFixed(2)}))`
                            : 'none',
                      }}
                    />
                  </div>

                  {/* Live Custom Branding Overlay Preview (Logo + Optional Dealership Footer Banner) */}
                  {!compareMode && branding.enabled ? (
                    <>
                      {branding.logoUrl ? (
                        <img
                          src={branding.logoUrl}
                          alt="Dealership logo"
                          draggable={false}
                          data-testid="editor-brand-logo-preview"
                          className="absolute pointer-events-none object-contain z-10"
                          style={{
                            width: `${branding.logoScale}%`,
                            maxHeight: '16%',
                            opacity: branding.logoOpacity / 100,
                            top: branding.logoPosition.startsWith('top') ? '3.2%' : undefined,
                            bottom: branding.logoPosition.startsWith('bottom')
                              ? branding.bannerEnabled
                                ? '14.5%'
                                : '3.2%'
                              : undefined,
                            left: branding.logoPosition.endsWith('left') ? '3.2%' : undefined,
                            right: branding.logoPosition.endsWith('right') ? '3.2%' : undefined,
                          }}
                        />
                      ) : null}

                      {branding.bannerEnabled ? (
                        <div
                          data-testid="editor-brand-banner-preview"
                          className="absolute inset-x-0 bottom-0 h-[11.5%] bg-white border-t border-gray-200 flex items-center justify-between px-4 pointer-events-none z-10 overflow-hidden"
                        >
                          <div className="flex flex-col justify-center min-w-0">
                            {branding.website ? (
                              <span
                                className="inline-block px-2.5 py-0.5 text-[10px] font-semibold text-white rounded-r truncate max-w-[220px]"
                                style={{ backgroundColor: branding.accentColor || '#0F172A' }}
                              >
                                {branding.website}
                              </span>
                            ) : null}
                            {branding.phone ? (
                              <span className="text-[11px] font-bold text-[#0F172A] mt-0.5 truncate">
                                {branding.phone}
                              </span>
                            ) : null}
                          </div>
                          {branding.dealershipName ? (
                            <span className="font-display font-extrabold text-xs sm:text-sm text-[#0F172A] tracking-wide truncate pl-3">
                              {branding.dealershipName}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </>
                  ) : null}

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
                          className="w-full h-full object-contain bg-gray-900"
                        />
                      </div>
                      <div
                        className="absolute top-0 bottom-0 z-20 w-[2px] bg-white pointer-events-none shadow"
                        style={{ left: `${comparePercent}%` }}
                      >
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white border border-gray-200 text-gray-900 flex items-center justify-center shadow-md">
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
                  <div className="absolute inset-0 bg-white/88 backdrop-blur-sm z-40 flex flex-col items-center justify-center gap-3 px-6">
                    <Loader2 className="w-7 h-7 text-accent animate-spin" />
                    <p className="text-xs font-semibold text-text-primary text-center">
                      {progressInfo.detail || 'Running Three-Layer Local AI Pipeline...'}
                    </p>
                    <div className="w-56 h-2 rounded-full bg-gray-200 overflow-hidden">
                      <div
                        className="h-full bg-accent transition-all duration-300"
                        style={{ width: `${Math.max(6, Math.min(100, progressInfo.percent || 10))}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono text-text-muted">
                      {progressInfo.percent || 10}%
                    </span>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {hasImage ? (
            <p className="text-center text-[11px] font-mono text-text-muted">
              Drag vehicle to reposition · {project.width}×{project.height}px · L1:{' '}
              {project.modelUsed || 'BiRefNet_lite'}
              {aiMeta?.layer2?.mode
                ? ` · L2: ${aiMeta.layer2.alphaMattingApplied ? 'RGB Trimap Matting' : 'Hard-Edge Refinement'}`
                : ''}
            </p>
          ) : null}
        </section>

        {/* RIGHT SIDEBAR: Vehicle Type + Background Summary + Position/Scale + Download */}
        <aside className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-gray-200 bg-white p-4 space-y-5 overflow-y-auto">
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
                    ? 'border-[#0B0D12] bg-[#0B0D12] text-white'
                    : 'border-gray-200 bg-white text-text-secondary hover:border-gray-400'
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
                    ? 'border-[#0B0D12] bg-[#0B0D12] text-white'
                    : 'border-gray-200 bg-white text-text-secondary hover:border-gray-400'
                }`}
              >
                <Bike className="w-3.5 h-3.5" /> Bike
              </button>
            </div>
          </div>

          {/* Active Background Summary */}
          <div className="space-y-1 pt-3 border-t border-gray-200">
            <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
              Selected Background
            </p>
            <p className="text-xs text-text-primary font-semibold" data-testid="editor-active-bg-label">
              {bgType === 'transparent'
                ? 'Transparent PNG'
                : bgType === 'preset'
                  ? activePreset?.name || 'Studio Backdrop'
                  : 'Custom Uploaded Background'}
            </p>
          </div>

          {/* Position & Scale */}
          <div className="space-y-3 pt-3 border-t border-gray-200">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                Position &amp; Scale
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTransform((prev) => ({ ...prev, flipX: !prev.flipX }))}
                  data-testid="editor-flip-btn"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${
                    transform.flipX
                      ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                      : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <FlipHorizontal2 className="w-3 h-3" /> Flip
                </button>
                <button
                  type="button"
                  onClick={() => setTransform({ x: 0, y: 0, scale: 0.85, flipX: false })}
                  className="text-[11px] font-medium text-accent hover:underline"
                >
                  Auto Fit
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: 'Wide 72%', s: 0.72 },
                { label: 'Showroom 85%', s: 0.85 },
                { label: 'Tight 96%', s: 0.96 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setTransform((prev) => ({ ...prev, x: 0, y: 0, scale: p.s }))}
                  className={`py-1 rounded-md text-[10px] font-medium border ${
                    Math.abs(transform.scale - p.s) < 0.02
                      ? 'bg-accent-soft border-accent text-accent font-semibold'
                      : 'bg-white border-gray-200 text-text-secondary hover:border-gray-400'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>Scale</span>
                <span className="font-mono text-text-primary">{Math.round(transform.scale * 100)}%</span>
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
                className="w-full accent-[#0284C7]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>Horizontal (X)</span>
                <span className="font-mono text-text-primary">{Math.round(transform.x * 100)}%</span>
              </div>
              <input
                type="range"
                min={-0.4}
                max={0.4}
                step={0.02}
                value={transform.x}
                onChange={(e) => setTransform((prev) => ({ ...prev, x: Number(e.target.value) }))}
                className="w-full accent-[#0284C7]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>Vertical (Y)</span>
                <span className="font-mono text-text-primary">{Math.round(transform.y * 100)}%</span>
              </div>
              <input
                type="range"
                min={-0.4}
                max={0.4}
                step={0.02}
                value={transform.y}
                onChange={(e) => setTransform((prev) => ({ ...prev, y: Number(e.target.value) }))}
                className="w-full accent-[#0284C7]"
              />
            </div>
          </div>

          {/* Realism: Natural Shadows, Reflections & Lighting Match */}
          {bgType !== 'transparent' ? (
            <div className="space-y-3 pt-3 border-t border-gray-200">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted inline-flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-accent" /> Shadows &amp; Reflections
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-text-secondary">
                  <span>Ground Shadow</span>
                  <span className="font-mono text-text-primary">{realism.shadowIntensity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={realism.shadowIntensity}
                  onChange={(e) =>
                    setRealism((prev) => ({ ...prev, shadowIntensity: Number(e.target.value) }))
                  }
                  data-testid="editor-shadow-slider"
                  className="w-full accent-[#0284C7]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-text-secondary">
                  <span>Floor Reflection</span>
                  <span className="font-mono text-text-primary">{realism.reflectionIntensity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={realism.reflectionIntensity}
                  onChange={(e) =>
                    setRealism((prev) => ({ ...prev, reflectionIntensity: Number(e.target.value) }))
                  }
                  data-testid="editor-reflection-slider"
                  className="w-full accent-[#0284C7]"
                />
              </div>

              <label className="flex items-center justify-between text-xs text-text-secondary cursor-pointer">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-accent" /> Match Showroom Lighting
                </span>
                <input
                  type="checkbox"
                  checked={realism.matchLighting}
                  onChange={(e) =>
                    setRealism((prev) => ({ ...prev, matchLighting: e.target.checked }))
                  }
                  className="accent-[#0284C7] w-4 h-4"
                />
              </label>
            </div>
          ) : null}

          {/* Custom Dealership Branding */}
          <div className="space-y-3 pt-3 border-t border-gray-200">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted inline-flex items-center gap-1.5">
                <BadgeCheck className="w-3.5 h-3.5 text-accent" /> Custom Branding
              </p>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-text-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(branding.enabled)}
                  onChange={(e) =>
                    setBranding((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  data-testid="editor-branding-toggle"
                  className="accent-[#0284C7] w-3.5 h-3.5"
                />
                Enable
              </label>
            </div>

            {branding.enabled ? (
              <div className="space-y-2.5 p-3 rounded-xl bg-bg-subtle border border-gray-200">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="btn-outline !py-1.5 !px-2.5 text-[11px] flex-1"
                  >
                    {uploadingLogo ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Upload className="w-3 h-3" />
                    )}
                    {branding.logoUrl ? 'Change Logo' : 'Upload Logo'}
                  </button>
                  {branding.logoUrl ? (
                    <button
                      type="button"
                      onClick={() => setBranding((prev) => ({ ...prev, logoUrl: '' }))}
                      className="text-[11px] text-red-600 hover:underline px-1"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>

                {branding.logoUrl ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setBranding((prev) => ({ ...prev, logoPosition: pos }))}
                        className={`py-1 rounded text-[10px] font-mono border ${
                          branding.logoPosition === pos
                            ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                            : 'bg-white text-text-secondary border-gray-200'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                ) : null}

                <label className="flex items-center justify-between text-[11px] font-medium text-text-primary cursor-pointer pt-1">
                  <span>Show Dealership Footer Bar</span>
                  <input
                    type="checkbox"
                    checked={Boolean(branding.bannerEnabled)}
                    onChange={(e) =>
                      setBranding((prev) => ({ ...prev, bannerEnabled: e.target.checked }))
                    }
                    data-testid="editor-banner-toggle"
                    className="accent-[#0284C7] w-3.5 h-3.5"
                  />
                </label>

                {branding.bannerEnabled ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      placeholder="Dealership Name"
                      value={branding.dealershipName || ''}
                      onChange={(e) =>
                        setBranding((prev) => ({ ...prev, dealershipName: e.target.value }))
                      }
                      data-testid="editor-brand-name-input"
                      className="digi-input !py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Website (e.g. yourdealer.com)"
                      value={branding.website || ''}
                      onChange={(e) =>
                        setBranding((prev) => ({ ...prev, website: e.target.value }))
                      }
                      className="digi-input !py-1.5 text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Phone (+1 555-0100)"
                        value={branding.phone || ''}
                        onChange={(e) =>
                          setBranding((prev) => ({ ...prev, phone: e.target.value }))
                        }
                        className="digi-input !py-1.5 text-xs flex-1"
                      />
                      <input
                        type="color"
                        aria-label="Banner accent color"
                        value={branding.accentColor || '#0F172A'}
                        onChange={(e) =>
                          setBranding((prev) => ({ ...prev, accentColor: e.target.value }))
                        }
                        className="w-8 h-8 rounded border border-gray-200 cursor-pointer shrink-0"
                      />
                    </div>
                  </div>
                ) : null}

                <button
                  type="button"
                  disabled={savingBrandKit}
                  onClick={handleSaveBrandKit}
                  data-testid="editor-save-brandkit-btn"
                  className="btn-outline w-full !py-1.5 text-[11px]"
                >
                  {savingBrandKit ? 'Saving...' : 'Save as Account Brand Kit'}
                </button>
              </div>
            ) : null}
          </div>

          {/* Usage & Download Entitlement */}
          <div className="space-y-3 pt-3 border-t border-gray-200">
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
                      ? 'border-[#0B0D12] bg-[#0B0D12] text-white'
                      : 'border-gray-200 text-text-secondary'
                  }`}
                >
                  JPG
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('png')}
                  className={`py-1.5 rounded-lg text-xs font-mono border ${
                    format === 'png'
                      ? 'border-[#0B0D12] bg-[#0B0D12] text-white'
                      : 'border-gray-200 text-text-secondary'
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
              className={
                isFreeLockedHd
                  ? 'btn-outline w-full !py-2.5 text-xs'
                  : 'btn-accent w-full !py-2.5 text-xs'
              }
            >
              {downloading === 'hd' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isFreeLockedHd ? (
                <Lock className="w-3.5 h-3.5 text-text-muted" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {isFreeLockedHd
                ? 'HD Export (Unlocked at $0.29/img)'
                : downloading === 'hd'
                  ? 'Exporting HD...'
                  : 'Download Full HD'}
            </button>

            <div className="p-3 rounded-lg bg-bg-subtle border border-gray-200 space-y-1 text-[11px]">
              <div className="flex justify-between text-text-secondary">
                <span>Free Remaining</span>
                <span className="font-mono text-text-primary font-semibold" data-testid="editor-free-remaining">
                  {isUnlimited ? 'Unlimited' : `${usage.remainingFreeImages} / ${usage.freeLimit}`}
                </span>
              </div>
              <div className="flex justify-between text-text-secondary">
                <span>Processed Total</span>
                <span className="font-mono text-text-primary font-semibold" data-testid="editor-total-processed">
                  {usage.totalImagesProcessed}
                </span>
              </div>
              <div className="flex justify-between text-text-secondary">
                <span>{isUnlimited ? 'Account Plan' : 'Tracked ($0.29/img)'}</span>
                <span className="font-mono text-accent font-semibold" data-testid="editor-billable-usd">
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
      {/* Optional Manual Mask Correction Modal */}
      {project?.id && hasImage ? (
        <MaskRefineModal
          open={maskModalOpen}
          onClose={() => setMaskModalOpen(false)}
          projectId={project.id}
          originalUrl={`/api/projects/${project.id}/asset?kind=original&v=${encodeURIComponent(project.originalUrl || '')}`}
          cutoutUrl={`/api/projects/${project.id}/asset?kind=cutout&v=${encodeURIComponent(project.cutoutUrl || '')}`}
          onSaved={(newCutoutUrl) => {
            setProject((prev) => (prev ? { ...prev, cutoutUrl: newCutoutUrl, finalUrl: '' } : prev));
            setAiWarning('');
            toast({ title: 'Refined mask saved' });
          }}
        />
      ) : null}
    </div>
  );
}
