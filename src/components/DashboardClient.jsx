'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Upload,
  Car,
  Bike,
  FolderOpen,
  CheckCircle2,
  User,
  ArrowRight,
  Loader2,
  Scissors,
} from 'lucide-react';
import BeforeAfterSlider from './BeforeAfterSlider';
import { useToast } from './ToastProvider';

export default function DashboardClient({ initialUser, initialProjects, storyBanner = null }) {
  const router = useRouter();
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  const [user, setUser] = useState(initialUser);
  const [projects] = useState(initialProjects || []);
  const [selectedVehicle, setSelectedVehicle] = useState('car');
  const [uploading, setUploading] = useState(false);
  const [progressInfo, setProgressInfo] = useState({ percent: 0, detail: '' });
  const [dragActive, setDragActive] = useState(false);
  const [showcaseType, setShowcaseType] = useState('car');

  const workingProjects = projects.filter((p) => p.status === 'working');
  const completedProjects = projects.filter((p) => p.status === 'completed');
  const recentWithImages = projects.filter((p) => p.cutoutUrl || p.finalUrl).slice(0, 6);
  const usage = user.usage;

  const processFile = async (file, vehicleOverride) => {
    if (!file) return;
    const vType = vehicleOverride || selectedVehicle;
    const jobId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    setUploading(true);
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
            detail: pdata.progress.detail || 'Processing locally...',
          });
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 350);

    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('vehicleType', vType);
      fd.append('jobId', jobId);

      const res = await fetch('/api/remove-bg', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Background removal failed.');

      if (data.usage) {
        setUser((prev) => ({ ...prev, usage: data.usage }));
      }

      const l2Label = data.ai?.layer2?.alphaMattingApplied
        ? 'RGB Alpha Matting'
        : 'Hard-Edge Refinement';
      toast({
        title: 'Background removed',
        description: `${l2Label} completed in ${(data.ai.processingMs / 1000).toFixed(1)}s`,
      });
      router.push(`/editor/${data.project.id}`);
    } catch (err) {
      toast({ title: 'Processing failed', description: err.message, variant: 'error' });
    } finally {
      clearInterval(pollTimer);
      setUploading(false);
      setProgressInfo({ percent: 0, detail: '' });
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) processFile(file, selectedVehicle);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    if (uploading) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) processFile(file, selectedVehicle);
  };

  return (
    <div className="bg-bg-subtle min-h-[calc(100vh-4rem)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="hidden"
          data-testid="dashboard-file-input"
        />

        {/* Top TEAM SQUAREWORK Brand Intro (editable from Admin -> Homepage Editor) */}
        {storyBanner?.show !== false ? (
          <div className="studio-panel p-5 sm:p-6 bg-white space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="section-label">
                {storyBanner?.label || 'TEAM SQUAREWORK · Serving the Automotive Industry Since 2015'}
              </p>
              {storyBanner?.quote || !storyBanner ? (
                <span className="text-xs font-display font-bold text-accent">
                  {storyBanner?.quote || '“Better Images. Less Time. Lower Costs. Higher Profit Potential.”'}
                </span>
              ) : null}
            </div>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed whitespace-pre-line">
              {storyBanner?.text ||
                'TEAM SQUAREWORK has been serving the automotive industry since 2015, providing car image editing services and working with multiple car dealerships. Building on that experience, we created TSW Auto AI—an AI-powered platform designed to help dealerships save time, improve marketing, and unlock more profit potential. With smarter AI car image editing, faster turnaround, and professional visuals, TSW Auto AI helps automotive businesses showcase vehicles better, attract attention, and create more opportunities for sales.'}
            </p>
          </div>
        ) : null}

        {/* Top Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1">
            <p className="section-label">Workspace</p>
            <h1 className="font-display font-bold text-3xl text-text-primary">
              Welcome back, {user.name.split(' ')[0]}
            </h1>
            <p className="text-sm text-text-secondary">
              Choose Car or Bike and drop any photo to generate a studio-ready cutout.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="btn-primary"
              data-testid="dashboard-upload-btn"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {uploading ? 'Removing Background...' : 'Upload Image'}
            </button>
            <Link href="/bulk" className="btn-outline" data-testid="dashboard-bulk-link">
              Bulk Studio
            </Link>
            <Link href="/profile" className="btn-outline">
              <User className="w-4 h-4" />
              Profile
            </Link>
          </div>
        </div>

        {/* Upload Dropzone + Usage Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 studio-panel p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-gray-100 border border-gray-200">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setSelectedVehicle('car')}
                  data-testid="category-car-btn"
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    selectedVehicle === 'car'
                      ? 'bg-[#0B0D12] text-white'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <Car className="w-4 h-4" />
                  Car
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setSelectedVehicle('bike')}
                  data-testid="category-bike-btn"
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    selectedVehicle === 'bike'
                      ? 'bg-[#0B0D12] text-white'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <Bike className="w-4 h-4" />
                  Bike / Motorcycle
                </button>
              </div>
              <span className="text-xs font-mono text-text-muted">JPG · PNG · WEBP up to 25 MB</span>
            </div>

            {/* Clean Drag & Drop Upload Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => !uploading && fileInputRef.current?.click()}
              className={`rounded-xl border-2 border-dashed p-10 text-center cursor-pointer transition-colors ${
                dragActive
                  ? 'border-accent bg-accent-soft'
                  : 'border-gray-300 bg-bg-subtle hover:border-gray-400'
              }`}
            >
              <div className="w-12 h-12 mx-auto rounded-xl bg-white border border-gray-200 flex items-center justify-center text-accent mb-3">
                {uploading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Upload className="w-5 h-5" />
                )}
              </div>
              <p className="font-display font-semibold text-base text-text-primary">
                {uploading
                  ? `Three-Layer Local AI Processing (${progressInfo.percent || 10}%)`
                  : `Drop a ${selectedVehicle === 'bike' ? 'motorcycle' : 'car'} photo here, or click to browse`}
              </p>
              <p className="text-xs text-text-secondary mt-1">
                {uploading
                  ? progressInfo.detail || 'Isolating vehicle edges into a transparent PNG...'
                  : 'Background is removed automatically — then replace with any studio or custom backdrop.'}
              </p>
              {uploading ? (
                <div className="max-w-md mx-auto mt-4">
                  <div className="h-2 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className="h-full bg-accent transition-all duration-300"
                      style={{ width: `${Math.max(6, Math.min(100, progressInfo.percent || 8))}%` }}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* Usage & Entitlement Panel */}
          <div className="lg:col-span-4 studio-panel p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-1.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-text-muted">
                Usage &amp; Entitlement
              </p>
              <div className="flex items-baseline justify-between gap-2">
                <p
                  className="font-display font-bold text-2xl text-text-primary"
                  data-testid="free-remaining"
                >
                  {usage.isUnlimited
                    ? 'Unlimited Free'
                    : `${usage.remainingFreeImages} / ${usage.freeLimit} Free Left`}
                </p>
                <span className="text-xs font-mono text-accent">
                  {usage.isUnlimited ? 'Full HD' : '$0.29 / img'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 py-4 border-y border-gray-200">
              <div>
                <p className="text-[11px] text-text-muted">Processed</p>
                <p className="font-mono text-lg font-semibold text-text-primary" data-testid="usage-total">
                  {usage.totalImagesProcessed}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-muted">Billable</p>
                <p
                  className="font-mono text-lg font-semibold text-text-primary"
                  data-testid="usage-billable-count"
                >
                  {usage.billableImagesCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-text-muted">Tracked ($)</p>
                <p
                  className="font-mono text-lg font-semibold text-accent"
                  data-testid="usage-billable-usd"
                >
                  ${usage.billableAmountUsd}
                </p>
              </div>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              {usage.isUnlimited
                ? 'Your account has unlimited free AI background removals and Full HD exports enabled.'
                : 'First 2 images are free (up to 500 KB download). After 2 images, usage is tracked at $0.29/image with Full HD unlocked.'}
            </p>
          </div>
        </div>

        {/* Two Project Folders */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Link
            href="/projects?folder=working"
            className="studio-panel p-5 flex items-center justify-between hover:border-gray-400 transition-colors"
          >
            <div className="flex items-center gap-4">
              <span className="w-10 h-10 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-accent">
                <FolderOpen className="w-5 h-5" />
              </span>
              <div>
                <p className="font-display font-semibold text-text-primary">Working Projects</p>
                <p className="text-xs text-text-secondary">
                  {workingProjects.length} active {workingProjects.length === 1 ? 'project' : 'projects'}
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-text-muted" />
          </Link>

          <Link
            href="/projects?folder=completed"
            className="studio-panel p-5 flex items-center justify-between hover:border-gray-400 transition-colors"
          >
            <div className="flex items-center gap-4">
              <span className="w-10 h-10 rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-accent">
                <CheckCircle2 className="w-5 h-5" />
              </span>
              <div>
                <p className="font-display font-semibold text-text-primary">Completed Projects</p>
                <p className="text-xs text-text-secondary">
                  {completedProjects.length} finished {completedProjects.length === 1 ? 'project' : 'projects'}
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-text-muted" />
          </Link>
        </div>

        {/* Recent Images */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-lg text-text-primary">Recent Images</h2>
            <Link href="/projects" className="text-xs font-medium text-accent hover:underline">
              View all projects
            </Link>
          </div>

          {recentWithImages.length === 0 ? (
            <div className="studio-panel p-10 text-center space-y-2.5">
              <Scissors className="w-6 h-6 text-text-muted mx-auto" />
              <p className="text-sm text-text-secondary">
                No vehicles processed yet. Upload your first car or bike above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {recentWithImages.map((project) => (
                <Link
                  key={project.id}
                  href={`/editor/${project.id}`}
                  className="studio-panel overflow-hidden hover:border-gray-400 transition-colors group"
                >
                  <div className="aspect-[16/10] checkerboard relative overflow-hidden">
                    <img
                      src={project.finalUrl || project.cutoutUrl}
                      alt={project.name}
                      loading="lazy"
                      className="w-full h-full object-contain p-2"
                    />
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-white/90 text-text-primary border border-gray-200">
                      {project.vehicleType}
                    </span>
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-[#0B0D12] text-white">
                      {project.status}
                    </span>
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-2 bg-white">
                    <p className="text-sm font-medium text-text-primary truncate">{project.name}</p>
                    <span className="text-xs font-medium text-accent shrink-0 group-hover:underline">
                      Open
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Before / After Automotive Showcase */}
        <section className="space-y-4 pt-6 border-t border-gray-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-lg text-text-primary">
                Before / After Showcase
              </h2>
              <p className="text-xs text-text-secondary">
                Real local AI cutouts composited onto TSW Auto AI studio backdrops.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-gray-200">
              <button
                type="button"
                onClick={() => setShowcaseType('car')}
                className={`px-3 py-1 rounded-md text-xs font-medium ${
                  showcaseType === 'car'
                    ? 'bg-[#0B0D12] text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Car Example
              </button>
              <button
                type="button"
                onClick={() => setShowcaseType('bike')}
                className={`px-3 py-1 rounded-md text-xs font-medium ${
                  showcaseType === 'bike'
                    ? 'bg-[#0B0D12] text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Bike Example
              </button>
            </div>
          </div>

          <div className="max-w-3xl">
            <BeforeAfterSlider
              key={showcaseType}
              beforeImage={
                showcaseType === 'car'
                  ? '/images/showcase/dealer-bmw-before.webp'
                  : '/images/showcase/bike-livewire-before.webp'
              }
              afterImage={
                showcaseType === 'car'
                  ? '/images/showcase/dealer-bmw-after.webp'
                  : '/images/showcase/bike-livewire-after.webp'
              }
              beforeLabel="ORIGINAL"
              afterLabel="TSW AUTO AI"
              caption={
                showcaseType === 'car'
                  ? 'BMW X1 SUV — Dealership Service Bay to Kia Lallier Vimont LED Showroom'
                  : 'Harley-Davidson LiveWire — Canyon Sunset Highway'
              }
              aspectClass={showcaseType === 'car' ? 'aspect-[4/3]' : 'aspect-[16/10]'}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
