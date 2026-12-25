'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  UploadCloud,
  Link2,
  X,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  FileImage,
  Check,
} from 'lucide-react';
import { extractValidLinks } from '@/lib/validators';
import { useToast } from './ToastProvider';

const ALLOWED_EXTS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.psd',
  '.tif',
  '.tiff',
  '.raw',
  '.nef',
  '.cr2',
  '.dng',
];
const MAX_FILES = 3;
const MAX_BYTES = 10 * 1024 * 1024; // 10MB

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function detectProvider(url) {
  const l = url.toLowerCase();
  if (l.includes('drive.google.com')) return 'Google Drive';
  if (l.includes('dropbox.com')) return 'Dropbox';
  if (l.includes('wetransfer.com') || l.includes('we.tl')) return 'WeTransfer';
  if (l.startsWith('ftp://')) return 'FTP';
  return 'Link';
}

export default function FreeTrialForm({
  compact = false,
  serviceInterest = 'General Photo Editing',
  sourcePage = '/free-trial',
}) {
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  const [tab, setTab] = useState('upload');
  const [dragOver, setDragOver] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const [linkText, setLinkText] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [monthlyVolume, setMonthlyVolume] = useState('');
  const [instructions, setInstructions] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [deliveryLabel, setDeliveryLabel] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  useEffect(() => {
    const updateClock = () => {
      const target = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const formatted = target.toLocaleString('en-US', {
        weekday: 'long',
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short',
      });
      setDeliveryLabel(formatted);
    };
    updateClock();
    const timer = setInterval(updateClock, 60000);
    return () => clearInterval(timer);
  }, []);

  const detectedLinks = useMemo(() => extractValidLinks(linkText), [linkText]);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const hasMedia = uploadedFiles.length > 0 || detectedLinks.length > 0;
  const canSubmit = compact
    ? name.trim().length >= 2 && emailValid && !uploading && !submitting
    : name.trim().length >= 2 && emailValid && hasMedia && !uploading && !submitting;

  const uploadWithProgress = (filesToUpload) =>
    new Promise((resolve, reject) => {
      const fd = new FormData();
      fd.append('kind', 'trial');
      if (email) fd.append('email', email);
      filesToUpload.forEach((file) => fd.append('files', file));

      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/uploads');

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(new Error(data.error || 'Upload failed.'));
          }
        } catch {
          reject(new Error('Invalid server response during upload.'));
        }
      };

      xhr.onerror = () => reject(new Error('Network error during file upload.'));
      xhr.send(fd);
    });

  const handleFilesSelected = async (rawFileList) => {
    setUploadError('');
    const incoming = Array.from(rawFileList || []);
    if (!incoming.length) return;

    if (uploadedFiles.length + incoming.length > MAX_FILES) {
      setUploadError(`You can upload up to ${MAX_FILES} images maximum per free trial.`);
      return;
    }

    for (const file of incoming) {
      const ext = file.name.includes('.') ? `.${file.name.split('.').pop().toLowerCase()}` : '';
      if (!ALLOWED_EXTS.includes(ext)) {
        setUploadError(
          `Unsupported file type "${ext || file.name}". Supported: JPG, PNG, WEBP, PSD, TIFF, RAW.`
        );
        return;
      }
      if (file.size > MAX_BYTES) {
        setUploadError(`"${file.name}" exceeds the 10MB per-file limit.`);
        return;
      }
    }

    setUploading(true);
    setUploadProgress(5);
    try {
      const res = await uploadWithProgress(incoming);
      setUploadedFiles((prev) => [...prev, ...(res.files || [])]);
      setUploadProgress(100);
      toast({
        title: 'File(s) uploaded',
        description: `${res.files.length} image(s) stored securely for your trial.`,
      });
    } catch (err) {
      setUploadError(err.message);
      toast({ title: 'Upload failed', description: err.message, type: 'error' });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (name.trim().length < 2) {
      setFormError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!emailValid) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (!compact && !hasMedia) {
      setFormError('Please upload at least 1 image (up to 3) or paste at least 1 valid link.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/trials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: name.trim(),
          email: email.trim(),
          company: company.trim(),
          monthlyVolume,
          serviceInterest,
          instructions: instructions.trim(),
          uploadedFileIds: uploadedFiles.map((f) => f.id),
          pastedLinks: detectedLinks,
          sourcePage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit free trial.');

      setConfirmation(data.trial);
      toast({
        title: `Free Trial ${data.trial.trialNumber} Submitted!`,
        description: 'Your retouched samples will be delivered within 24 hours.',
      });
    } catch (err) {
      setFormError(err.message);
      toast({ title: 'Submission error', description: err.message, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmation) {
    return (
      <div className="digi-card p-7 sm:p-9 text-center border-accent/40">
        <div className="w-14 h-14 mx-auto rounded-full bg-accent/15 border border-accent/40 flex items-center justify-center mb-4">
          <CheckCircle2 className="w-7 h-7 text-accent" />
        </div>
        <span className="pill-badge mb-3">Free Trial Received</span>
        <h3 className="font-display text-2xl font-bold text-text-primary">
          We&apos;re on it! Your samples are queued.
        </h3>
        <p className="text-sm text-text-secondary mt-2 max-w-md mx-auto">
          Reference <strong className="font-mono text-accent">{confirmation.trialNumber}</strong>{' '}
          has been assigned to our retouching desk. We&apos;ll send your edited files to{' '}
          <strong className="text-text-primary">{email}</strong> within 24 hours.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3 max-w-sm mx-auto text-left bg-bg-surface p-4 rounded-xl border border-slate-400/15 text-xs">
          <div>
            <span className="text-text-muted font-mono uppercase">Files uploaded</span>
            <p className="text-text-primary font-bold text-base mt-0.5">
              {confirmation.filesCount}
            </p>
          </div>
          <div>
            <span className="text-text-muted font-mono uppercase">Links attached</span>
            <p className="text-text-primary font-bold text-base mt-0.5">
              {confirmation.linksCount}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setConfirmation(null);
            setUploadedFiles([]);
            setLinkText('');
            setInstructions('');
          }}
          className="btn-outline mt-6 text-sm"
        >
          Submit another trial
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={`digi-card ${compact ? 'p-6 sm:p-7' : 'p-6 sm:p-9'} space-y-5`}
    >
      {compact ? (
        <div className="text-center mb-2">
          <h3 className="font-display text-2xl font-bold text-text-primary">
            Start Your Free Trial
          </h3>
        </div>
      ) : null}

      {formError ? (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-coral/10 border border-coral/40 text-coral text-sm flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{formError}</span>
        </div>
      ) : null}

      {/* Full mode: Upload/Links tabs first (matches digi5studios.com/free-trial) */}
      {!compact ? (
        <div>
          <label className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-2.5">
            Your images (up to 3) *
          </label>
          <div className="flex border-b border-slate-400/15 mb-0">
            <button
              type="button"
              onClick={() => setTab('upload')}
              className={`px-5 py-2.5 text-sm font-medium rounded-t-xl border-t border-x transition-colors ${
                tab === 'upload'
                  ? 'bg-[#070B13] text-accent border-slate-400/20 -mb-[1px]'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              Upload files
            </button>
            <button
              type="button"
              onClick={() => setTab('links')}
              className={`px-5 py-2.5 text-sm font-medium rounded-t-xl border-t border-x transition-colors ${
                tab === 'links'
                  ? 'bg-[#070B13] text-accent border-slate-400/20 -mb-[1px]'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              Paste links
            </button>
          </div>

          <div className="bg-[#070B13] border border-slate-400/15 rounded-b-xl rounded-tr-xl p-5">
            {tab === 'upload' ? (
              <div id="panel-upload" className="space-y-4">
                <div
                  id="dropArea"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    handleFilesSelected(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                    dragOver
                      ? 'border-accent bg-accent/10'
                      : 'border-slate-600/60 hover:border-accent/60 bg-bg-surface/30'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    id="fileInput"
                    type="file"
                    multiple
                    accept="image/*,.psd,.tiff,.tif,.raw,.nef,.cr2,.dng"
                    onChange={(e) => handleFilesSelected(e.target.files)}
                    className="hidden"
                  />
                  <div className="w-12 h-12 mx-auto rounded-xl bg-bg-surface border border-slate-400/15 flex items-center justify-center text-accent mb-3">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <p className="font-display font-semibold text-base text-text-primary">
                    Drop your images here
                  </p>
                  <p className="text-xs text-text-secondary mt-1">or click to browse files</p>
                  <p className="text-[11px] font-mono text-text-muted mt-3">
                    JPG · PNG · WEBP · PSD · TIFF · RAW — up to 10MB each ({uploadedFiles.length}/3
                    uploaded)
                  </p>
                </div>

                {uploading ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono text-accent">
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Uploading securely...
                      </span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-bg-surface overflow-hidden">
                      <div
                        className="h-full bg-accent transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                ) : null}

                {uploadError ? (
                  <p
                    role="alert"
                    data-testid="upload-error"
                    className="text-xs text-coral flex items-center gap-1.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {uploadError}
                  </p>
                ) : null}

                {uploadedFiles.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {uploadedFiles.map((f) => {
                      const isPreviewable = /^image\/(jpeg|png|webp|gif)/.test(f.mimeType || '');
                      return (
                        <div
                          key={f.id}
                          className="relative rounded-xl bg-bg-card border border-accent/30 p-2.5 flex items-center gap-2.5"
                        >
                          {isPreviewable ? (
                            <img
                              src={f.url}
                              alt={f.originalName}
                              className="w-11 h-11 rounded-lg object-cover shrink-0 border border-slate-400/15"
                            />
                          ) : (
                            <span className="w-11 h-11 rounded-lg bg-bg-surface flex items-center justify-center text-accent shrink-0">
                              <FileImage className="w-5 h-5" />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-text-primary truncate">
                              {f.originalName}
                            </p>
                            <p className="text-[10px] font-mono text-text-muted">
                              {formatBytes(f.sizeBytes)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setUploadedFiles((prev) => prev.filter((item) => item.id !== f.id))
                            }
                            aria-label={`Remove ${f.originalName}`}
                            className="text-text-muted hover:text-coral p-1"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : (
              <div id="panel-links" className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-text-secondary flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-accent" /> Google Drive, Dropbox, WeTransfer
                    or FTP
                  </span>
                  <span id="linkCount" className="text-accent">
                    Links detected: <strong>{detectedLinks.length}</strong>
                  </span>
                </div>
                <textarea
                  id="linkInput"
                  rows={5}
                  placeholder={`https://drive.google.com/drive/folders/...\nhttps://www.dropbox.com/sh/...`}
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  className="digi-input font-mono text-sm"
                />
                {detectedLinks.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {detectedLinks.map((u, i) => (
                      <span
                        key={`${u}-${i}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-accent/10 border border-accent/30 text-[11px] text-accent"
                      >
                        <Check className="w-3 h-3" /> {detectProvider(u)}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Customer inputs */}
      <div className={compact ? 'space-y-3.5' : 'grid grid-cols-1 sm:grid-cols-2 gap-4'}>
        <div>
          {!compact ? (
            <label
              htmlFor="fName"
              className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5"
            >
              Your name *
            </label>
          ) : null}
          <input
            id="fName"
            required
            type="text"
            placeholder="John Smith"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="digi-input"
          />
        </div>
        <div>
          {!compact ? (
            <label
              htmlFor="fEmail"
              className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5"
            >
              Email address *
            </label>
          ) : null}
          <input
            id="fEmail"
            required
            type="email"
            placeholder="john@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="digi-input"
          />
        </div>
      </div>

      {compact ? (
        <>
          <div>
            <textarea
              id="fNotes"
              rows={3}
              placeholder="Message / editing instructions (e.g., pure white background, natural shadows, 2000×2000px)"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="digi-input resize-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Monthly Image Volume
            </label>
            <select
              value={monthlyVolume}
              onChange={(e) => setMonthlyVolume(e.target.value)}
              className="digi-input"
            >
              <option value="">Select image volume</option>
              <option value="1-100">1–100 images / month</option>
              <option value="100-1,000">100–1,000 images / month</option>
              <option value="1,000-10,000">1,000–10,000 images / month</option>
              <option value="10,000+">10,000+ images / month</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-text-secondary mb-1.5">
              Upload 1–3 Sample Images (Optional)
            </label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-600/60 hover:border-accent rounded-xl p-4 text-center cursor-pointer bg-bg-surface/40"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.psd,.tiff,.tif"
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="hidden"
              />
              <p className="text-sm font-medium text-text-primary">Drop your images here</p>
              <p className="text-xs text-text-muted mt-0.5">
                JPG, PNG, WEBP (Max 3 files · {uploadedFiles.length}/3 uploaded)
              </p>
            </div>
            {uploadError ? <p className="text-xs text-coral mt-1.5">{uploadError}</p> : null}
          </div>
        </>
      ) : (
        <div>
          <label
            htmlFor="fNotes"
            className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5"
          >
            Special instructions
          </label>
          <textarea
            id="fNotes"
            rows={5}
            placeholder="Tell us the service needed (e.g., background removal to #FFFFFF, ghost mannequin, natural shadow, color correction, skin retouching) and desired output dimensions..."
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="digi-input resize-none"
          />
        </div>
      )}

      {/* Dynamic 24-hour delivery countdown */}
      {!compact && deliveryLabel ? (
        <div
          id="deliveryTime"
          className="rounded-xl bg-accent/10 border border-accent/25 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-text-primary"
        >
          <Clock className="w-4 h-4 text-accent shrink-0" />
          <span>
            Submit now — your retouched images will be ready by{' '}
            <strong className="text-accent">{deliveryLabel}</strong>
          </span>
        </div>
      ) : null}

      <button
        id="btnSubmit"
        type="submit"
        disabled={!canSubmit}
        className={compact ? 'btn-outline border-accent text-accent hover:bg-accent hover:text-[#06090F] w-full' : 'btn-primary w-full'}
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" /> Submitting trial...
          </>
        ) : compact ? (
          'Start My Free Trial'
        ) : (
          <>
            Submit free trial request <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>

      {compact ? (
        <p className="text-[11px] text-center text-text-muted">
          No payment. No commitment. Edited samples back within 24 hours.
        </p>
      ) : null}
    </form>
  );
}
