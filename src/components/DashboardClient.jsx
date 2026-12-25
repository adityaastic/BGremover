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

export default function DashboardClient({ initialUser, initialProjects }) {
  const router = useRouter();
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  const [user, setUser] = useState(initialUser);
  const [projects] = useState(initialProjects || []);
  const [selectedVehicle, setSelectedVehicle] = useState('car');
  const [uploading, setUploading] = useState(false);
  const [showcaseType, setShowcaseType] = useState('car');

  const workingProjects = projects.filter((p) => p.status === 'working');
  const completedProjects = projects.filter((p) => p.status === 'completed');
  const recentWithImages = projects.filter((p) => p.cutoutUrl || p.finalUrl).slice(0, 6);
  const usage = user.usage;

  const triggerUpload = (vehicleType) => {
    setSelectedVehicle(vehicleType);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('vehicleType', selectedVehicle);

      const res = await fetch('/api/remove-bg', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Background removal failed.');

      if (data.usage) {
        setUser((prev) => ({ ...prev, usage: data.usage }));
      }

      toast({
        title: 'Background removed',
        description: `Processed locally in ${(data.ai.processingMs / 1000).toFixed(1)}s`,
      });
      router.push(`/editor/${data.project.id}`);
    } catch (err) {
      toast({ title: 'Processing failed', description: err.message, variant: 'error' });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="hidden"
        data-testid="dashboard-file-input"
      />

      {/* Top Row: Greeting + Primary Upload + Quota */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1">
          <p className="section-label">Dashboard</p>
          <h1 className="font-display font-bold text-3xl text-white">
            Welcome, {user.name.split(' ')[0]}
          </h1>
          <p className="text-sm text-text-secondary">
            Select Car or Bike and upload an image to remove its background automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={uploading}
            onClick={() => triggerUpload(selectedVehicle)}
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
          <Link href="/profile" className="btn-outline">
            <User className="w-4 h-4" />
            Profile
          </Link>
        </div>
      </div>

      {/* Category Picker + Usage Meter */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 studio-panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-base text-white">
              Start with Vehicle Category
            </h2>
            <span className="text-xs font-mono text-text-muted">JPG · PNG · WEBP</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              disabled={uploading}
              onClick={() => triggerUpload('car')}
              data-testid="category-car-btn"
              className={`group text-left p-5 rounded-xl border transition-colors ${
                selectedVehicle === 'car'
                  ? 'border-accent/50 bg-accent/[0.06]'
                  : 'border-white/[0.08] bg-bg-surface hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="w-10 h-10 rounded-lg bg-white/[0.06] flex items-center justify-center text-accent">
                  <Car className="w-5 h-5" />
                </span>
                <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-white transition-colors" />
              </div>
              <p className="font-display font-semibold text-white">Car</p>
              <p className="text-xs text-text-secondary mt-1">
                Coupes, sedans, SUVs, dealership inventory
              </p>
            </button>

            <button
              type="button"
              disabled={uploading}
              onClick={() => triggerUpload('bike')}
              data-testid="category-bike-btn"
              className={`group text-left p-5 rounded-xl border transition-colors ${
                selectedVehicle === 'bike'
                  ? 'border-accent/50 bg-accent/[0.06]'
                  : 'border-white/[0.08] bg-bg-surface hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="w-10 h-10 rounded-lg bg-white/[0.06] flex items-center justify-center text-accent">
                  <Bike className="w-5 h-5" />
                </span>
                <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-white transition-colors" />
              </div>
              <p className="font-display font-semibold text-white">Bike / Motorcycle</p>
              <p className="text-xs text-text-secondary mt-1">
                Superbikes, cruisers, scooters, custom builds
              </p>
            </button>
          </div>
        </div>

        {/* Free Trial & $0.29 Usage Tracker */}
        <div className="lg:col-span-5 studio-panel p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-wider text-text-muted">
              Usage & Entitlement
            </p>
            <div className="flex items-baseline justify-between">
              <p className="font-display font-bold text-2xl text-white" data-testid="free-remaining">
                {usage.isUnlimited
                  ? 'Unlimited Free'
                  : `${usage.remainingFreeImages} / ${usage.freeLimit} Free Left`}
              </p>
              <span className="text-xs font-mono text-accent">
                {usage.isUnlimited ? 'Full HD Unlocked' : '$0.29 / img after'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/[0.07]">
            <div>
              <p className="text-[11px] text-text-muted">Processed</p>
              <p className="font-mono text-base font-semibold text-white" data-testid="usage-total">
                {usage.totalImagesProcessed}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-text-muted">Billable</p>
              <p className="font-mono text-base font-semibold text-white" data-testid="usage-billable-count">
                {usage.billableImagesCount}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-text-muted">Tracked ($)</p>
              <p className="font-mono text-base font-semibold text-accent" data-testid="usage-billable-usd">
                ${usage.billableAmountUsd}
              </p>
            </div>
          </div>

          <p className="text-xs text-text-muted leading-relaxed">
            {usage.isUnlimited
              ? 'Your account has unlimited free AI background removals and Full HD exports enabled.'
              : 'First 2 images are free (up to 500 KB download). After 2 images, usage is tracked at $0.29/image with HD export unlocked (payment bypassed during preview).'}
          </p>
        </div>
      </div>

      {/* Project Folders Summary: ONLY Working Projects & Completed Projects */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Link
          href="/projects?folder=working"
          className="studio-panel p-5 flex items-center justify-between hover:border-white/20 transition-colors"
        >
          <div className="flex items-center gap-4">
            <span className="w-10 h-10 rounded-lg bg-white/[0.05] flex items-center justify-center text-accent">
              <FolderOpen className="w-5 h-5" />
            </span>
            <div>
              <p className="font-display font-semibold text-white">Working Projects</p>
              <p className="text-xs text-text-secondary">
                {workingProjects.length} active {workingProjects.length === 1 ? 'project' : 'projects'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-text-muted" />
        </Link>

        <Link
          href="/projects?folder=completed"
          className="studio-panel p-5 flex items-center justify-between hover:border-white/20 transition-colors"
        >
          <div className="flex items-center gap-4">
            <span className="w-10 h-10 rounded-lg bg-white/[0.05] flex items-center justify-center text-accent">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <div>
              <p className="font-display font-semibold text-white">Completed Projects</p>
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
          <h2 className="font-display font-semibold text-lg text-white">Recent Images</h2>
          <Link href="/projects" className="text-xs text-accent hover:underline">
            View all projects
          </Link>
        </div>

        {recentWithImages.length === 0 ? (
          <div className="studio-panel p-10 text-center space-y-3">
            <Scissors className="w-7 h-7 text-text-muted mx-auto" />
            <p className="text-sm text-text-secondary">
              No vehicles processed yet. Upload your first car or bike photo above.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentWithImages.map((project) => (
              <Link
                key={project.id}
                href={`/editor/${project.id}`}
                className="studio-panel overflow-hidden hover:border-white/20 transition-colors group"
              >
                <div className="aspect-[16/10] checkerboard relative overflow-hidden">
                  <img
                    src={project.finalUrl || project.cutoutUrl}
                    alt={project.name}
                    className="w-full h-full object-contain p-2"
                  />
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-bg/85 text-text-secondary border border-white/10">
                    {project.vehicleType}
                  </span>
                  <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-bg/85 text-accent border border-white/10">
                    {project.status}
                  </span>
                </div>
                <div className="p-3.5 flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-white truncate">{project.name}</p>
                  <span className="text-xs text-accent shrink-0 group-hover:underline">Open</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Before / After Automotive Showcase (Cars & Bikes Only) */}
      <section className="space-y-4 pt-2 border-t border-white/[0.07]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-lg text-white">
              Before / After Showcase
            </h2>
            <p className="text-xs text-text-secondary">
              Real local AI cutouts placed onto TSW Auto AI studio backdrops.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-bg-card border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setShowcaseType('car')}
              className={`px-3 py-1 rounded-md text-xs font-medium ${
                showcaseType === 'car'
                  ? 'bg-accent text-[#06090F] font-semibold'
                  : 'text-text-secondary hover:text-white'
              }`}
            >
              Car Example
            </button>
            <button
              type="button"
              onClick={() => setShowcaseType('bike')}
              className={`px-3 py-1 rounded-md text-xs font-medium ${
                showcaseType === 'bike'
                  ? 'bg-accent text-[#06090F] font-semibold'
                  : 'text-text-secondary hover:text-white'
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
                ? '/images/autocut/car-before.jpg'
                : '/images/autocut/bike-before.jpg'
            }
            afterImage={
              showcaseType === 'car'
                ? '/images/autocut/car-after.jpg'
                : '/images/autocut/bike-after.jpg'
            }
            beforeLabel="ORIGINAL"
            afterLabel="TSW AUTO AI"
            caption={
              showcaseType === 'car'
                ? 'Car Cutout + Obsidian Showroom'
                : 'Motorcycle Cutout + Pure White Studio'
            }
            aspectClass="aspect-[16/10]"
          />
        </div>
      </section>
    </div>
  );
}
