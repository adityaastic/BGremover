'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  Upload,
  Layers,
  Car,
  Bike,
  Play,
  Pause,
  RotateCcw,
  Download,
  Trash2,
  CheckCircle2,
  Loader2,
  AlertCircle,
  ExternalLink,
  Sun,
  BadgeCheck,
  ImagePlus,
  FlipHorizontal2,
  ArrowLeft,
  ArrowRight,
  SlidersHorizontal,
  CheckSquare,
  Square,
  RefreshCw,
  X,
  Sparkles,
} from 'lucide-react';
import {
  BUILTIN_BACKGROUNDS,
  BACKGROUND_CATEGORIES,
  getBuiltinBackgroundById,
} from '@/lib/backgrounds';
import {
  SHADOW_PRESETS,
  REFLECTION_PRESETS,
  SOLID_BACKGROUNDS,
  EXPORT_SIZE_PRESETS,
  DEFAULT_REALISM,
  DEFAULT_MATERIAL,
  getSolidBackgroundById,
} from '@/lib/studio-presets';
import { useToast } from './ToastProvider';

const MAX_BATCH_FILES = 20;

export default function BulkStudioClient({ initialUser }) {
  const { toast } = useToast();
  const filesInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const customBgInputRef = useRef(null);
  const logoInputRef = useRef(null);
  const pausedRef = useRef(false);

  const [usage, setUsage] = useState(initialUser.usage);
  const [engineMode, setEngineMode] = useState('gemini'); // 'gemini' | 'local'
  const [removeRoofExtras, setRemoveRoofExtras] = useState(true);
  const [aiShadowReflection, setAiShadowReflection] = useState(true);
  const [vehicleType, setVehicleType] = useState('car');
  const [bgType, setBgType] = useState('preset');
  const [bgId, setBgId] = useState('kia-lallier-vimont');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [bgCategory, setBgCategory] = useState('Dealership');
  const [customBgUrl, setCustomBgUrl] = useState('');
  const [uploadingBg, setUploadingBg] = useState(false);

  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 });
  const [realism, setRealism] = useState({ ...DEFAULT_REALISM });
  const [material, setMaterial] = useState({ ...DEFAULT_MATERIAL });
  const [branding, setBranding] = useState(
    initialUser?.branding || {
      enabled: false,
      logoUrl: '',
      logoPosition: 'top-left',
      logoScale: 18,
      logoOpacity: 95,
      customText: '',
      bannerEnabled: false,
      dealershipName: initialUser?.company || '',
      website: '',
      phone: initialUser?.phone || '',
      accentColor: '#0F172A',
    }
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [sizePreset, setSizePreset] = useState('original');
  const [format, setFormat] = useState('jpeg');
  const [qualityPct, setQualityPct] = useState(92);

  const [items, setItems] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [replaceTargetId, setReplaceTargetId] = useState(null);
  const [overrideItemId, setOverrideItemId] = useState(null);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const activePreset = bgType === 'preset' ? getBuiltinBackgroundById(bgId) : null;
  const activeSolid = bgType === 'solid' ? getSolidBackgroundById(bgId) : null;
  const completedItems = items.filter((it) => it.status === 'done' && it.project?.id);
  const failedItems = items.filter((it) => it.status === 'error');
  const overrideItem = items.find((it) => it.localId === overrideItemId) || null;

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []).filter((f) => /\.(jpe?g|png|webp)$/i.test(f.name));
    if (incoming.length === 0) {
      toast({ title: 'No valid images', description: 'Select JPG, PNG, or WebP files.', variant: 'error' });
      return;
    }

    setItems((prev) => {
      const remainingSlots = Math.max(0, MAX_BATCH_FILES - prev.length);
      const picked = incoming.slice(0, remainingSlots).map((file) => ({
        localId: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        name: file.name,
        previewUrl: URL.createObjectURL(file),
        status: 'queued',
        percent: 0,
        detail: 'Ready in queue',
        project: null,
        error: '',
        overrideTransform: null, // per-image position/scale override
      }));
      if (incoming.length > remainingSlots) {
        toast({ title: `Maximum ${MAX_BATCH_FILES} images per batch`, description: `Added ${picked.length} images.` });
      }
      return [...prev, ...picked];
    });
  };

  const handleReplaceFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !replaceTargetId) return;
    setItems((prev) =>
      prev.map((it) =>
        it.localId === replaceTargetId
          ? {
              ...it,
              file,
              name: file.name,
              previewUrl: URL.createObjectURL(file),
              status: 'queued',
              percent: 0,
              detail: 'Replaced — ready to process',
              project: null,
              error: '',
            }
          : it
      )
    );
    setReplaceTargetId(null);
    toast({ title: 'Image replaced in queue' });
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((i) => i.localId)));
    }
  };

  const removeSelected = () => {
    if (running || selectedIds.size === 0) return;
    setItems((prev) => prev.filter((it) => !selectedIds.has(it.localId)));
    setSelectedIds(new Set());
    toast({ title: 'Removed selected images' });
  };

  const moveItem = (idx, dir) => {
    if (running) return;
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleCustomBgUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBg(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch('/api/backgrounds/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setCustomBgUrl(data.background.url);
      setBgType('custom');
      setBgId('');
      toast({ title: 'Custom background ready' });
    } catch (err) {
      toast({ title: 'Background upload failed', description: err.message, variant: 'error' });
    } finally {
      setUploadingBg(false);
    }
  };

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
      toast({ title: 'Logo added for batch' });
    } catch (err) {
      toast({ title: 'Logo upload failed', description: err.message, variant: 'error' });
    } finally {
      setUploadingLogo(false);
    }
  };

  const removeItem = (localId) => {
    if (running) return;
    setItems((prev) => prev.filter((it) => it.localId !== localId));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(localId);
      return next;
    });
  };

  const getExportDims = () => {
    const sp = EXPORT_SIZE_PRESETS.find((p) => p.id === sizePreset);
    return sp && sp.width > 0 ? { w: sp.width, h: sp.height } : { w: 0, h: 0 };
  };

  const runBatch = async (onlyFailed = false) => {
    const pending = items.filter((it) =>
      onlyFailed ? it.status === 'error' : it.status === 'queued' || it.status === 'error'
    );
    if (pending.length === 0) {
      toast({ title: 'No queued images to process', variant: 'error' });
      return;
    }

    pausedRef.current = false;
    setPaused(false);
    setRunning(true);
    const batchId = `batch_${Date.now()}`;
    const { w: outputWidth, h: outputHeight } = getExportDims();
    let okCount = 0;

    for (const item of pending) {
      if (pausedRef.current) {
        toast({ title: 'Batch paused', description: 'Click Resume Batch to continue remaining images.' });
        break;
      }

      const jobId = `bulk_${item.localId}`;
      const effectiveTransform = item.overrideTransform || transform;

      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId
            ? { ...x, status: 'processing', percent: 8, detail: 'Creating image...', error: '' }
            : x
        )
      );

      const poll = setInterval(async () => {
        try {
          const pr = await fetch(`/api/remove-bg/progress?jobId=${encodeURIComponent(jobId)}`, {
            cache: 'no-store',
          });
          if (!pr.ok) return;
          const pdata = await pr.json();
          if (pdata?.progress) {
            setItems((prev) =>
              prev.map((x) =>
                x.localId === item.localId
                  ? {
                      ...x,
                      percent: Number(pdata.progress.percent || 15),
                      detail: pdata.progress.detail || 'Creating image...',
                    }
                  : x
              )
            );
          }
        } catch {}
      }, 450);

      try {
        const fd = new FormData();
        fd.append('image', item.file);
        fd.append('vehicleType', vehicleType);
        fd.append('backgroundType', bgType);
        fd.append('backgroundId', bgId);
        fd.append('bgColor', bgColor);
        fd.append('customBackgroundUrl', customBgUrl);
        fd.append('transform', JSON.stringify(effectiveTransform));
        fd.append('realism', JSON.stringify(realism));
        fd.append('material', JSON.stringify(material));
        fd.append('branding', JSON.stringify(branding));
        fd.append('format', format);
        fd.append('outputWidth', String(outputWidth));
        fd.append('outputHeight', String(outputHeight));
        fd.append('qualityPct', String(qualityPct));
        fd.append('engineMode', engineMode);
        fd.append('removeRoofExtras', String(removeRoofExtras));
        fd.append('aiShadowReflection', String(aiShadowReflection && bgType !== 'transparent'));
        fd.append('batchId', batchId);
        fd.append('jobId', jobId);

        const res = await fetch('/api/bulk/process', { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to process image.');

        if (data.usage) setUsage(data.usage);
        okCount++;

        setItems((prev) =>
          prev.map((x) =>
            x.localId === item.localId
              ? {
                  ...x,
                  status: 'done',
                  percent: 100,
                  detail: `Done in ${(data.project.processingMs / 1000).toFixed(1)}s`,
                  project: data.project,
                }
              : x
          )
        );
      } catch (err) {
        setItems((prev) =>
          prev.map((x) =>
            x.localId === item.localId
              ? { ...x, status: 'error', percent: 0, detail: 'Failed', error: err.message }
              : x
          )
        );
      } finally {
        clearInterval(poll);
      }
    }

    setRunning(false);
    if (!pausedRef.current) {
      toast({
        title: `Created ${okCount}/${pending.length} images`,
        description: 'All finished images are saved and ready for ZIP export.',
      });
    }
  };

  const handlePause = () => {
    pausedRef.current = true;
    setPaused(true);
    toast({ title: 'Pausing after current image...' });
  };

  const handleDownloadZip = async () => {
    const ids = completedItems.map((it) => it.project.id);
    if (ids.length === 0) return;
    setDownloadingZip(true);
    try {
      const res = await fetch('/api/bulk/zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectIds: ids }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'ZIP export failed.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tsw_auto_ai_batch_${ids.length}_images.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({ title: `ZIP created (${ids.length} images)` });
    } catch (err) {
      toast({ title: 'ZIP error', description: err.message, variant: 'error' });
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div className="bg-bg-subtle min-h-[calc(100vh-4rem)]">
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
        data-testid="bulk-files-input"
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleReplaceFile}
        className="hidden"
      />
      <input
        ref={customBgInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleCustomBgUpload}
        className="hidden"
      />
      <input
        ref={logoInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        onChange={handleLogoUpload}
        className="hidden"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="section-label">Consistent Bulk Workspace</p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-text-primary">
              Bulk Studio
            </h1>
            <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
              Apply one background, shadow, reflection, and company branding consistently across up to {MAX_BATCH_FILES} images — with per-image overrides when needed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-mono text-text-secondary">
              {usage?.isUnlimited
                ? 'Unlimited Full HD'
                : `${usage?.remainingFreeImages ?? 0} Free Left · $0.29/img after`}
            </span>
            {completedItems.length > 0 ? (
              <button
                type="button"
                disabled={downloadingZip}
                onClick={handleDownloadZip}
                data-testid="bulk-download-zip-btn"
                className="btn-primary !py-2 text-xs"
              >
                {downloadingZip ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Download All as ZIP ({completedItems.length})
              </button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: Common Studio Template */}
          <aside className="lg:col-span-4 space-y-4">
            {/* 0. Processing Engine */}
            <div className="studio-panel p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-text-primary inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-sky-600" /> Cutout Engine
                </h2>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                  {engineMode === 'gemini' ? 'AI GLASS PNG' : 'LOCAL FAST'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={running}
                  data-testid="bulk-engine-gemini"
                  onClick={() => setEngineMode('gemini')}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    engineMode === 'gemini'
                      ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white border-sky-600 shadow-sm'
                      : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <p className="text-xs font-semibold inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> AI Glass Cutout
                  </p>
                  <p className={`text-[10px] mt-0.5 ${engineMode === 'gemini' ? 'text-sky-100' : 'text-text-muted'}`}>
                    True see-through windows + full resize/shadow/logo
                  </p>
                </button>
                <button
                  type="button"
                  disabled={running}
                  data-testid="bulk-engine-local"
                  onClick={() => setEngineMode('local')}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    engineMode === 'local'
                      ? 'bg-[#0B0D12] text-white border-[#0B0D12] shadow-sm'
                      : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <p className="text-xs font-semibold">Local Fast</p>
                  <p className={`text-[10px] mt-0.5 ${engineMode === 'local' ? 'text-gray-300' : 'text-text-muted'}`}>
                    100% local ONNX cutout (no API)
                  </p>
                </button>
              </div>
              {engineMode === 'gemini' ? (
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 text-[11px] text-text-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={running}
                      checked={removeRoofExtras}
                      onChange={(e) => setRemoveRoofExtras(e.target.checked)}
                      className="accent-sky-600 w-3.5 h-3.5"
                    />
                    Auto-remove roof cones, magnets &amp; lot tags
                  </label>
                  <label className="flex items-center gap-2 text-[11px] text-text-primary font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={running || bgType === 'transparent'}
                      checked={aiShadowReflection && bgType !== 'transparent'}
                      onChange={(e) => setAiShadowReflection(e.target.checked)}
                      className="accent-sky-600 w-3.5 h-3.5"
                    />
                    AI Real Shadow &amp; Epoxy Reflection (~9s/img)
                  </label>
                </div>
              ) : null}
            </div>

            {/* 1. Background */}
            <div className="studio-panel p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-text-primary">1. Background</h2>
                <Layers className="w-4 h-4 text-accent" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={running}
                  onClick={() => setVehicleType('car')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                    vehicleType === 'car' ? 'bg-[#0B0D12] text-white border-[#0B0D12]' : 'bg-white text-text-secondary border-gray-200'
                  }`}
                >
                  <Car className="w-3.5 h-3.5" /> Cars
                </button>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => setVehicleType('bike')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                    vehicleType === 'bike' ? 'bg-[#0B0D12] text-white border-[#0B0D12]' : 'bg-white text-text-secondary border-gray-200'
                  }`}
                >
                  <Bike className="w-3.5 h-3.5" /> Bikes
                </button>
              </div>

              {/* Transparent + Solid Swatches */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={running}
                  title="Transparent Background"
                  onClick={() => {
                    setBgType('transparent');
                    setBgId('');
                  }}
                  className={`w-7 h-7 rounded-md checkerboard border-2 ${
                    bgType === 'transparent' ? 'border-accent' : 'border-gray-300'
                  }`}
                />
                {SOLID_BACKGROUNDS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={running}
                    title={`Solid: ${s.name}`}
                    onClick={() => {
                      setBgType('solid');
                      setBgId(s.id);
                      setBgColor(s.color);
                    }}
                    style={{ backgroundColor: s.color }}
                    className={`w-7 h-7 rounded-md border-2 ${
                      bgType === 'solid' && bgId === s.id ? 'border-accent' : 'border-gray-300'
                    }`}
                  />
                ))}
                <button
                  type="button"
                  disabled={running || uploadingBg}
                  onClick={() => customBgInputRef.current?.click()}
                  className="btn-outline !py-1 !px-2 text-[11px] ml-auto"
                >
                  <ImagePlus className="w-3 h-3" /> {uploadingBg ? '...' : 'Upload'}
                </button>
              </div>

              <div className="flex flex-wrap gap-1">
                {BACKGROUND_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setBgCategory(cat)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                      bgCategory === cat ? 'bg-[#0B0D12] text-white border-[#0B0D12]' : 'bg-white text-text-secondary border-gray-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {BUILTIN_BACKGROUNDS.filter(
                  (bg) => bgCategory === 'All' || bg.category === bgCategory
                ).map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    disabled={running}
                    onClick={() => {
                      setBgType('preset');
                      setBgId(bg.id);
                    }}
                    className={`text-left rounded-lg overflow-hidden border ${
                      bgType === 'preset' && bgId === bg.id ? 'border-accent ring-1 ring-accent' : 'border-gray-200'
                    }`}
                  >
                    <div className="aspect-[16/10] bg-gray-100">
                      <img src={bg.url} alt={bg.name} loading="lazy" className="w-full h-full object-cover" />
                    </div>
                    <p className="px-1.5 py-1 text-[10px] font-medium text-text-primary truncate bg-white">
                      {bg.name}
                    </p>
                  </button>
                ))}
              </div>

              <p className="text-[11px] text-text-secondary">
                Selected:{' '}
                <strong className="text-text-primary">
                  {bgType === 'transparent'
                    ? 'Transparent PNG'
                    : bgType === 'solid'
                      ? activeSolid?.name || 'Solid Color'
                      : bgType === 'custom'
                        ? 'Custom Background'
                        : activePreset?.name || 'Showroom'}
                </strong>
              </p>
            </div>

            {/* 2. Position, Shadow, Reflection & Export Size */}
            <div className="studio-panel p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-text-primary inline-flex items-center gap-1.5">
                  <Sun className="w-4 h-4 text-accent" /> 2. Shadow, Reflection &amp; Size
                </h2>
                <button
                  type="button"
                  onClick={() => setTransform((p) => ({ ...p, flipX: !p.flipX }))}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border ${
                    transform.flipX ? 'bg-[#0B0D12] text-white border-[#0B0D12]' : 'bg-white text-text-secondary border-gray-200'
                  }`}
                >
                  <FlipHorizontal2 className="w-3 h-3" /> Flip All
                </button>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] text-text-secondary">Shadow Preset</p>
                <div className="grid grid-cols-5 gap-1">
                  {SHADOW_PRESETS.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      disabled={running}
                      onClick={() => setRealism((p) => ({ ...p, shadowPreset: sp.id, ...sp.values }))}
                      className={`py-1.5 rounded text-[10px] font-medium border ${
                        realism.shadowPreset === sp.id
                          ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                          : 'bg-white text-text-secondary border-gray-200'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Shadow Opacity & Softness Sliders */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[10px] text-text-secondary">
                    <span>Shadow Opacity</span>
                    <span className="font-mono text-text-primary">{realism.shadowIntensity ?? 88}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={running}
                    value={realism.shadowIntensity ?? 88}
                    onChange={(e) =>
                      setRealism((p) => ({ ...p, shadowPreset: 'custom', shadowIntensity: Number(e.target.value) }))
                    }
                    className="w-full accent-[#0284C7]"
                  />
                </div>
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[10px] text-text-secondary">
                    <span>Softness</span>
                    <span className="font-mono text-text-primary">{realism.shadowBlur ?? 14}px</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={36}
                    disabled={running}
                    value={realism.shadowBlur ?? 14}
                    onChange={(e) =>
                      setRealism((p) => ({ ...p, shadowPreset: 'custom', shadowBlur: Number(e.target.value) }))
                    }
                    className="w-full accent-[#0284C7]"
                  />
                </div>
              </div>

              {/* See-Through Car Glass Settings (matches Editor & Export 1:1) */}
              {vehicleType === 'car' ? (
                <div className="p-2.5 rounded-lg bg-sky-50/60 border border-sky-200/80 space-y-2">
                  <label className="flex items-center justify-between text-[11px] font-semibold text-text-primary cursor-pointer">
                    <span>See-Through Car Glass</span>
                    <input
                      type="checkbox"
                      disabled={running}
                      checked={material.glassEnabled !== false}
                      onChange={(e) => setMaterial((p) => ({ ...p, glassEnabled: e.target.checked }))}
                      className="accent-[#0284C7] w-3.5 h-3.5"
                    />
                  </label>
                  {material.glassEnabled !== false ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[10px] text-text-secondary">
                          <span>Front Tint</span>
                          <span className="font-mono text-text-primary">{material.frontGlassTint ?? 42}%</span>
                        </div>
                        <input
                          type="range"
                          min={18}
                          max={95}
                          disabled={running}
                          value={material.frontGlassTint ?? 42}
                          onChange={(e) =>
                            setMaterial((p) => ({ ...p, frontGlassTint: Number(e.target.value) }))
                          }
                          className="w-full accent-[#0284C7]"
                        />
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[10px] text-text-secondary">
                          <span>Rear Tint</span>
                          <span className="font-mono text-text-primary">{material.rearGlassTint ?? 58}%</span>
                        </div>
                        <input
                          type="range"
                          min={22}
                          max={95}
                          disabled={running}
                          value={material.rearGlassTint ?? 58}
                          onChange={(e) =>
                            setMaterial((p) => ({ ...p, rearGlassTint: Number(e.target.value) }))
                          }
                          className="w-full accent-[#0284C7]"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-1">
                <p className="text-[11px] text-text-secondary">Reflection Preset</p>
                <div className="grid grid-cols-4 gap-1">
                  {REFLECTION_PRESETS.map((rp) => (
                    <button
                      key={rp.id}
                      type="button"
                      disabled={running}
                      onClick={() => setRealism((p) => ({ ...p, reflectionPreset: rp.id, ...rp.values }))}
                      className={`py-1.5 rounded text-[10px] font-medium border ${
                        realism.reflectionPreset === rp.id
                          ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                          : 'bg-white text-text-secondary border-gray-200'
                      }`}
                    >
                      {rp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-text-secondary">
                  <span>Product Size</span>
                  <span className="font-mono text-text-primary">{Math.round(transform.scale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={1.15}
                  step={0.05}
                  value={transform.scale}
                  onChange={(e) => setTransform((p) => ({ ...p, scale: Number(e.target.value) }))}
                  className="w-full accent-[#0284C7]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-200">
                <select
                  aria-label="Batch output size"
                  value={sizePreset}
                  onChange={(e) => setSizePreset(e.target.value)}
                  className="studio-input !py-1.5 text-xs"
                >
                  {EXPORT_SIZE_PRESETS.filter((p) => p.id !== 'custom').map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Batch format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                  className="studio-input !py-1.5 text-xs"
                >
                  <option value="jpeg">JPG</option>
                  <option value="png">PNG</option>
                  <option value="webp">WebP</option>
                </select>
              </div>
            </div>

            {/* 3. Custom Branding + Live Preview */}
            <div className="studio-panel p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-text-primary inline-flex items-center gap-1.5">
                  <BadgeCheck className="w-4 h-4 text-accent" /> 3. Branding
                </h2>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(branding.enabled)}
                    onChange={(e) => setBranding((p) => ({ ...p, enabled: e.target.checked }))}
                    className="accent-[#0284C7] w-4 h-4"
                  />
                  Apply
                </label>
              </div>

              {branding.enabled ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={uploadingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="btn-outline w-full !py-1.5 text-xs"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingLogo ? 'Uploading...' : branding.logoUrl ? 'Change Logo' : 'Upload Logo'}
                  </button>

                  <label className="flex items-center justify-between text-xs text-text-secondary cursor-pointer">
                    <span>Include Footer Bar</span>
                    <input
                      type="checkbox"
                      checked={Boolean(branding.bannerEnabled)}
                      onChange={(e) => setBranding((p) => ({ ...p, bannerEnabled: e.target.checked }))}
                      className="accent-[#0284C7] w-4 h-4"
                    />
                  </label>

                  {branding.bannerEnabled ? (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        placeholder="Company / Dealership Name"
                        value={branding.dealershipName || ''}
                        onChange={(e) => setBranding((p) => ({ ...p, dealershipName: e.target.value }))}
                        className="digi-input !py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Website"
                        value={branding.website || ''}
                        onChange={(e) => setBranding((p) => ({ ...p, website: e.target.value }))}
                        className="digi-input !py-1.5 text-xs"
                      />
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          placeholder="Phone"
                          value={branding.phone || ''}
                          onChange={(e) => setBranding((p) => ({ ...p, phone: e.target.value }))}
                          className="digi-input !py-1.5 text-xs flex-1"
                        />
                        <input
                          type="color"
                          value={branding.accentColor || '#0F172A'}
                          onChange={(e) => setBranding((p) => ({ ...p, accentColor: e.target.value }))}
                          className="w-8 h-8 rounded border border-gray-200 cursor-pointer"
                        />
                      </div>
                    </div>
                  ) : null}

                  {/* Compact Live Branding Preview Card */}
                  <div className="rounded-lg border border-gray-200 bg-gray-100 h-20 relative overflow-hidden">
                    {branding.logoUrl ? (
                      <img
                        src={branding.logoUrl}
                        alt="Logo preview"
                        className="absolute top-2 left-2 h-6 w-auto object-contain"
                      />
                    ) : null}
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono text-gray-400">
                      BRANDING PREVIEW
                    </span>
                    {branding.bannerEnabled ? (
                      <div className="absolute inset-x-0 bottom-0 h-5 bg-white border-t border-gray-200 flex items-center justify-between px-2 text-[9px] font-bold">
                        <span style={{ color: branding.accentColor || '#0F172A' }}>
                          {branding.website || 'yourwebsite.com'}
                        </span>
                        <span className="truncate">{branding.dealershipName || 'YOUR BRAND'}</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-text-muted">
                  Enable to apply your saved logo and footer across all images in this batch.
                </p>
              )}
            </div>
          </aside>

          {/* RIGHT: Dropzone, Multi-Select Controls & Live Thumbnail Gallery */}
          <section className="lg:col-span-8 space-y-4">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!running) addFiles(e.dataTransfer?.files);
              }}
              onClick={() => !running && filesInputRef.current?.click()}
              className="studio-panel p-7 border-2 border-dashed border-gray-300 hover:border-gray-400 text-center cursor-pointer transition-colors space-y-2"
            >
              <div className="w-10 h-10 mx-auto rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-accent">
                <Upload className="w-5 h-5" />
              </div>
              <p className="font-display font-semibold text-sm sm:text-base text-text-primary">
                Drop up to {MAX_BATCH_FILES} images here, or click to browse
              </p>
              <p className="text-xs text-text-secondary">
                Consistent framing prevents clipping — adjust any individual image override before creating.
              </p>
            </div>

            {items.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-gray-200 rounded-xl px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={running}
                    onClick={toggleSelectAll}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
                  >
                    {selectedIds.size === items.length ? (
                      <CheckSquare className="w-4 h-4 text-accent" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                    Select All ({items.length})
                  </button>
                  {selectedIds.size > 0 && !running ? (
                    <button
                      type="button"
                      onClick={removeSelected}
                      className="text-xs text-red-600 hover:underline font-medium"
                    >
                      Remove Selected ({selectedIds.size})
                    </button>
                  ) : null}
                  {failedItems.length > 0 && !running ? (
                    <button
                      type="button"
                      onClick={() => runBatch(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Retry Failed ({failedItems.length})
                    </button>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  {running ? (
                    <button
                      type="button"
                      disabled={paused}
                      onClick={handlePause}
                      className="btn-outline !py-1.5 !px-3 text-xs"
                    >
                      <Pause className="w-3.5 h-3.5" /> {paused ? 'Pausing...' : 'Pause'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={items.every((i) => i.status === 'done')}
                      onClick={() => runBatch(false)}
                      data-testid="bulk-start-btn"
                      className="btn-primary !py-1.5 !px-4 text-xs"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {paused
                        ? `Resume Batch (${items.filter((i) => i.status !== 'done').length})`
                        : `Create Images (${items.filter((i) => i.status !== 'done').length})`}
                    </button>
                  )}
                </div>
              </div>
            ) : null}

            {/* Batch Thumbnail Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {items.map((item, idx) => {
                const isSelected = selectedIds.has(item.localId);
                return (
                  <div
                    key={item.localId}
                    data-testid="bulk-item-card"
                    className={`studio-panel overflow-hidden flex flex-col transition-colors ${
                      isSelected ? 'ring-2 ring-accent border-accent' : ''
                    }`}
                  >
                    <div className="aspect-[4/3] checkerboard relative bg-gray-100 overflow-hidden">
                      <img
                        src={item.project?.finalUrl || item.previewUrl}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => toggleSelect(item.localId)}
                        aria-label="Select image"
                        className="absolute top-2 left-2 p-1 rounded bg-white/90 shadow-sm text-text-primary"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-accent" />
                        ) : (
                          <Square className="w-4 h-4 text-gray-500" />
                        )}
                      </button>

                      <span
                        className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                          item.status === 'done'
                            ? 'bg-emerald-600 text-white'
                            : item.status === 'processing'
                              ? 'bg-accent text-white'
                              : item.status === 'error'
                                ? 'bg-red-600 text-white'
                                : 'bg-black/75 text-white'
                        }`}
                      >
                        {item.status === 'processing' ? `${item.percent}%` : item.status}
                      </span>

                      {item.overrideTransform ? (
                        <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-sky-600 text-white text-[9px] font-mono">
                          CUSTOM SCALE {Math.round(item.overrideTransform.scale * 100)}%
                        </span>
                      ) : null}

                      {item.status === 'processing' ? (
                        <div className="absolute inset-x-0 bottom-0 bg-white/90 px-3 py-2 space-y-1">
                          <p className="text-[10px] font-medium text-text-primary truncate">{item.detail}</p>
                          <div className="h-1.5 rounded-full bg-gray-200 overflow-hidden">
                            <div
                              className="h-full bg-accent transition-all duration-300"
                              style={{ width: `${Math.max(8, item.percent)}%` }}
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>

                    <div className="p-3 bg-white flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-text-primary truncate">{item.name}</p>
                        <p className="text-[11px] text-text-muted truncate flex items-center gap-1">
                          {item.status === 'done' ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          ) : item.status === 'error' ? (
                            <AlertCircle className="w-3 h-3 text-red-600 shrink-0" />
                          ) : null}
                          {item.error || item.detail}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!running ? (
                          <>
                            <button
                              type="button"
                              onClick={() => moveItem(idx, -1)}
                              disabled={idx === 0}
                              title="Move earlier"
                              className="p-1 rounded text-text-muted hover:text-text-primary disabled:opacity-30"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveItem(idx, 1)}
                              disabled={idx === items.length - 1}
                              title="Move later"
                              className="p-1 rounded text-text-muted hover:text-text-primary disabled:opacity-30"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setOverrideItemId(item.localId)}
                              title="Individual size/position adjustment"
                              className="p-1 rounded text-text-muted hover:text-accent"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReplaceTargetId(item.localId);
                                replaceInputRef.current?.click();
                              }}
                              title="Replace image"
                              className="p-1 rounded text-text-muted hover:text-text-primary"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : null}
                        {item.project?.id ? (
                          <Link
                            href={`/editor/${item.project.id}`}
                            className="btn-outline !py-1 !px-2 text-[11px]"
                          >
                            <ExternalLink className="w-3 h-3" /> Edit
                          </Link>
                        ) : null}
                        {!running ? (
                          <button
                            type="button"
                            onClick={() => removeItem(item.localId)}
                            className="p-1 rounded text-text-muted hover:text-red-600"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Individual Image Override Modal */}
      {overrideItem ? (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-text-primary truncate">
                Individual Override — {overrideItem.name}
              </h3>
              <button type="button" onClick={() => setOverrideItemId(null)} className="p-1 text-text-muted">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-text-secondary">
              Adjust scale or alignment just for this image without affecting the rest of the batch.
            </p>
            {(() => {
              const cur = overrideItem.overrideTransform || { ...transform };
              const updateOv = (patch) =>
                setItems((prev) =>
                  prev.map((it) =>
                    it.localId === overrideItem.localId
                      ? { ...it, overrideTransform: { ...cur, ...patch } }
                      : it
                  )
                );
              return (
                <div className="space-y-3">
                  <label className="block text-xs text-text-secondary">
                    Size ({Math.round(cur.scale * 100)}%)
                    <input
                      type="range"
                      min={0.45}
                      max={1.25}
                      step={0.05}
                      value={cur.scale}
                      onChange={(e) => updateOv({ scale: Number(e.target.value) })}
                      className="w-full accent-[#0284C7]"
                    />
                  </label>
                  <label className="block text-xs text-text-secondary">
                    Move Left / Right ({Math.round(cur.x * 100)}%)
                    <input
                      type="range"
                      min={-0.3}
                      max={0.3}
                      step={0.02}
                      value={cur.x}
                      onChange={(e) => updateOv({ x: Number(e.target.value) })}
                      className="w-full accent-[#0284C7]"
                    />
                  </label>
                  <label className="block text-xs text-text-secondary">
                    Move Up / Down ({Math.round(cur.y * 100)}%)
                    <input
                      type="range"
                      min={-0.3}
                      max={0.3}
                      step={0.02}
                      value={cur.y}
                      onChange={(e) => updateOv({ y: Number(e.target.value) })}
                      className="w-full accent-[#0284C7]"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-text-primary">
                    <span>Flip Horizontally</span>
                    <input
                      type="checkbox"
                      checked={Boolean(cur.flipX)}
                      onChange={(e) => updateOv({ flipX: e.target.checked })}
                      className="accent-[#0284C7] w-4 h-4"
                    />
                  </label>
                </div>
              );
            })()}
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  setItems((prev) =>
                    prev.map((it) =>
                      it.localId === overrideItem.localId ? { ...it, overrideTransform: null } : it
                    )
                  );
                  setOverrideItemId(null);
                }}
                className="text-xs text-text-secondary hover:underline"
              >
                Use Batch Default
              </button>
              <button type="button" onClick={() => setOverrideItemId(null)} className="btn-primary !py-1.5 text-xs">
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
