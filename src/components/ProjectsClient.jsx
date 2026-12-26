'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  FolderOpen,
  CheckCircle2,
  Plus,
  Pencil,
  Trash2,
  Download,
  ArrowRight,
  RotateCcw,
  Loader2,
  Car,
  Bike,
  Check,
  X,
  Copy,
} from 'lucide-react';
import { useToast } from './ToastProvider';

export default function ProjectsClient({ initialProjects, isUnlimited = false }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const initialFolder = searchParams.get('folder') === 'completed' ? 'completed' : 'working';
  const [folder, setFolder] = useState(initialFolder);
  const [projects, setProjects] = useState(initialProjects || []);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newVehicleType, setNewVehicleType] = useState('car');
  const [showCreate, setShowCreate] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const working = projects.filter((p) => p.status === 'working');
  const completed = projects.filter((p) => p.status === 'completed');
  const visible = folder === 'completed' ? completed : working;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim(), vehicleType: newVehicleType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create project.');
      setProjects((prev) => [data.project, ...prev]);
      setNewName('');
      setShowCreate(false);
      setFolder('working');
      toast({ title: 'Project created in Working Projects' });
    } catch (err) {
      toast({ title: 'Error', description: err.message, variant: 'error' });
    } finally {
      setCreating(false);
    }
  };

  const handleRename = async (id) => {
    if (!renameValue.trim()) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: renameValue.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Rename failed.');
      setProjects((prev) => prev.map((p) => (p.id === id ? data.project : p)));
      setRenamingId(null);
      toast({ title: 'Project renamed' });
    } catch (err) {
      toast({ title: 'Error', description: err.message, variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStatus = async (project) => {
    const nextStatus = project.status === 'working' ? 'completed' : 'working';
    setBusyId(project.id);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Status update failed.');
      setProjects((prev) => prev.map((p) => (p.id === project.id ? data.project : p)));
      toast({
        title:
          nextStatus === 'completed'
            ? 'Moved to Completed Projects'
            : 'Moved back to Working Projects',
      });
    } catch (err) {
      toast({ title: 'Error', description: err.message, variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (project) => {
    if (!project.cutoutUrl) {
      router.push(`/editor/${project.id}`);
      return;
    }
    setBusyId(project.id);
    try {
      const quality = isUnlimited || !project.isFreeQuota ? 'hd' : '500kb';
      const res = await fetch(`/api/projects/${project.id}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quality,
          format: project.backgroundType === 'transparent' ? 'png' : 'jpeg',
          saveFinal: false,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Download failed.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_${quality}.${
        project.backgroundType === 'transparent' ? 'png' : 'jpg'
      }`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({ title: `Downloaded (${Math.round(blob.size / 1024)} KB)` });
    } catch (err) {
      toast({ title: 'Download error', description: err.message, variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (id) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/projects/${id}/duplicate`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Duplicate failed.');
      setProjects((prev) => [data.project, ...prev]);
      setFolder('working');
      toast({ title: 'Project duplicated' });
    } catch (err) {
      toast({ title: 'Error', description: err.message, variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/projects/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setConfirmDeleteId(null);
      toast({ title: 'Project deleted' });
    } catch (err) {
      toast({ title: 'Error', description: err.message, variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-bg-subtle min-h-[calc(100vh-4rem)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="section-label">My Projects</p>
            <h1 className="font-display font-bold text-3xl text-text-primary">Vehicle Projects</h1>
          </div>

          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="btn-primary self-start sm:self-auto"
            data-testid="new-project-btn"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        </div>

        {/* Create Project Panel */}
        {showCreate ? (
          <form
            onSubmit={handleCreate}
            className="studio-panel p-5 flex flex-col sm:flex-row gap-3 items-end"
          >
            <div className="flex-1 w-full">
              <label htmlFor="newProjectName" className="block text-xs text-text-secondary mb-1.5">
                Project Name
              </label>
              <input
                id="newProjectName"
                type="text"
                required
                placeholder="e.g. 2024 Porsche 911 GT3"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="studio-input"
              />
            </div>
            <div className="w-full sm:w-40">
              <label
                htmlFor="newProjectVehicle"
                className="block text-xs text-text-secondary mb-1.5"
              >
                Vehicle
              </label>
              <select
                id="newProjectVehicle"
                value={newVehicleType}
                onChange={(e) => setNewVehicleType(e.target.value)}
                className="studio-input"
              >
                <option value="car">Car</option>
                <option value="bike">Bike</option>
              </select>
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              <button
                type="submit"
                disabled={creating}
                className="btn-primary flex-1 sm:flex-initial"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create'}
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="btn-outline !px-3"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </form>
        ) : null}

        {/* ONLY Two Folders: Working Projects & Completed Projects */}
        <div className="flex items-center gap-2 border-b border-gray-200 pb-3">
          <button
            type="button"
            onClick={() => setFolder('working')}
            data-testid="folder-working-tab"
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              folder === 'working'
                ? 'bg-[#0B0D12] text-white'
                : 'text-text-secondary hover:text-text-primary hover:bg-gray-200/60'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            Working Projects ({working.length})
          </button>
          <button
            type="button"
            onClick={() => setFolder('completed')}
            data-testid="folder-completed-tab"
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              folder === 'completed'
                ? 'bg-[#0B0D12] text-white'
                : 'text-text-secondary hover:text-text-primary hover:bg-gray-200/60'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Completed Projects ({completed.length})
          </button>
        </div>

        {/* Project Grid */}
        {visible.length === 0 ? (
          <div className="studio-panel p-12 text-center space-y-3">
            <p className="text-sm text-text-secondary">
              {folder === 'working'
                ? 'No working projects yet. Create a project or upload a car/bike in the Editor.'
                : 'No completed projects yet. Move a finished edit here when ready.'}
            </p>
            <Link href="/editor" className="btn-primary inline-flex">
              Open Editor <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {visible.map((project) => (
              <div
                key={project.id}
                data-testid={`project-card-${project.id}`}
                className="studio-panel overflow-hidden flex flex-col justify-between"
              >
                <Link
                  href={`/editor/${project.id}`}
                  className="aspect-[16/10] checkerboard relative block overflow-hidden"
                >
                  {project.finalUrl || project.cutoutUrl ? (
                    <img
                      src={project.finalUrl || project.cutoutUrl}
                      alt={project.name}
                      loading="lazy"
                      className="w-full h-full object-contain p-2"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-text-muted text-xs gap-2">
                      {project.vehicleType === 'bike' ? (
                        <Bike className="w-6 h-6" />
                      ) : (
                        <Car className="w-6 h-6" />
                      )}
                      <span>No image uploaded yet</span>
                    </div>
                  )}
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-white/90 text-text-primary border border-gray-200">
                    {project.vehicleType}
                  </span>
                  <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded text-[10px] font-mono bg-[#0B0D12] text-white">
                    {isUnlimited
                      ? 'FREE HD'
                      : project.isFreeQuota
                        ? 'FREE (500KB)'
                        : `$${project.unitCostUsd} HD`}
                  </span>
                </Link>

                <div className="p-4 space-y-3 bg-white">
                  {renamingId === project.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="studio-input !py-1.5 text-xs"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleRename(project.id)}
                        className="p-1.5 rounded-lg bg-[#0B0D12] text-white"
                        aria-label="Save name"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingId(null)}
                        className="p-1.5 rounded-lg border border-gray-200 text-text-secondary"
                        aria-label="Cancel rename"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-semibold text-sm text-text-primary truncate">
                        {project.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(project.id);
                          setRenameValue(project.name);
                        }}
                        className="p-1 text-text-muted hover:text-text-primary"
                        title="Rename project"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Link
                      href={`/editor/${project.id}`}
                      className="btn-primary !py-1.5 !px-3 text-xs flex-1"
                    >
                      Resume Editing
                    </Link>

                    <button
                      type="button"
                      disabled={busyId === project.id}
                      onClick={() => handleToggleStatus(project)}
                      title={
                        project.status === 'working'
                          ? 'Move to Completed'
                          : 'Move back to Working'
                      }
                      className="btn-outline !py-1.5 !px-2.5 text-xs"
                    >
                      {project.status === 'working' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-accent" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {project.cutoutUrl ? (
                      <button
                        type="button"
                        disabled={busyId === project.id}
                        onClick={() => handleDownload(project)}
                        title="Download"
                        className="btn-outline !py-1.5 !px-2.5 text-xs"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    ) : null}

                    <button
                      type="button"
                      disabled={busyId === project.id}
                      onClick={() => handleDuplicate(project.id)}
                      title="Duplicate project"
                      className="btn-outline !py-1.5 !px-2.5 text-xs"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    {confirmDeleteId === project.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyId === project.id}
                          onClick={() => handleDelete(project.id)}
                          data-testid="confirm-delete-project-btn"
                          className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="p-1.5 rounded-lg border border-gray-200 text-text-secondary"
                          aria-label="Cancel delete"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === project.id}
                        onClick={() => setConfirmDeleteId(project.id)}
                        title="Delete project"
                        className="btn-outline !py-1.5 !px-2.5 text-xs hover:!border-red-300 hover:!text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
