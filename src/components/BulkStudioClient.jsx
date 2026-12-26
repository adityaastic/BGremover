'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  Upload,
  Layers,
  Car,
  Bike,
  Play,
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
} from 'lucide-react';
import {
  BUILTIN_BACKGROUNDS,
  BACKGROUND_CATEGORIES,
  getBuiltinBackgroundById,
} from '@/lib/backgrounds';
import { useToast } from './ToastProvider';

const MAX_BATCH_FILES = 20;

export default function BulkStudioClient({ initialUser }) {
  const { toast } = useToast();
  const filesInputRef = useRef(null);
  const customBgInputRef = useRef(null);
  const logoInputRef = useRef(null);

  const [usage, setUsage] = useState(initialUser.usage);
  const [vehicleType, setVehicleType] = useState('car');
  const [bgType, setBgType] = useState('preset');
  const [bgId, setBgId] = useState('kia-lallier-vimont');
  const [bgCategory, setBgCategory] = useState('Dealership');
  const [customBgUrl, setCustomBgUrl] = useState('');
  const [uploadingBg, setUploadingBg] = useState(false);

  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 0.85, flipX: false });
  const [realism, setRealism] = useState({
    shadowIntensity: 75,
    reflectionIntensity: 35,
    matchLighting: true,
  });
  const [branding, setBranding] = useState(
    initialUser?.branding || {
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
    }
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [format, setFormat] = useState('jpeg');

  const [items, setItems] = useState([]);
  const [running, setRunning] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const activePreset = bgType === 'preset' ? getBuiltinBackgroundById(bgId) : null;
  const completedItems = items.filter((it) => it.status === 'done' && it.project?.id);

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []).filter((f) =>
      /\.(jpe?g|png|webp)$/i.test(f.name)
    );
    if (incoming.length === 0) {
      toast({ title: 'No valid images', description: 'Select JPG, PNG, or WEBP files.', variant: 'error' });
      return;
    }

    setItems((prev) => {
      const remainingSlots = Math.max(0, MAX_BATCH_FILES - prev.length);
      const picked = incoming.slice(0, remainingSlots).map((file) => ({
        localId: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        name: file.name,
        previewUrl: URL.createObjectURL(file),
        status: 'queued', // 'queued' | 'processing' | 'done' | 'error'
        percent: 0,
        detail: 'Waiting in batch queue',
        project: null,
        error: '',
      }));
      if (incoming.length > remainingSlots) {
        toast({
          title: `Maximum ${MAX_BATCH_FILES} images per batch`,
          description: `Added ${picked.length} images.`,
        });
      }
      return [...prev, ...picked];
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
      toast({ title: 'Custom batch background ready' });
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
      toast({ title: 'Dealership logo uploaded' });
    } catch (err) {
      toast({ title: 'Logo upload failed', description: err.message, variant: 'error' });
    } finally {
      setUploadingLogo(false);
    }
  };

  const removeItem = (localId) => {
    if (running) return;
    setItems((prev) => prev.filter((it) => it.localId !== localId));
  };

  const runBatch = async () => {
    const pending = items.filter((it) => it.status === 'queued' || it.status === 'error');
    if (pending.length === 0) {
      toast({ title: 'Add images first', variant: 'error' });
      return;
    }

    setRunning(true);
    const batchId = `batch_${Date.now()}`;
    let okCount = 0;

    for (const item of pending) {
      const jobId = `bulk_${item.localId}`;
      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId
            ? { ...x, status: 'processing', percent: 8, detail: 'Starting 3-layer local AI...', error: '' }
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
                      detail: pdata.progress.detail || 'Processing...',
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
        fd.append('customBackgroundUrl', customBgUrl);
        fd.append('transform', JSON.stringify(transform));
        fd.append('realism', JSON.stringify(realism));
        fd.append('branding', JSON.stringify(branding));
        fd.append('format', format);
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
    toast({
      title: `Batch complete (${okCount}/${pending.length})`,
      description: 'All processed vehicles are saved to Working Projects and ready for ZIP download.',
    });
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
        throw new Error(errData.error || 'ZIP download failed.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tsw_auto_ai_batch_${ids.length}_vehicles.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({ title: `Downloaded ZIP (${ids.length} images)` });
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
            <p className="section-label">Consistent Bulk Dealership Pipeline</p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-text-primary">
              Bulk Batch Studio
            </h1>
            <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
              Apply the exact same showroom backdrop, scale, natural floor shadows, reflections, and dealership branding across up to {MAX_BATCH_FILES} vehicles in one run.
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
                {downloadingZip ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                Download All as ZIP ({completedItems.length})
              </button>
            ) : null}
          </div>
        </div>

        {/* Main 2-Column Bulk Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: Shared Consistent Template Settings */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="studio-panel p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-text-primary">
                  1. Shared Showroom Template
                </h2>
                <Layers className="w-4 h-4 text-accent" />
              </div>

              {/* Vehicle Type */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={running}
                  onClick={() => setVehicleType('car')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                    vehicleType === 'car'
                      ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                      : 'bg-white text-text-secondary border-gray-200'
                  }`}
                >
                  <Car className="w-3.5 h-3.5" /> Cars
                </button>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => setVehicleType('bike')}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                    vehicleType === 'bike'
                      ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                      : 'bg-white text-text-secondary border-gray-200'
                  }`}
                >
                  <Bike className="w-3.5 h-3.5" /> Bikes
                </button>
              </div>

              {/* Transparent / Custom BG */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={running}
                  onClick={() => {
                    setBgType('transparent');
                    setBgId('');
                  }}
                  className={`py-2 px-2.5 rounded-lg text-xs font-medium border ${
                    bgType === 'transparent'
                      ? 'border-accent bg-accent-soft text-accent font-semibold'
                      : 'border-gray-200 bg-white text-text-secondary'
                  }`}
                >
                  Transparent PNG
                </button>
                <button
                  type="button"
                  disabled={running || uploadingBg}
                  onClick={() => customBgInputRef.current?.click()}
                  className="btn-outline !py-2 !px-2.5 text-xs"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  {uploadingBg ? 'Uploading...' : 'Custom BG'}
                </button>
              </div>

              {/* Category Filter + Showroom Presets */}
              <div className="flex flex-wrap gap-1">
                {BACKGROUND_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setBgCategory(cat)}
                    className={`px-2 py-1 rounded text-[10px] font-medium border ${
                      bgCategory === cat
                        ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                        : 'bg-white text-text-secondary border-gray-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {BUILTIN_BACKGROUNDS.filter(
                  (bg) => bgCategory === 'All' || bg.category === bgCategory
                ).map((bg) => {
                  const selected = bgType === 'preset' && bgId === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      disabled={running}
                      onClick={() => {
                        setBgType('preset');
                        setBgId(bg.id);
                      }}
                      className={`text-left rounded-lg overflow-hidden border ${
                        selected ? 'border-accent ring-1 ring-accent' : 'border-gray-200'
                      }`}
                    >
                      <div className="aspect-[16/10] bg-gray-100">
                        <img src={bg.url} alt={bg.name} loading="lazy" className="w-full h-full object-cover" />
                      </div>
                      <p className="px-1.5 py-1 text-[10px] font-medium text-text-primary truncate bg-white">
                        {bg.name}
                      </p>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-text-secondary">
                Active backdrop:{' '}
                <strong className="text-text-primary">
                  {bgType === 'transparent'
                    ? 'Transparent PNG'
                    : bgType === 'custom'
                      ? 'Custom Uploaded Background'
                      : activePreset?.name || 'Dealership Showroom'}
                </strong>
              </p>
            </div>

            {/* Standardized Scale, Shadows, Reflections & Lighting */}
            <div className="studio-panel p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-text-primary inline-flex items-center gap-1.5">
                  <Sun className="w-4 h-4 text-accent" /> 2. Framing &amp; Realism Lock
                </h2>
                <button
                  type="button"
                  onClick={() => setTransform((p) => ({ ...p, flipX: !p.flipX }))}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border ${
                    transform.flipX
                      ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                      : 'bg-white text-text-secondary border-gray-200'
                  }`}
                >
                  <FlipHorizontal2 className="w-3 h-3" /> Flip All
                </button>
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
                    disabled={running}
                    onClick={() => setTransform((prev) => ({ ...prev, scale: p.s }))}
                    className={`py-1.5 rounded text-[10px] font-medium border ${
                      Math.abs(transform.scale - p.s) < 0.02
                        ? 'bg-accent-soft border-accent text-accent font-semibold'
                        : 'bg-white border-gray-200 text-text-secondary'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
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
                  className="w-full accent-[#0284C7]"
                />
              </div>

              <label className="flex items-center justify-between text-xs text-text-secondary cursor-pointer">
                <span>Match Showroom Lighting</span>
                <input
                  type="checkbox"
                  checked={realism.matchLighting}
                  onChange={(e) =>
                    setRealism((prev) => ({ ...prev, matchLighting: e.target.checked }))
                  }
                  className="accent-[#0284C7] w-4 h-4"
                />
              </label>

              <div className="flex items-center justify-between pt-2 border-t border-gray-200 text-xs">
                <span className="text-text-secondary">Output Format</span>
                <div className="inline-flex gap-1">
                  {['jpeg', 'png'].map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono uppercase border ${
                        format === fmt
                          ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                          : 'bg-white text-text-secondary border-gray-200'
                      }`}
                    >
                      {fmt === 'jpeg' ? 'JPG' : 'PNG'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Custom Dealership Branding */}
            <div className="studio-panel p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-text-primary inline-flex items-center gap-1.5">
                  <BadgeCheck className="w-4 h-4 text-accent" /> 3. Custom Branding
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
                    {uploadingLogo
                      ? 'Uploading Logo...'
                      : branding.logoUrl
                        ? 'Change Dealership Logo'
                        : 'Upload Dealership Logo'}
                  </button>

                  <label className="flex items-center justify-between text-xs text-text-secondary cursor-pointer">
                    <span>Include Footer Contact Bar</span>
                    <input
                      type="checkbox"
                      checked={Boolean(branding.bannerEnabled)}
                      onChange={(e) =>
                        setBranding((p) => ({ ...p, bannerEnabled: e.target.checked }))
                      }
                      className="accent-[#0284C7] w-4 h-4"
                    />
                  </label>

                  {branding.bannerEnabled ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        placeholder="Dealership Name"
                        value={branding.dealershipName || ''}
                        onChange={(e) =>
                          setBranding((p) => ({ ...p, dealershipName: e.target.value }))
                        }
                        className="digi-input !py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Website (e.g. yourdealer.com)"
                        value={branding.website || ''}
                        onChange={(e) => setBranding((p) => ({ ...p, website: e.target.value }))}
                        className="digi-input !py-1.5 text-xs"
                      />
                      <div className="flex items-center gap-2">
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
                          onChange={(e) =>
                            setBranding((p) => ({ ...p, accentColor: e.target.value }))
                          }
                          className="w-8 h-8 rounded border border-gray-200 cursor-pointer"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="text-xs text-text-muted">
                  Enable to stamp your dealership logo and contact footer identically on every batch image.
                </p>
              )}
            </div>
          </aside>

          {/* RIGHT: Dropzone, Queue & Live Results */}
          <section className="lg:col-span-8 space-y-5">
            {/* Multi-file Dropzone */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!running) addFiles(e.dataTransfer?.files);
              }}
              onClick={() => !running && filesInputRef.current?.click()}
              className="studio-panel p-8 border-2 border-dashed border-gray-300 hover:border-gray-400 text-center cursor-pointer transition-colors space-y-2.5"
            >
              <div className="w-11 h-11 mx-auto rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-accent">
                <Upload className="w-5 h-5" />
              </div>
              <p className="font-display font-semibold text-base text-text-primary">
                Drop up to {MAX_BATCH_FILES} vehicle photos here, or click to select multiple files
              </p>
              <p className="text-xs text-text-secondary">
                Every vehicle is automatically trimmed, centered, grounded with natural shadows &amp; reflections, and branded identically.
              </p>
            </div>

            {/* Action Bar */}
            {items.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-gray-200 rounded-xl px-4 py-3">
                <p className="text-xs font-mono text-text-secondary">
                  Queue: <strong className="text-text-primary">{items.length}</strong> · Completed:{' '}
                  <strong className="text-accent">{completedItems.length}</strong>
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => setItems([])}
                    className="btn-outline !py-1.5 !px-3 text-xs"
                  >
                    Clear Queue
                  </button>
                  <button
                    type="button"
                    disabled={running || items.every((i) => i.status === 'done')}
                    onClick={runBatch}
                    data-testid="bulk-start-btn"
                    className="btn-primary !py-1.5 !px-4 text-xs"
                  >
                    {running ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    {running
                      ? 'Processing Batch...'
                      : `Process Batch (${items.filter((i) => i.status !== 'done').length})`}
                  </button>
                </div>
              </div>
            ) : null}

            {/* Batch Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {items.map((item) => (
                <div
                  key={item.localId}
                  data-testid="bulk-item-card"
                  className="studio-panel overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] checkerboard relative bg-gray-100 overflow-hidden">
                    <img
                      src={item.project?.finalUrl || item.previewUrl}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                    <span
                      className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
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

                    {item.status === 'processing' ? (
                      <div className="absolute inset-x-0 bottom-0 bg-white/90 px-3 py-2 space-y-1">
                        <p className="text-[10px] font-medium text-text-primary truncate">
                          {item.detail}
                        </p>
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
                    <div className="flex items-center gap-1.5 shrink-0">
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
                          className="p-1.5 rounded-lg text-text-muted hover:text-red-600 hover:bg-red-50"
                          title="Remove from queue"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
