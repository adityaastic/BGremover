'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Upload,
  ImagePlus,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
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
  Undo2,
  Redo2,
  Grid3X3,
  Maximize,
  Minimize,
  Star,
  Copy,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  Sliders,
  Droplets,
  Shield,
  Frame,
  Eye,
  Palette,
  Keyboard,
  ClipboardCopy,
  Check,
} from 'lucide-react';
import {
  BUILTIN_BACKGROUNDS,
  BACKGROUND_CATEGORIES,
  getBuiltinBackgroundById,
} from '@/lib/backgrounds';
import {
  SHADOW_PRESETS,
  REFLECTION_PRESETS,
  STUDIO_LOOK_PRESETS,
  PLACEMENT_PRESETS,
  SOLID_BACKGROUNDS,
  EXPORT_SIZE_PRESETS,
  DEFAULT_REALISM,
  DEFAULT_MATERIAL,
  DEFAULT_BG_TRANSFORM,
  getSolidBackgroundById,
  estimateExportBytes,
} from '@/lib/studio-presets';
import MaskRefineModal from './MaskRefineModal';
import VehicleShadowOverlay from './VehicleShadowOverlay';
import VehicleGlassCanvas from './VehicleGlassCanvas';
import { ShowroomFloorLightOverlay, VehicleGlassLightOverlay } from './ShowroomLightOverlay';
import { useToast } from './ToastProvider';

const WORKFLOW_STEPS = [
  { id: 1, label: 'Add Image', panel: 'position' },
  { id: 2, label: 'Background', panel: 'background' },
  { id: 3, label: 'Position & Size', panel: 'position' },
  { id: 4, label: 'Shadow', panel: 'shadow' },
  { id: 5, label: 'Reflection & Glass', panel: 'reflection' },
  { id: 6, label: 'Branding', panel: 'branding' },
  { id: 7, label: 'Download', panel: 'download' },
];

const FAV_STORAGE_KEY = 'tsw_fav_backgrounds_v1';
const EXPORT_STORAGE_KEY = 'tsw_last_export_v1';
const PLACEMENT_STORAGE_KEY = 'tsw_custom_placements_v1';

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
  const stageInnerRef = useRef(null);
  const rightDownloadRef = useRef(null);

  const [usage, setUsage] = useState(initialUser.usage);
  const [project, setProject] = useState(initialProject);
  const [projectName, setProjectName] = useState(initialProject?.name || 'Untitled Vehicle');
  const [vehicleType, setVehicleType] = useState(initialProject?.vehicleType || defaultVehicle);

  // Step 2: Background state
  const [bgType, setBgType] = useState(initialProject?.backgroundType || 'transparent');
  const [bgId, setBgId] = useState(initialProject?.backgroundId || '');
  const [bgColor, setBgColor] = useState(initialProject?.bgColor || '#FFFFFF');
  const [bgTransform, setBgTransform] = useState(
    initialProject?.bgTransform || DEFAULT_BG_TRANSFORM
  );
  const [bgCategory, setBgCategory] = useState('All');
  const [customBgUrl, setCustomBgUrl] = useState(initialProject?.customBackgroundUrl || '');
  const [favBgs, setFavBgs] = useState([]);
  const [showBgAdjust, setShowBgAdjust] = useState(false);

  // Step 3: Position & Size
  const [transform, setTransform] = useState({
    x: initialProject?.transform?.x ?? 0,
    y: initialProject?.transform?.y ?? 0,
    scale: initialProject?.transform?.scale ?? 0.85,
    flipX: Boolean(initialProject?.transform?.flipX),
    rotate: Number(initialProject?.transform?.rotate ?? 0),
  });
  const [customPlacements, setCustomPlacements] = useState([]);

  // Step 4 & 5: Shadow, Reflection & Material (Glass / Chrome)
  const [realism, setRealism] = useState({
    ...DEFAULT_REALISM,
    ...(initialProject?.realism || {}),
  });
  const [material, setMaterial] = useState({
    ...DEFAULT_MATERIAL,
    ...(initialProject?.material || {}),
  });
  const [showAdvShadow, setShowAdvShadow] = useState(false);
  const [showAdvReflection, setShowAdvReflection] = useState(false);
  const [dominantCarColor, setDominantCarColor] = useState('#334155');
  const [peekOriginal, setPeekOriginal] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [copyingImage, setCopyingImage] = useState(false);
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [activeStudioLook, setActiveStudioLook] = useState('dealership-ground');
  const [glassCanvasReady, setGlassCanvasReady] = useState(false);

  // Step 6: Branding
  const defaultBrand = initialProject?.branding?.enabled
    ? initialProject.branding
    : initialUser?.branding || {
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
      };
  const [branding, setBranding] = useState(defaultBrand);

  // Step 7: Export Settings (remembered in localStorage)
  const [sizePreset, setSizePreset] = useState('original');
  const [customWidth, setCustomWidth] = useState(1200);
  const [customHeight, setCustomHeight] = useState(1200);
  const [format, setFormat] = useState('jpeg');
  const [qualityPct, setQualityPct] = useState(92);

  // Canvas & Editor UX state
  const [activeStep, setActiveStep] = useState(initialProject?.cutoutUrl ? 2 : 1);
  const [activeRightTab, setActiveRightTab] = useState('position');
  const [zoom, setZoom] = useState(1);
  const [compareMode, setCompareMode] = useState(false);
  const [comparePercent, setComparePercent] = useState(50);
  const [showGrid, setShowGrid] = useState(false);
  const [showSafeMargins, setShowSafeMargins] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selected, setSelected] = useState(true);
  const [snapGuide, setSnapGuide] = useState({ x: false, y: false });
  const [dragActive, setDragActive] = useState(false);

  // Undo / Redo History for non-destructive editor state
  const historyRef = useRef([]);
  const historyIdxRef = useRef(-1);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  // Async & Save indicators
  const [processing, setProcessing] = useState(false);
  const [progressInfo, setProgressInfo] = useState({ percent: 0, detail: '' });
  const [aiMeta, setAiMeta] = useState(null);
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingBrandKit, setSavingBrandKit] = useState(false);
  const [saveState, setSaveState] = useState(initialProject?.id ? 'saved' : 'idle'); // 'idle' | 'unsaved' | 'saving' | 'saved' | 'exporting'
  const [downloading, setDownloading] = useState('');
  const [maskModalOpen, setMaskModalOpen] = useState(false);
  const [maskEditKind, setMaskEditKind] = useState('cutout'); // 'cutout' | 'glass' | 'chrome'
  const [aiWarning, setAiWarning] = useState('');

  // Pointer dragging & corner resize refs
  const interactionRef = useRef(null);
  const autoSaveTimerRef = useRef(null);
  const mountedRef = useRef(false);

  // Load saved favourites, custom placements & last export preferences
  useEffect(() => {
    try {
      const f = JSON.parse(localStorage.getItem(FAV_STORAGE_KEY) || '[]');
      if (Array.isArray(f)) setFavBgs(f);
      const p = JSON.parse(localStorage.getItem(PLACEMENT_STORAGE_KEY) || '[]');
      if (Array.isArray(p)) setCustomPlacements(p);
      const ex = JSON.parse(localStorage.getItem(EXPORT_STORAGE_KEY) || 'null');
      if (ex && typeof ex === 'object') {
        if (ex.format && ['jpeg', 'png', 'webp'].includes(ex.format)) setFormat(ex.format);
        if (ex.sizePreset) setSizePreset(ex.sizePreset);
        if (ex.qualityPct) setQualityPct(Number(ex.qualityPct));
        if (ex.customWidth) setCustomWidth(Number(ex.customWidth));
        if (ex.customHeight) setCustomHeight(Number(ex.customHeight));
      }
    } catch {}
    mountedRef.current = true;
  }, []);

  // Remember export settings
  useEffect(() => {
    if (!mountedRef.current) return;
    try {
      localStorage.setItem(
        EXPORT_STORAGE_KEY,
        JSON.stringify({ format, sizePreset, qualityPct, customWidth, customHeight })
      );
    } catch {}
  }, [format, sizePreset, qualityPct, customWidth, customHeight]);

  // Snapshot helper for Undo / Redo
  const captureSnapshot = () => ({
    bgType,
    bgId,
    bgColor,
    bgTransform: { ...bgTransform },
    transform: { ...transform },
    realism: { ...realism },
    material: { ...material },
    branding: { ...branding },
  });

  const pushHistory = (snapOverride = null) => {
    const snap = snapOverride || captureSnapshot();
    const trimmed = historyRef.current.slice(0, historyIdxRef.current + 1);
    trimmed.push(snap);
    if (trimmed.length > 30) trimmed.shift();
    historyRef.current = trimmed;
    historyIdxRef.current = trimmed.length - 1;
    setCanUndo(historyIdxRef.current > 0);
    setCanRedo(false);
    if (project?.id) setSaveState('unsaved');
  };

  useEffect(() => {
    if (historyRef.current.length === 0) {
      historyRef.current = [captureSnapshot()];
      historyIdxRef.current = 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applySnapshot = (snap) => {
    if (!snap) return;
    setBgType(snap.bgType);
    setBgId(snap.bgId);
    setBgColor(snap.bgColor);
    setBgTransform(snap.bgTransform);
    setTransform(snap.transform);
    setRealism(snap.realism);
    setMaterial(snap.material);
    setBranding(snap.branding);
    if (project?.id) setSaveState('unsaved');
  };

  const handleUndo = () => {
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    applySnapshot(historyRef.current[historyIdxRef.current]);
    setCanUndo(historyIdxRef.current > 0);
    setCanRedo(true);
    toast({ title: 'Undid last change' });
  };

  const handleRedo = () => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    applySnapshot(historyRef.current[historyIdxRef.current]);
    setCanUndo(true);
    setCanRedo(historyIdxRef.current < historyRef.current.length - 1);
    toast({ title: 'Redid change' });
  };

  // Debounced auto-save for existing projects (saves config without heavy re-render)
  useEffect(() => {
    if (!mountedRef.current || !project?.id || saveState !== 'unsaved') return;
    clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(async () => {
      try {
        setSaveState('saving');
        const res = await fetch(`/api/projects/${project.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: projectName.trim() || project.name,
            vehicleType,
            backgroundType: bgType,
            backgroundId: bgId,
            bgColor,
            bgTransform,
            customBackgroundUrl: customBgUrl,
            transform,
            realism,
            material,
            branding,
            renderFinal: false,
          }),
        });
        if (res.ok) setSaveState('saved');
        else setSaveState('unsaved');
      } catch {
        setSaveState('unsaved');
      }
    }, 2200);
    return () => clearTimeout(autoSaveTimerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bgType,
    bgId,
    bgColor,
    bgTransform,
    customBgUrl,
    transform,
    realism,
    material,
    branding,
    projectName,
    vehicleType,
    saveState,
  ]);

  const activePreset = bgType === 'preset' ? getBuiltinBackgroundById(bgId) : null;
  const activeSolid = bgType === 'solid' ? getSolidBackgroundById(bgId) : null;
  const activeBgUrl =
    bgType === 'preset' ? activePreset?.url || '' : bgType === 'custom' ? customBgUrl : '';
  const hasVisibleBg = bgType !== 'transparent';

  // Same-origin proxy URLs prevent S3/R2 CORS tainting when analyzing pixels on live HTML5 <canvas>
  const canvasCutoutUrl =
    project?.id && project?.cutoutUrl
      ? `/api/projects/${project.id}/asset?kind=cutout&v=${encodeURIComponent(project.cutoutUrl)}`
      : project?.cutoutUrl || '';
  const canvasBgUrl =
    bgType === 'custom' && project?.id && customBgUrl && /^https?:\/\//i.test(customBgUrl)
      ? `/api/projects/${project.id}/asset?kind=background&v=${encodeURIComponent(customBgUrl)}`
      : activeBgUrl;
  const activeGlassMaskKey =
    material?.glassMaskUrl ||
    project?.material?.glassMaskUrl ||
    (material?.mode === 'glass' ? material?.materialMaskUrl : '') ||
    '';
  const canvasGlassMaskUrl =
    project?.id && activeGlassMaskKey
      ? `/api/projects/${project.id}/asset?kind=glassmask&v=${encodeURIComponent(activeGlassMaskKey)}`
      : '';
  const floorOffsetY = hasVisibleBg
    ? activePreset?.category === 'Dealership' || (branding.enabled && branding.bannerEnabled)
      ? 0.05
      : 0.085
    : 0;
  const glassSeeThroughActive =
    hasVisibleBg && material.glassEnabled !== false && Boolean(canvasGlassMaskUrl);

  const hasImage = Boolean(project?.cutoutUrl);
  const isUnlimited = Boolean(usage?.isUnlimited);
  const isFreeLockedHd =
    !isUnlimited && (project ? Boolean(project.isFreeQuota) : usage.remainingFreeImages > 0);

  const toggleFavBg = (id) => {
    setFavBgs((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Keyboard shortcuts: Ctrl+Z, Ctrl+Shift+Z, Ctrl+S, Ctrl+D, Arrow keys, Delete
  useEffect(() => {
    const onKeyDown = (e) => {
      if (maskModalOpen) return;
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (project?.id) handleSaveProject();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (project?.id) handleDuplicateProject();
      } else if (hasImage && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 0.04 : 0.01;
        setTransform((prev) => {
          const next = { ...prev };
          if (e.key === 'ArrowLeft') next.x = Math.max(-0.5, Number((prev.x - step).toFixed(3)));
          if (e.key === 'ArrowRight') next.x = Math.min(0.5, Number((prev.x + step).toFixed(3)));
          if (e.key === 'ArrowUp') next.y = Math.max(-0.5, Number((prev.y - step).toFixed(3)));
          if (e.key === 'ArrowDown') next.y = Math.min(0.5, Number((prev.y + step).toFixed(3)));
          return next;
        });
        if (project?.id) setSaveState('unsaved');
      } else if (e.code === 'Space' && hasImage && project?.originalUrl) {
        e.preventDefault();
        setPeekOriginal(true);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(2.5, Math.round((z + 0.15) * 100) / 100));
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
      } else if (e.key === 'Delete' && hasVisibleBg) {
        setBgType('transparent');
        setBgId('');
        if (project?.id) setSaveState('unsaved');
        toast({ title: 'Background cleared to transparent' });
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') setPeekOriginal(false);
    };
    const onBlur = () => setPeekOriginal(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maskModalOpen, hasImage, hasVisibleBg, project?.id, project?.originalUrl]);

  // 1. Upload & process image locally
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
            detail: pdata.progress.detail || 'Creating transparent cutout...',
          });
        }
      } catch {}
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
      setTransform({ x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 });
      setRealism({ ...DEFAULT_REALISM, ...(data.project?.realism || {}) });
      setMaterial({ ...DEFAULT_MATERIAL, ...(data.project?.material || {}) });
      setActiveStudioLook('dealership-ground');
      setCompareMode(false);
      setZoom(1);
      setActiveStep(2);
      setSaveState('saved');
      setAiMeta(data.ai || null);
      setAiWarning(
        data.ai?.lowConfidence
          ? data.ai.warning || 'Some edges had low confidence — use the Mask Editor to refine.'
          : ''
      );

      if (data.usage) setUsage(data.usage);

      toast({
        title: 'Image uploaded & background removed',
        description: `Ready in ${(data.ai.processingMs / 1000).toFixed(1)}s (${data.ai.width}×${data.ai.height})`,
      });

      if (!initialProject?.id && data.project?.id) {
        router.replace(`/editor/${data.project.id}`);
      }
    } catch (err) {
      toast({ title: 'Processing failed', description: err.message, variant: 'error' });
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

  // Quick-Start Auto Studio: 1 click applies clean showroom backdrop + target 3-layer ground shadow + see-through glass
  const handleQuickAutoStudio = () => {
    setBgType('preset');
    setBgId('kia-lallier-vimont');
    setTransform({ x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 });
    setRealism({ ...DEFAULT_REALISM });
    setActiveStudioLook('dealership-ground');
    setActiveStep(3);
    pushHistory();
    toast({ title: 'Showroom Studio applied', description: 'Target ground shadow & see-through glass active.' });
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
      setBgTransform(DEFAULT_BG_TRANSFORM);
      setActiveStep(3);
      pushHistory();
      toast({ title: 'Custom background applied' });
    } catch (err) {
      toast({ title: 'Upload failed', description: err.message, variant: 'error' });
    } finally {
      setUploadingBg(false);
    }
  };

  // 2B. Logo Upload & Brand Kit Save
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
      pushHistory();
      toast({ title: 'Logo added' });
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
      if (!res.ok) throw new Error(data.error || 'Could not save branding preset.');
      setBranding(data.branding);
      toast({ title: 'Branding preset saved', description: 'Reused automatically in future projects & bulk runs.' });
    } catch (err) {
      toast({ title: 'Save failed', description: err.message, variant: 'error' });
    } finally {
      setSavingBrandKit(false);
    }
  };

  // 3. Save / Duplicate Project
  const handleSaveProject = async (nextStatus) => {
    if (!project?.id) {
      toast({ title: 'Upload an image first', variant: 'error' });
      return;
    }
    setSaveState('saving');
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: projectName.trim() || project.name,
          vehicleType,
          backgroundType: bgType,
          backgroundId: bgId,
          bgColor,
          bgTransform,
          customBackgroundUrl: customBgUrl,
          transform,
          realism,
          material,
          branding,
          ...(nextStatus ? { status: nextStatus } : {}),
          renderFinal: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save project.');
      setProject(data.project);
      setSaveState('saved');
      toast({
        title: nextStatus === 'completed' ? 'Saved to Completed Projects' : 'Project saved',
      });
    } catch (err) {
      setSaveState('unsaved');
      toast({ title: 'Save failed', description: err.message, variant: 'error' });
    }
  };

  const handleDuplicateProject = async () => {
    if (!project?.id) return;
    try {
      const res = await fetch(`/api/projects/${project.id}/duplicate`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not duplicate project.');
      toast({ title: 'Project duplicated', description: `Opened "${data.project.name}"` });
      router.push(`/editor/${data.project.id}`);
    } catch (err) {
      toast({ title: 'Duplicate failed', description: err.message, variant: 'error' });
    }
  };

  // 4. Download final composited image (PNG / JPG / WebP + Size Presets)
  const getExportDims = () => {
    if (sizePreset === 'original') return { w: 0, h: 0 };
    if (sizePreset === 'custom') {
      return {
        w: Math.max(200, Math.min(4096, Number(customWidth || 1200))),
        h: Math.max(200, Math.min(4096, Number(customHeight || 1200))),
      };
    }
    const preset = EXPORT_SIZE_PRESETS.find((p) => p.id === sizePreset);
    return preset ? { w: preset.width, h: preset.height } : { w: 0, h: 0 };
  };

  const handleDownload = async (quality) => {
    if (!project?.id || !hasImage) {
      toast({ title: 'Upload an image first', variant: 'error' });
      return;
    }
    setDownloading(quality);
    setSaveState('exporting');
    try {
      const { w: outputWidth, h: outputHeight } = getExportDims();
      const targetFmt = bgType === 'transparent' ? (format === 'webp' ? 'webp' : 'png') : format;
      const res = await fetch(`/api/projects/${project.id}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          backgroundType: bgType,
          backgroundId: bgId,
          bgColor,
          bgTransform,
          customBackgroundUrl: customBgUrl,
          transform,
          realism,
          material,
          branding,
          quality,
          format: targetFmt,
          outputWidth,
          outputHeight,
          qualityPct,
          saveFinal: true,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Export failed.');
      }

      const blob = await res.blob();
      const kb = Math.round(blob.size / 1024);
      const ext = targetFmt === 'png' ? 'png' : targetFmt === 'webp' ? 'webp' : 'jpg';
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

      setSaveState('saved');
      setActiveStep(7);
      toast({ title: `Image exported (${kb} KB · ${ext.toUpperCase()})` });
    } catch (err) {
      setSaveState('unsaved');
      toast({ title: 'Export notice', description: err.message, variant: 'error' });
    } finally {
      setDownloading('');
    }
  };

  // Instant Copy Finished Studio PNG to Clipboard (great for WhatsApp / Marketplace / Docs)
  const handleCopyToClipboard = async () => {
    if (!project?.id) return;
    if (typeof navigator === 'undefined' || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
      toast({ title: 'Clipboard copy not supported in this browser', variant: 'error' });
      return;
    }
    setCopyingImage(true);
    try {
      const dims = getExportDims();
      const res = await fetch(`/api/projects/${project.id}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quality: isFreeLockedHd ? '500kb' : 'hd',
          format: 'png',
          outputWidth: dims.w,
          outputHeight: dims.h,
          qualityPct: 95,
          name: projectName.trim() || project.name,
          vehicleType,
          backgroundType: bgType,
          backgroundId: bgId,
          bgColor,
          bgTransform,
          customBackgroundUrl: customBgUrl,
          transform,
          realism,
          material,
          branding,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Could not render image for clipboard.');
      }
      const pngBlob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      setCopiedRecently(true);
      setTimeout(() => setCopiedRecently(false), 2200);
      toast({ title: 'Studio photo copied to clipboard', description: 'Paste directly into WhatsApp, Marketplace, or Docs.' });
    } catch (err) {
      toast({ title: 'Copy failed', description: err.message, variant: 'error' });
    } finally {
      setCopyingImage(false);
    }
  };

  const applyStudioLook = (look) => {
    if (!look) return;
    setActiveStudioLook(look.id);
    setRealism((prev) => ({ ...prev, ...look.values }));
    if (bgType === 'transparent') {
      setBgType('preset');
      setBgId('kia-lallier-vimont');
    }
    pushHistory();
    toast({ title: `${look.label} applied`, description: look.desc });
  };

  // Drag-to-move with Center Snapping & Corner Resize Handles
  const onVehiclePointerDown = (e) => {
    if (compareMode || !hasImage) return;
    e.preventDefault();
    setSelected(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    interactionRef.current = {
      type: 'move',
      clientX: e.clientX,
      clientY: e.clientY,
      startX: transform.x,
      startY: transform.y,
    };
  };

  const onResizeHandlePointerDown = (e, corner) => {
    if (compareMode || !hasImage) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    interactionRef.current = {
      type: 'resize',
      corner,
      clientX: e.clientX,
      clientY: e.clientY,
      startScale: transform.scale,
    };
  };

  const onStagePointerMove = (e) => {
    const act = interactionRef.current;
    if (!act || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();

    if (act.type === 'move') {
      let nx = act.startX + (e.clientX - act.clientX) / rect.width;
      let ny = act.startY + (e.clientY - act.clientY) / rect.height;
      // Magnetic center snapping within 1.8%
      const snapX = Math.abs(nx) < 0.018;
      const snapY = Math.abs(ny) < 0.018;
      if (snapX) nx = 0;
      if (snapY) ny = 0;
      setSnapGuide({ x: snapX, y: snapY });
      setTransform((prev) => ({
        ...prev,
        x: Math.max(-0.5, Math.min(0.5, Math.round(nx * 100) / 100)),
        y: Math.max(-0.5, Math.min(0.5, Math.round(ny * 100) / 100)),
      }));
    } else if (act.type === 'resize') {
      const signX = act.corner.includes('r') ? 1 : -1;
      const delta = ((e.clientX - act.clientX) * signX) / (rect.width * 0.65);
      const nextScale = Math.max(0.35, Math.min(1.4, Math.round((act.startScale + delta) * 100) / 100));
      setTransform((prev) => ({ ...prev, scale: nextScale }));
    }
  };

  const onStagePointerUp = () => {
    if (!interactionRef.current) return;
    interactionRef.current = null;
    setSnapGuide({ x: false, y: false });
    pushHistory();
  };

  const handleReset = () => {
    setTransform({ x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 });
    setBgTransform(DEFAULT_BG_TRANSFORM);
    setZoom(1);
    setCompareMode(false);
    pushHistory();
    toast({ title: 'View & position reset' });
  };

  const saveCustomPlacement = () => {
    const label = `My Preset #${customPlacements.length + 1}`;
    const entry = { id: `custom_${Date.now()}`, label, transform: { ...transform } };
    const next = [...customPlacements.slice(-3), entry];
    setCustomPlacements(next);
    try {
      localStorage.setItem(PLACEMENT_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    toast({ title: `Saved placement "${label}"` });
  };

  const selectStep = (step) => {
    setActiveStep(step.id);
    if (step.id === 1 && !hasImage) {
      vehicleInputRef.current?.click();
    } else if (step.panel === 'download') {
      rightDownloadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (['position', 'shadow', 'reflection', 'branding'].includes(step.panel)) {
      setActiveRightTab(step.panel);
    }
  };

  // Compute live file size estimate
  const estDims = getExportDims();
  const estW = estDims.w || project?.width || 1600;
  const estH = estDims.h || project?.height || 1066;
  const estKb = Math.round(
    estimateExportBytes({
      width: estW,
      height: estH,
      format: bgType === 'transparent' ? 'png' : format,
      qualityPct,
      isTransparent: bgType === 'transparent',
    }) / 1024
  );

  // Filtered backgrounds (supports Favourites ★ + all categories)
  const visibleBackgrounds =
    bgCategory === 'Favourites'
      ? BUILTIN_BACKGROUNDS.filter((b) => favBgs.includes(b.id))
      : BUILTIN_BACKGROUNDS.filter((b) => bgCategory === 'All' || b.category === bgCategory);

  const liveCanvasBgStyle =
    bgType === 'solid'
      ? { backgroundColor: activeSolid?.color || bgColor }
      : undefined;

  return (
    <div
      className={`${
        isFullscreen ? 'fixed inset-0 z-50 bg-bg-subtle overflow-auto' : 'min-h-[calc(100vh-4rem)] bg-bg-subtle'
      } flex flex-col`}
    >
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

      {/* Top Project Bar */}
      <div className="border-b border-gray-200 bg-white px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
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
            onChange={(e) => {
              setProjectName(e.target.value);
              if (project?.id) setSaveState('unsaved');
            }}
            className="bg-transparent border border-transparent hover:border-gray-200 focus:border-accent rounded-md px-2 py-1 text-sm font-display font-semibold text-text-primary outline-none w-40 sm:w-56 truncate"
          />
          {project?.id ? (
            <span
              data-testid="editor-save-state"
              className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono ${
                saveState === 'saved'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : saveState === 'saving' || saveState === 'exporting'
                    ? 'bg-sky-50 text-accent border border-sky-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {saveState === 'saving'
                ? 'Saving...'
                : saveState === 'exporting'
                  ? 'Exporting...'
                  : saveState === 'saved'
                    ? 'Saved'
                    : 'Unsaved Changes'}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={handleUndo}
            title="Undo (Ctrl+Z)"
            data-testid="editor-undo-btn"
            className="p-1.5 rounded-lg border border-gray-200 bg-white text-text-primary disabled:opacity-35 hover:bg-gray-50"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={handleRedo}
            title="Redo (Ctrl+Shift+Z)"
            data-testid="editor-redo-btn"
            className="p-1.5 rounded-lg border border-gray-200 bg-white text-text-primary disabled:opacity-35 hover:bg-gray-50"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          {project?.id ? (
            <button
              type="button"
              onClick={handleDuplicateProject}
              title="Duplicate Project (Ctrl+D)"
              className="btn-outline !py-1.5 !px-2.5 text-xs hidden sm:inline-flex"
            >
              <Copy className="w-3.5 h-3.5" />
              Duplicate
            </button>
          ) : null}
          <button
            type="button"
            disabled={!hasImage || saveState === 'saving'}
            onClick={() => handleSaveProject()}
            title="Save Project (Ctrl+S)"
            className="btn-outline !py-1.5 !px-3 text-xs"
            data-testid="editor-save-btn"
          >
            {saveState === 'saving' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Save
          </button>
          <button
            type="button"
            disabled={!hasImage || saveState === 'saving'}
            onClick={() => handleSaveProject('completed')}
            className="btn-primary !py-1.5 !px-3 text-xs"
            data-testid="editor-complete-btn"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Complete
          </button>
        </div>
      </div>

      {/* Clear 7-Step Guided Workflow Strip */}
      <div className="border-b border-gray-200 bg-bg-subtle px-4 py-1.5 overflow-x-auto">
        <div className="flex items-center justify-between gap-2 min-w-max">
          <div className="flex items-center gap-1">
            {WORKFLOW_STEPS.map((s) => {
              const isCurrent = activeStep === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => selectStep(s)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    isCurrent
                      ? 'bg-[#0B0D12] text-white'
                      : 'text-text-secondary hover:text-text-primary hover:bg-white'
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-75">{s.id}</span>
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
          {hasImage ? (
            <button
              type="button"
              onClick={handleQuickAutoStudio}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-accent-soft text-accent border border-accent/25 hover:bg-accent hover:text-white transition-colors"
              title="Apply showroom backdrop, natural shadow, and centered framing in 1 click"
            >
              <Sparkles className="w-3 h-3" /> Quick Studio
            </button>
          ) : null}
        </div>
      </div>

      {/* Main 3-Column Studio Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* LEFT SIDEBAR: Step 1 Upload + Step 2 Visual Background Gallery */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-gray-200 bg-white p-4 space-y-4 overflow-y-auto">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                1. Product Image
              </p>
              <div className="inline-flex rounded-md border border-gray-200 p-0.5 bg-gray-50">
                <button
                  type="button"
                  onClick={() => setVehicleType('car')}
                  data-testid="editor-type-car"
                  className={`px-2 py-0.5 rounded text-[10px] font-medium inline-flex items-center gap-1 ${
                    vehicleType === 'car' ? 'bg-[#0B0D12] text-white' : 'text-text-secondary'
                  }`}
                >
                  <Car className="w-3 h-3" /> Car
                </button>
                <button
                  type="button"
                  onClick={() => setVehicleType('bike')}
                  data-testid="editor-type-bike"
                  className={`px-2 py-0.5 rounded text-[10px] font-medium inline-flex items-center gap-1 ${
                    vehicleType === 'bike' ? 'bg-[#0B0D12] text-white' : 'text-text-secondary'
                  }`}
                >
                  <Bike className="w-3 h-3" /> Bike
                </button>
              </div>
            </div>
            <button
              type="button"
              disabled={processing}
              onClick={() => vehicleInputRef.current?.click()}
              className="btn-primary w-full !py-2 text-xs"
              data-testid="editor-upload-vehicle-btn"
            >
              {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {processing ? 'Creating Cutout...' : hasImage ? 'Replace Image' : 'Add Image'}
            </button>
          </div>

          {/* Step 2: Background Picker */}
          <div className="space-y-2.5 pt-3 border-t border-gray-200">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                2. Background
              </p>
              <span className="text-[10px] font-medium text-text-primary truncate max-w-[140px]" data-testid="editor-active-bg-label">
                {bgType === 'transparent'
                  ? 'Transparent PNG'
                  : bgType === 'solid'
                    ? activeSolid?.name || 'Solid Color'
                    : bgType === 'preset'
                      ? activePreset?.name || 'Studio Backdrop'
                      : 'Custom Uploaded Background'}
              </span>
            </div>

            {/* Transparent + Solid Color Swatches */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setBgType('transparent');
                  setBgId('');
                  pushHistory();
                }}
                data-testid="bg-transparent-btn"
                title="Transparent Background"
                className={`w-7 h-7 rounded-md checkerboard border-2 ${
                  bgType === 'transparent' ? 'border-accent ring-1 ring-accent' : 'border-gray-300'
                }`}
              />
              {SOLID_BACKGROUNDS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  title={`Solid: ${s.name}`}
                  onClick={() => {
                    setBgType('solid');
                    setBgId(s.id);
                    setBgColor(s.color);
                    setActiveStep(2);
                    pushHistory();
                  }}
                  style={{ backgroundColor: s.color }}
                  className={`w-7 h-7 rounded-md border-2 ${
                    bgType === 'solid' && bgId === s.id
                      ? 'border-accent ring-1 ring-accent'
                      : 'border-gray-300'
                  }`}
                />
              ))}
              <label
                title="Pick any solid background color"
                className="w-7 h-7 rounded-md border border-gray-300 overflow-hidden cursor-pointer flex items-center justify-center bg-white"
              >
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => {
                    setBgType('solid');
                    setBgId('');
                    setBgColor(e.target.value);
                  }}
                  className="w-9 h-9 cursor-pointer border-0 p-0"
                />
              </label>
            </div>

            {/* Category Filter Pills (including Favourites) */}
            <div className="flex flex-wrap gap-1">
              {['All', 'Favourites', ...BACKGROUND_CATEGORIES.filter((c) => c !== 'All')].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBgCategory(cat)}
                  className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                    bgCategory === cat
                      ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                      : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                  }`}
                >
                  {cat === 'Favourites' ? `★ (${favBgs.length})` : cat}
                </button>
              ))}
            </div>

            {/* Studio Templates Thumbnail Grid */}
            <div className="grid grid-cols-2 gap-2 max-h-[300px] overflow-y-auto pr-1">
              {visibleBackgrounds.length === 0 ? (
                <p className="col-span-2 text-xs text-text-muted py-6 text-center">
                  Click the star icon on any background to save it as a favourite.
                </p>
              ) : (
                visibleBackgrounds.map((bg) => {
                  const selectedBg = bgType === 'preset' && bgId === bg.id;
                  const isFav = favBgs.includes(bg.id);
                  return (
                    <div
                      key={bg.id}
                      className={`relative rounded-lg overflow-hidden border transition-colors ${
                        selectedBg ? 'border-accent ring-1 ring-accent' : 'border-gray-200 hover:border-gray-400'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`bg-preset-${bg.id}`}
                        onClick={() => {
                          setBgType('preset');
                          setBgId(bg.id);
                          setBgTransform(DEFAULT_BG_TRANSFORM);
                          setActiveStep(2);
                          pushHistory();
                        }}
                        className="w-full text-left block"
                      >
                        <div className="aspect-[16/10] bg-gray-100 overflow-hidden">
                          <img src={bg.url} alt={bg.name} loading="lazy" className="w-full h-full object-cover" />
                        </div>
                        <p className="px-1.5 py-1 text-[10px] font-medium text-text-primary truncate bg-white">
                          {bg.name}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavBg(bg.id);
                        }}
                        title={isFav ? 'Remove favourite' : 'Save favourite'}
                        className={`absolute top-1 right-1 p-1 rounded-full bg-white/85 shadow-sm ${
                          isFav ? 'text-amber-500' : 'text-gray-400 hover:text-amber-500'
                        }`}
                      >
                        <Star className={`w-3 h-3 ${isFav ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Custom Background Upload + Background Repositioning */}
            <div className="space-y-2 pt-2 border-t border-gray-200">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={uploadingBg}
                  onClick={() => bgInputRef.current?.click()}
                  className="btn-outline flex-1 !py-1.5 text-xs"
                  data-testid="editor-upload-bg-btn"
                >
                  {uploadingBg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                  {uploadingBg ? 'Uploading...' : 'Custom Background'}
                </button>
                {activeBgUrl ? (
                  <button
                    type="button"
                    onClick={() => setShowBgAdjust((v) => !v)}
                    title="Reposition background image"
                    className={`px-2.5 py-1.5 rounded-lg border text-xs ${
                      showBgAdjust ? 'bg-[#0B0D12] text-white border-[#0B0D12]' : 'bg-white border-gray-200 text-text-secondary'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>

              {showBgAdjust && activeBgUrl ? (
                <div className="p-2.5 rounded-lg bg-bg-subtle border border-gray-200 space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-mono text-text-muted">
                    <span>ADJUST BACKGROUND</span>
                    <button
                      type="button"
                      onClick={() => setBgTransform(DEFAULT_BG_TRANSFORM)}
                      className="text-accent hover:underline"
                    >
                      Reset
                    </button>
                  </div>
                  <label className="block text-[11px] text-text-secondary">
                    Zoom ({Math.round(bgTransform.scale * 100)}%)
                    <input
                      type="range"
                      min={1}
                      max={1.6}
                      step={0.05}
                      value={bgTransform.scale}
                      onChange={(e) => setBgTransform((p) => ({ ...p, scale: Number(e.target.value) }))}
                      className="w-full accent-[#0284C7]"
                    />
                  </label>
                  <label className="block text-[11px] text-text-secondary">
                    Move Left / Right ({Math.round(bgTransform.x * 100)}%)
                    <input
                      type="range"
                      min={-0.3}
                      max={0.3}
                      step={0.02}
                      value={bgTransform.x}
                      onChange={(e) => setBgTransform((p) => ({ ...p, x: Number(e.target.value) }))}
                      className="w-full accent-[#0284C7]"
                    />
                  </label>
                  <label className="block text-[11px] text-text-secondary">
                    Move Up / Down ({Math.round(bgTransform.y * 100)}%)
                    <input
                      type="range"
                      min={-0.3}
                      max={0.3}
                      step={0.02}
                      value={bgTransform.y}
                      onChange={(e) => setBgTransform((p) => ({ ...p, y: Number(e.target.value) }))}
                      className="w-full accent-[#0284C7]"
                    />
                  </label>
                </div>
              ) : null}
            </div>
          </div>
        </aside>

        {/* CENTER: Large Pro Editing Canvas */}
        <section className="lg:col-span-6 flex flex-col justify-between p-4 sm:p-5 gap-3 bg-[#EEF0F4]">
          {/* Canvas Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-gray-200">
              <button
                type="button"
                disabled={!hasImage}
                onClick={() => setCompareMode((v) => !v)}
                data-testid="editor-compare-toggle"
                title="Compare Before & After"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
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
                disabled={!hasImage || !project?.originalUrl}
                onPointerDown={() => setPeekOriginal(true)}
                onPointerUp={() => setPeekOriginal(false)}
                onPointerLeave={() => setPeekOriginal(false)}
                onPointerCancel={() => setPeekOriginal(false)}
                title="Press & hold (or hold Spacebar) to peek original photo"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors select-none ${
                  peekOriginal
                    ? 'bg-accent text-white'
                    : 'text-text-secondary hover:text-text-primary hover:bg-gray-100 disabled:opacity-40'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Peek
              </button>
              <button
                type="button"
                disabled={!hasImage || !project?.id}
                onClick={() => {
                  setMaskEditKind('cutout');
                  setMaskModalOpen(true);
                }}
                data-testid="editor-refine-mask-btn"
                title="Refine cutout edges with brush"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-gray-100 disabled:opacity-40"
              >
                <Brush className="w-3.5 h-3.5" />
                Mask Editor
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                title="Toggle alignment grid"
                className={`p-1.5 rounded-md ${
                  showGrid ? 'bg-accent-soft text-accent' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowSafeMargins((v) => !v)}
                title="Toggle safe margin guides"
                className={`p-1.5 rounded-md ${
                  showSafeMargins ? 'bg-accent-soft text-accent' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Frame className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-gray-200">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100))}
                className="p-1.5 rounded text-text-secondary hover:text-text-primary"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-xs font-mono text-text-primary" data-testid="editor-zoom-label">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.15) * 100) / 100))}
                className="p-1.5 rounded text-text-secondary hover:text-text-primary"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Fit to screen"
                className="px-2 py-1 rounded text-[11px] font-medium text-text-secondary hover:text-text-primary border-l border-gray-200"
              >
                Fit
              </button>
              <button
                type="button"
                onClick={handleReset}
                data-testid="editor-reset-btn"
                title="Reset position & zoom"
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-text-secondary hover:text-text-primary"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen((v) => !v)}
                title={isFullscreen ? 'Exit full screen' : 'Full-screen editor'}
                className="p-1.5 rounded text-text-secondary hover:text-text-primary border-l border-gray-200"
              >
                {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowShortcuts((v) => !v)}
                  title="Keyboard shortcuts"
                  className={`p-1.5 rounded border-l border-gray-200 ${
                    showShortcuts ? 'bg-accent-soft text-accent' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                </button>
                {showShortcuts ? (
                  <div className="absolute right-0 mt-2 w-60 p-3 rounded-xl bg-white border border-gray-200 shadow-lg z-40 text-[11px] space-y-1.5">
                    <p className="font-semibold text-text-primary pb-1 border-b border-gray-100">
                      Studio Shortcuts
                    </p>
                    {[
                      ['Hold Space', 'Peek original photo'],
                      ['Arrow Keys', 'Nudge vehicle (Shift = fast)'],
                      ['Ctrl + Scroll', 'Zoom canvas in / out'],
                      ['+ / - / 0', 'Zoom in / out / Fit'],
                      ['Ctrl + Z / Y', 'Undo / Redo'],
                      ['Ctrl + S', 'Save project'],
                    ].map(([k, desc]) => (
                      <div key={k} className="flex items-center justify-between gap-2">
                        <kbd className="px-1.5 py-0.5 rounded bg-gray-100 border border-gray-200 font-mono text-[10px] text-text-primary">
                          {k}
                        </kbd>
                        <span className="text-text-secondary text-right">{desc}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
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
                onClick={() => {
                  setMaskEditKind('cutout');
                  setMaskModalOpen(true);
                }}
                className="font-semibold underline shrink-0"
              >
                Open Mask Editor
              </button>
            </div>
          ) : null}

          {/* Main Interactive Canvas Stage */}
          <div className="flex-1 flex items-center justify-center overflow-hidden min-h-[380px] sm:min-h-[500px]">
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
                  {processing ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
                </div>
                <div className="space-y-1">
                  <h2 className="font-display font-semibold text-lg text-text-primary">
                    {processing ? `Creating Cutout (${progressInfo.percent || 10}%)` : 'Drop Your Photo Here'}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    {processing
                      ? progressInfo.detail || 'Removing background locally to create a crisp transparent PNG.'
                      : 'Supports JPG, PNG (including transparent PNGs), and WebP up to 25 MB.'}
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
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      vehicleInputRef.current?.click();
                    }}
                    className="btn-primary"
                  >
                    <Upload className="w-4 h-4" /> Choose Photo
                  </button>
                )}
              </div>
            ) : (
              <div
                ref={canvasRef}
                data-testid="editor-canvas"
                onPointerMove={onStagePointerMove}
                onPointerUp={onStagePointerUp}
                onPointerCancel={onStagePointerUp}
                onWheel={(e) => {
                  if (e.ctrlKey || e.altKey) {
                    e.preventDefault();
                    const dir = e.deltaY < 0 ? 0.12 : -0.12;
                    setZoom((z) => Math.max(0.5, Math.min(2.5, Math.round((z + dir) * 100) / 100)));
                  }
                }}
                onClick={() => {
                  setSelected(false);
                  if (showShortcuts) setShowShortcuts(false);
                }}
                style={liveCanvasBgStyle}
                className="relative w-full max-w-4xl aspect-[16/10] rounded-xl overflow-hidden border border-gray-300 checkerboard select-none shadow-md"
              >
                <div
                  ref={stageInnerRef}
                  className="absolute inset-0 transition-transform duration-75"
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                >
                  {/* Layer 1: Background Image + Automatic Showroom Wall/Ceiling LED Floor Reflections */}
                  {activeBgUrl ? (
                    <>
                      <img
                        src={activeBgUrl}
                        alt="Selected background"
                        draggable={false}
                        data-testid="editor-bg-layer"
                        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                        style={{
                          transform: `translate(${bgTransform.x * 100}%, ${bgTransform.y * 100}%) scale(${bgTransform.scale})`,
                        }}
                      />
                      <ShowroomFloorLightOverlay
                        bgUrl={canvasBgUrl}
                        bgTransform={bgTransform}
                        intensity={realism.lightReflectionIntensity ?? 68}
                        hasBanner={
                          activePreset?.category === 'Dealership' ||
                          Boolean(branding.enabled && branding.bannerEnabled)
                        }
                      />
                    </>
                  ) : null}

                  {/* Alignment Grid & Safe Margins Overlays */}
                  {showGrid ? (
                    <div
                      className="absolute inset-0 pointer-events-none z-20"
                      style={{
                        backgroundImage:
                          'linear-gradient(to right, rgba(2,132,199,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(2,132,199,0.22) 1px, transparent 1px)',
                        backgroundSize: '12.5% 12.5%',
                      }}
                    />
                  ) : null}
                  {showSafeMargins ? (
                    <div className="absolute inset-[8%] border border-dashed border-sky-500/70 rounded pointer-events-none z-20" />
                  ) : null}

                  {/* Magnetic Center Snapping Guides */}
                  {snapGuide.x ? (
                    <div className="absolute top-0 bottom-0 left-1/2 w-[1.5px] bg-sky-500 z-30 pointer-events-none" />
                  ) : null}
                  {snapGuide.y ? (
                    <div className="absolute left-0 right-0 top-1/2 h-[1.5px] bg-sky-500 z-30 pointer-events-none" />
                  ) : null}

                  {/* Layer 2, 3, 4: Draggable & Resizable Product with Live Shadow, Reflection & Glass/Chrome Preview */}
                  <div
                    onPointerDown={onVehiclePointerDown}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelected(true);
                    }}
                    className={`absolute inset-0 z-10 flex items-center justify-center ${
                      compareMode ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'
                    }`}
                    style={{
                      clipPath:
                        activePreset?.category === 'Dealership' ||
                        (branding.enabled && branding.bannerEnabled)
                          ? 'inset(0 0 12% 0)'
                          : undefined,
                    }}
                  >
                    <div
                      className={`relative max-w-[90%] max-h-[88%] flex items-center justify-center ${
                        selected && !compareMode ? 'ring-1 ring-sky-500/80 rounded' : ''
                      }`}
                      style={{
                        transform: `translate(${transform.x * 100}%, ${
                          (transform.y +
                            (hasVisibleBg
                              ? activePreset?.category === 'Dealership' ||
                                (branding.enabled && branding.bannerEnabled)
                                ? 0.05
                                : 0.085
                              : 0)) *
                          100
                        }%) scale(${hasVisibleBg ? transform.scale * 0.94 : transform.scale}) rotate(${
                          transform.rotate || 0
                        }deg)`,
                      }}
                    >
                      {/* Real-time 3-Layer Perspective Ground Shadow & Optional Floor Reflection */}
                      <VehicleShadowOverlay
                        cutoutUrl={canvasCutoutUrl}
                        visible={
                          hasVisibleBg &&
                          (realism.shadowIntensity > 0 ||
                            realism.reflectionIntensity > 0 ||
                            Number(realism.colorReflectionIntensity ?? 0) > 0)
                        }
                        flipX={Boolean(transform.flipX)}
                        realism={realism}
                        onDominantColor={setDominantCarColor}
                      />
                      <img
                        src={project.cutoutUrl}
                        alt={projectName}
                        draggable={false}
                        data-testid="editor-cutout-img"
                        className="relative z-10 max-w-full max-h-full object-contain pointer-events-none"
                        style={{
                          transform: `scaleX(${transform.flipX ? -1 : 1})`,
                          filter:
                            hasVisibleBg && realism.matchLighting === true
                              ? 'contrast(1.04) saturate(1.03)'
                              : undefined,
                          opacity: glassSeeThroughActive && glassCanvasReady ? 0 : 1,
                        }}
                      />
                      <VehicleGlassCanvas
                        cutoutUrl={canvasCutoutUrl}
                        glassMaskUrl={canvasGlassMaskUrl}
                        bgType={bgType}
                        bgUrl={canvasBgUrl}
                        bgColor={bgColor}
                        bgTransform={bgTransform}
                        transform={transform}
                        floorOffsetY={floorOffsetY}
                        material={material}
                        stageRef={stageInnerRef}
                        zoom={zoom}
                        active={glassSeeThroughActive}
                        onReadyChange={setGlassCanvasReady}
                      />
                      <VehicleGlassLightOverlay
                        cutoutUrl={canvasCutoutUrl}
                        visible={hasVisibleBg && Number(realism.lightReflectionIntensity ?? 0) > 0}
                        flipX={Boolean(transform.flipX)}
                        intensity={realism.lightReflectionIntensity ?? 0}
                      />

                      {/* 4 Aspect-Ratio-Locked Corner Resize Handles */}
                      {selected && !compareMode ? (
                        <>
                          {['tl', 'tr', 'bl', 'br'].map((corner) => (
                            <div
                              key={corner}
                              onPointerDown={(e) => onResizeHandlePointerDown(e, corner)}
                              title="Drag corner to resize without distortion"
                              className={`absolute w-3.5 h-3.5 bg-white border-2 border-accent rounded-full shadow z-30 ${
                                corner === 'tl'
                                  ? '-top-2 -left-2 cursor-nwse-resize'
                                  : corner === 'tr'
                                    ? '-top-2 -right-2 cursor-nesw-resize'
                                    : corner === 'bl'
                                      ? '-bottom-2 -left-2 cursor-nesw-resize'
                                      : '-bottom-2 -right-2 cursor-nwse-resize'
                              }`}
                            />
                          ))}
                        </>
                      ) : null}
                    </div>
                  </div>

                  {/* Layer 5: Live Custom Branding Overlay Preview */}
                  {!compareMode && branding.enabled ? (
                    <>
                      {branding.logoUrl ? (
                        <img
                          src={branding.logoUrl}
                          alt="Company logo"
                          draggable={false}
                          data-testid="editor-brand-logo-preview"
                          className="absolute pointer-events-none object-contain z-10"
                          style={{
                            width: `${branding.logoScale}%`,
                            maxHeight: '16%',
                            opacity: branding.logoOpacity / 100,
                            top: branding.logoPosition.startsWith('top')
                              ? '3.2%'
                              : branding.logoPosition === 'center'
                                ? '50%'
                                : undefined,
                            bottom: branding.logoPosition.startsWith('bottom')
                              ? branding.bannerEnabled
                                ? '14.5%'
                                : '3.2%'
                              : undefined,
                            left: branding.logoPosition.endsWith('left')
                              ? '3.2%'
                              : branding.logoPosition === 'center'
                                ? '50%'
                                : undefined,
                            right: branding.logoPosition.endsWith('right') ? '3.2%' : undefined,
                            transform: branding.logoPosition === 'center' ? 'translate(-50%, -50%)' : undefined,
                          }}
                        />
                      ) : null}

                      {branding.customText?.trim() ? (
                        <span
                          className="absolute top-3 right-4 px-2 py-0.5 rounded text-xs font-bold text-white drop-shadow pointer-events-none z-10"
                          style={{ opacity: branding.logoOpacity / 100 }}
                        >
                          {branding.customText}
                        </span>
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

                  {/* Hold-to-Peek Original Photo Overlay */}
                  {peekOriginal && project.originalUrl ? (
                    <div className="absolute inset-0 z-30 bg-[#0B0D12] pointer-events-none">
                      <img
                        src={project.originalUrl}
                        alt="Original photo preview"
                        draggable={false}
                        className="w-full h-full object-contain"
                      />
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/75 text-white text-[10px] font-mono uppercase tracking-wider border border-white/20">
                        Original Photo (Release to return)
                      </span>
                    </div>
                  ) : null}

                  {/* Before / After Slider */}
                  {compareMode && project.originalUrl ? (
                    <>
                      <div
                        className="absolute inset-0 pointer-events-none"
                        style={{ clipPath: `inset(0 ${100 - comparePercent}% 0 0)` }}
                      >
                        <img
                          src={project.originalUrl}
                          alt="Original photo"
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

                {/* Live Processing Overlay */}
                {processing ? (
                  <div className="absolute inset-0 bg-white/90 backdrop-blur-sm z-40 flex flex-col items-center justify-center gap-3 px-6">
                    <Loader2 className="w-7 h-7 text-accent animate-spin" />
                    <p className="text-xs font-semibold text-text-primary text-center">
                      {progressInfo.detail || 'Creating your studio cutout...'}
                    </p>
                    <div className="w-56 h-2 rounded-full bg-gray-200 overflow-hidden">
                      <div
                        className="h-full bg-accent transition-all duration-300"
                        style={{ width: `${Math.max(6, Math.min(100, progressInfo.percent || 10))}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono text-text-muted">{progressInfo.percent || 10}%</span>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {hasImage ? (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-3 py-1.5 rounded-full bg-white/85 backdrop-blur border border-gray-200/80 text-[11px] font-mono text-text-muted mx-auto shadow-xs">
              <span className="inline-flex items-center gap-1.5 text-text-primary font-medium">
                <span
                  className="w-2.5 h-2.5 rounded-full border border-black/15 inline-block"
                  style={{ backgroundColor: dominantCarColor }}
                  title={`Detected vehicle paint color: ${dominantCarColor}`}
                />
                {project.width}×{project.height}px
              </span>
              <span className="text-gray-300">|</span>
              <span>Shadow {realism.shadowIntensity}%</span>
              <span>Soft {realism.shadowBlur}px</span>
              {glassSeeThroughActive ? (
                <span className="text-sky-700 font-semibold">
                  Glass {material.frontGlassTint ?? 38}%/{material.rearGlassTint ?? 68}%
                </span>
              ) : (
                <span>Refl {realism.reflectionIntensity}%</span>
              )}
              <span className="hidden sm:inline text-gray-300">|</span>
              <span className="hidden sm:inline">Hold Space to peek · Ctrl+Scroll zoom</span>
            </div>
          ) : null}
        </section>

        {/* RIGHT SIDEBAR: Focused Clean Controls (Position & Size / Shadow / Reflection & Glass / Branding) + Download */}
        <aside className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-gray-200 bg-white p-4 space-y-4 overflow-y-auto">
          {/* Inspector Switcher */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-gray-100 border border-gray-200">
            {[
              { id: 'position', label: 'Position', step: 3 },
              { id: 'shadow', label: 'Shadow', step: 4 },
              { id: 'reflection', label: 'Glass/Refl', step: 5 },
              { id: 'branding', label: 'Brand', step: 6 },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`editor-tab-${t.id}`}
                onClick={() => {
                  setActiveRightTab(t.id);
                  setActiveStep(t.step);
                }}
                className={`py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                  activeRightTab === t.id
                    ? 'bg-white text-text-primary shadow-sm font-semibold'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* PANEL A: POSITION & SIZE */}
          {activeRightTab === 'position' ? (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-text-primary">Position &amp; Size</p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTransform({ x: 0, y: 0, scale: 0.85, flipX: transform.flipX, rotate: 0 });
                      pushHistory();
                    }}
                    className="px-2 py-0.5 rounded text-[11px] border border-gray-200 hover:border-gray-400"
                  >
                    Center
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTransform((p) => ({ ...p, x: 0, y: 0, scale: 0.88 }));
                      pushHistory();
                    }}
                    className="px-2 py-0.5 rounded text-[11px] border border-gray-200 hover:border-gray-400"
                  >
                    Fit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTransform((p) => ({ ...p, x: 0, y: 0, scale: 1.05 }));
                      pushHistory();
                    }}
                    className="px-2 py-0.5 rounded text-[11px] border border-gray-200 hover:border-gray-400"
                  >
                    Fill
                  </button>
                </div>
              </div>

              {/* Simple Directional Nudges + Flip + Rotate */}
              <div className="grid grid-cols-5 gap-1">
                <button
                  type="button"
                  title="Move Left (Left Arrow)"
                  onClick={() => setTransform((p) => ({ ...p, x: Math.max(-0.5, Number((p.x - 0.03).toFixed(2))) }))}
                  className="p-2 rounded-lg border border-gray-200 hover:border-gray-400 flex justify-center"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Move Up (Up Arrow)"
                  onClick={() => setTransform((p) => ({ ...p, y: Math.max(-0.5, Number((p.y - 0.03).toFixed(2))) }))}
                  className="p-2 rounded-lg border border-gray-200 hover:border-gray-400 flex justify-center"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Move Down (Down Arrow)"
                  onClick={() => setTransform((p) => ({ ...p, y: Math.min(0.5, Number((p.y + 0.03).toFixed(2))) }))}
                  className="p-2 rounded-lg border border-gray-200 hover:border-gray-400 flex justify-center"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Move Right (Right Arrow)"
                  onClick={() => setTransform((p) => ({ ...p, x: Math.min(0.5, Number((p.x + 0.03).toFixed(2))) }))}
                  className="p-2 rounded-lg border border-gray-200 hover:border-gray-400 flex justify-center"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Flip Horizontally"
                  data-testid="editor-flip-btn"
                  onClick={() => {
                    setTransform((p) => ({ ...p, flipX: !p.flipX }));
                    pushHistory();
                  }}
                  className={`p-2 rounded-lg border flex justify-center ${
                    transform.flipX ? 'bg-[#0B0D12] text-white border-[#0B0D12]' : 'border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-text-secondary">
                  <span>Size</span>
                  <span className="font-mono text-text-primary">{Math.round(transform.scale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={1.4}
                  step={0.05}
                  value={transform.scale}
                  onChange={(e) => setTransform((p) => ({ ...p, scale: Number(e.target.value) }))}
                  onMouseUp={() => pushHistory()}
                  data-testid="editor-scale-slider"
                  className="w-full accent-[#0284C7]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-text-secondary">
                  <span>Rotate</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-text-primary">{transform.rotate || 0}°</span>
                    <button
                      type="button"
                      title="Rotate -15°"
                      onClick={() => {
                        setTransform((p) => ({ ...p, rotate: Math.max(-180, (p.rotate || 0) - 15) }));
                        pushHistory();
                      }}
                      className="p-0.5 rounded border border-gray-200"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Rotate +15°"
                      onClick={() => {
                        setTransform((p) => ({ ...p, rotate: Math.min(180, (p.rotate || 0) + 15) }));
                        pushHistory();
                      }}
                      className="p-0.5 rounded border border-gray-200"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min={-45}
                  max={45}
                  step={1}
                  value={transform.rotate || 0}
                  onChange={(e) => setTransform((p) => ({ ...p, rotate: Number(e.target.value) }))}
                  onMouseUp={() => pushHistory()}
                  data-testid="editor-rotate-slider"
                  className="w-full accent-[#0284C7]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-text-secondary">
                  <span>Move Left / Right</span>
                  <span className="font-mono text-text-primary">{Math.round(transform.x * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={-0.4}
                  max={0.4}
                  step={0.02}
                  value={transform.x}
                  onChange={(e) => setTransform((p) => ({ ...p, x: Number(e.target.value) }))}
                  onMouseUp={() => pushHistory()}
                  className="w-full accent-[#0284C7]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-text-secondary">
                  <span>Move Up / Down</span>
                  <span className="font-mono text-text-primary">{Math.round(transform.y * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={-0.4}
                  max={0.4}
                  step={0.02}
                  value={transform.y}
                  onChange={(e) => setTransform((p) => ({ ...p, y: Number(e.target.value) }))}
                  onMouseUp={() => pushHistory()}
                  className="w-full accent-[#0284C7]"
                />
              </div>

              {/* Placement Presets + Save My Preset */}
              <div className="space-y-2 pt-2 border-t border-gray-200">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-mono uppercase text-text-muted">Placement Presets</p>
                  <button
                    type="button"
                    onClick={saveCustomPlacement}
                    className="text-[11px] font-medium text-accent hover:underline"
                  >
                    + Save Current
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[...PLACEMENT_PRESETS, ...customPlacements].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.desc || 'Saved placement preset'}
                      onClick={() => {
                        setTransform((prev) => ({ ...prev, ...preset.transform }));
                        pushHistory();
                      }}
                      className="px-2 py-1.5 rounded-lg border border-gray-200 hover:border-gray-400 text-left text-[11px] font-medium text-text-primary truncate bg-white"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {/* PANEL B: 1-CLICK STUDIO LOOKS + SHADOW PRESETS + IN-SHADOW EXACT COLOR REFLECTION */}
          {activeRightTab === 'shadow' ? (
            <div className="space-y-3.5">
              {/* 1-Click Dealership Studio Looks */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                  1-Click Showroom Looks
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {STUDIO_LOOK_PRESETS.map((look) => (
                    <button
                      key={look.id}
                      type="button"
                      title={look.desc}
                      onClick={() => applyStudioLook(look)}
                      className={`px-2.5 py-2 rounded-lg border text-left transition-all ${
                        activeStudioLook === look.id
                          ? 'bg-[#0B0D12] text-white border-[#0B0D12] shadow-xs'
                          : 'bg-white text-text-primary border-gray-200 hover:border-gray-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold truncate">{look.label}</span>
                        <span
                          className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                            activeStudioLook === look.id
                              ? 'bg-white/15 text-sky-300'
                              : 'bg-gray-100 text-text-muted'
                          }`}
                        >
                          {look.tag}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                <p className="text-xs font-semibold text-text-primary inline-flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-accent" /> Shadow Presets
                </p>
                <span className="text-[11px] font-mono text-text-muted">{realism.shadowIntensity}%</span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {SHADOW_PRESETS.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    data-testid={`shadow-preset-${sp.id}`}
                    onClick={() => {
                      setActiveStudioLook('');
                      setRealism((p) => ({ ...p, shadowPreset: sp.id, ...sp.values }));
                      pushHistory();
                    }}
                    className={`py-2 rounded-lg text-xs font-medium border ${
                      realism.shadowPreset === sp.id
                        ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                        : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>

              {/* Direct Shadow Opacity & Softness Controls */}
              <div className="p-3 rounded-xl bg-bg-subtle border border-gray-200 space-y-2.5">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-text-secondary">
                    <span className="font-semibold text-text-primary">Shadow Opacity</span>
                    <span className="font-mono text-text-primary">{realism.shadowIntensity ?? 88}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={realism.shadowIntensity ?? 88}
                    data-testid="editor-shadow-opacity-slider"
                    onChange={(e) => {
                      setActiveStudioLook('');
                      setRealism((p) => ({
                        ...p,
                        shadowPreset: 'custom',
                        shadowIntensity: Number(e.target.value),
                      }));
                    }}
                    onMouseUp={() => pushHistory()}
                    className="w-full accent-[#0284C7]"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-text-secondary">
                    <span className="font-semibold text-text-primary">Shadow Softness</span>
                    <span className="font-mono text-text-primary">{realism.shadowBlur ?? 14}px</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={36}
                    value={realism.shadowBlur ?? 14}
                    data-testid="editor-shadow-softness-slider"
                    onChange={(e) => {
                      setActiveStudioLook('');
                      setRealism((p) => ({
                        ...p,
                        shadowPreset: 'custom',
                        shadowBlur: Number(e.target.value),
                      }));
                    }}
                    onMouseUp={() => pushHistory()}
                    className="w-full accent-[#0284C7]"
                  />
                </div>
                <p className="text-[10px] text-text-muted leading-snug">
                  Perspective-tracked from tyre contact points (tight contact + under-chassis + soft ambient). Moves &amp; scales with the vehicle.
                </p>
              </div>

              <label className="flex items-center justify-between text-xs text-text-secondary cursor-pointer pt-1">
                <span>Match Background Lighting</span>
                <input
                  type="checkbox"
                  checked={realism.matchLighting === true}
                  onChange={(e) => {
                    setRealism((p) => ({ ...p, matchLighting: e.target.checked }));
                    pushHistory();
                  }}
                  className="accent-[#0284C7] w-4 h-4"
                />
              </label>

              <button
                type="button"
                onClick={() => setShowAdvShadow((v) => !v)}
                className="w-full flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-bg-subtle border border-gray-200 text-xs font-medium text-text-secondary"
              >
                <span>Advanced Shadow Settings</span>
                {showAdvShadow ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {showAdvShadow ? (
                <div className="space-y-2.5 p-3 rounded-xl bg-bg-subtle border border-gray-200">
                  {[
                    { key: 'shadowIntensity', label: 'Transparency / Strength', min: 0, max: 100, unit: '%' },
                    { key: 'shadowBlur', label: 'Blur Softness', min: 0, max: 32, unit: 'px' },
                    { key: 'shadowSize', label: 'Shadow Size', min: 70, max: 140, unit: '%' },
                    { key: 'shadowDistance', label: 'Distance', min: -10, max: 20, unit: '' },
                    { key: 'shadowDirection', label: 'Light Direction', min: -45, max: 45, unit: '°' },
                  ].map((ctrl) => (
                    <div key={ctrl.key} className="space-y-0.5">
                      <div className="flex justify-between text-[11px] text-text-secondary">
                        <span>{ctrl.label}</span>
                        <span className="font-mono text-text-primary">
                          {realism[ctrl.key] ?? 0}
                          {ctrl.unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={ctrl.min}
                        max={ctrl.max}
                        value={realism[ctrl.key] ?? 0}
                        onChange={(e) =>
                          setRealism((p) => ({ ...p, shadowPreset: 'custom', [ctrl.key]: Number(e.target.value) }))
                        }
                        onMouseUp={() => pushHistory()}
                        className="w-full accent-[#0284C7]"
                      />
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* PANEL C: SEE-THROUGH CAR GLASS + FLOOR REFLECTION + CHROME */}
          {activeRightTab === 'reflection' ? (
            <div className="space-y-4">
              {/* Dedicated See-Through Car Glass Module */}
              <div className="p-3 rounded-xl bg-sky-50/60 border border-sky-200/80 space-y-2.5" data-testid="see-through-glass-panel">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-text-primary inline-flex items-center gap-1.5">
                      <Droplets className="w-3.5 h-3.5 text-sky-600" /> See-Through Car Glass
                    </p>
                    <p className="text-[10px] text-text-muted mt-0.5">
                      {activeGlassMaskKey
                        ? 'AI window mask active — new background shows live through glass.'
                        : 'Paint or auto-detect windows to reveal the new background through glass.'}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={material.glassEnabled !== false}
                      data-testid="editor-glass-enabled-toggle"
                      onChange={(e) => {
                        setMaterial((p) => ({ ...p, glassEnabled: e.target.checked }));
                        pushHistory();
                      }}
                      className="accent-[#0284C7] w-4 h-4"
                    />
                    On
                  </label>
                </div>

                {material.glassEnabled !== false ? (
                  <>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-text-secondary">
                        <span>Front Window Tint</span>
                        <span className="font-mono text-text-primary font-semibold">
                          {material.frontGlassTint ?? 38}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={90}
                        value={material.frontGlassTint ?? 38}
                        data-testid="editor-front-glass-tint-slider"
                        onChange={(e) =>
                          setMaterial((p) => ({ ...p, frontGlassTint: Number(e.target.value) }))
                        }
                        onMouseUp={() => pushHistory()}
                        className="w-full accent-[#0284C7]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-text-secondary">
                        <span>Rear Privacy Glass Tint</span>
                        <span className="font-mono text-text-primary font-semibold">
                          {material.rearGlassTint ?? 68}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={94}
                        value={material.rearGlassTint ?? 68}
                        data-testid="editor-rear-glass-tint-slider"
                        onChange={(e) =>
                          setMaterial((p) => ({ ...p, rearGlassTint: Number(e.target.value) }))
                        }
                        onMouseUp={() => pushHistory()}
                        className="w-full accent-[#0284C7]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-text-secondary">
                        <span>Natural Glass Glare</span>
                        <span className="font-mono text-text-primary">
                          {material.glassGlarePreserve ?? 45}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={material.glassGlarePreserve ?? 45}
                        data-testid="editor-glass-glare-slider"
                        onChange={(e) =>
                          setMaterial((p) => ({ ...p, glassGlarePreserve: Number(e.target.value) }))
                        }
                        onMouseUp={() => pushHistory()}
                        className="w-full accent-[#0284C7]"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={!hasImage || !project?.id}
                      data-testid="editor-glass-brush-btn"
                      onClick={() => {
                        setMaskEditKind('glass');
                        setMaskModalOpen(true);
                      }}
                      className="btn-outline w-full !py-1.5 text-[11px] bg-white"
                    >
                      <Brush className="w-3.5 h-3.5" /> Correct Glass Mask (Brush)
                    </button>
                  </>
                ) : null}
              </div>

              {/* Floor Reflection Presets */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-text-primary">Floor Reflection</p>
                  <span className="text-[11px] font-mono text-text-muted">{realism.reflectionIntensity}%</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {REFLECTION_PRESETS.map((rp) => (
                    <button
                      key={rp.id}
                      type="button"
                      data-testid={`reflection-preset-${rp.id}`}
                      onClick={() => {
                        setRealism((p) => ({ ...p, reflectionPreset: rp.id, ...rp.values }));
                        pushHistory();
                      }}
                      className={`py-1.5 rounded-lg text-[11px] font-medium border ${
                        realism.reflectionPreset === rp.id
                          ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                          : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                      }`}
                    >
                      {rp.label}
                    </button>
                  ))}
                </div>

                {/* Exact Car Paint Color Reflection Inside Shadow & Floor */}
                <div className="space-y-1 pt-2 border-t border-gray-100">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-text-primary inline-flex items-center gap-1.5">
                      <Palette className="w-3 h-3 text-accent" /> Exact Paint Color Reflection
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/20 inline-block"
                        style={{ backgroundColor: dominantCarColor }}
                      />
                    </span>
                    <span className="font-mono text-text-muted">
                      {realism.colorReflectionIntensity ?? 75}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={realism.colorReflectionIntensity ?? 75}
                    onChange={(e) => {
                      setActiveStudioLook('');
                      setRealism((p) => ({
                        ...p,
                        colorReflectionIntensity: Number(e.target.value),
                      }));
                    }}
                    onMouseUp={() => pushHistory()}
                    className="w-full accent-[#0284C7]"
                  />
                </div>

                {/* Showroom LED Light Reflections Slider (Floor LED Beams + Car Window/Roof Sheen) */}
                <div className="space-y-1 pt-2 border-t border-gray-100">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-text-primary inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-accent" /> Showroom Light Reflection
                    </span>
                    <span className="font-mono text-text-muted">
                      {realism.lightReflectionIntensity ?? 65}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={realism.lightReflectionIntensity ?? 65}
                    data-testid="editor-light-reflection-slider"
                    onChange={(e) =>
                      setRealism((p) => ({
                        ...p,
                        lightReflectionIntensity: Number(e.target.value),
                      }))
                    }
                    onMouseUp={() => pushHistory()}
                    className="w-full accent-[#0284C7]"
                  />
                  <p className="text-[10px] text-text-muted">
                    Wall LED floor beams + studio light reflections on car windows &amp; roofline.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAdvReflection((v) => !v)}
                  className="w-full flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-bg-subtle border border-gray-200 text-xs font-medium text-text-secondary"
                >
                  <span>Advanced Reflection Settings</span>
                  {showAdvReflection ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                {showAdvReflection ? (
                  <div className="space-y-2 p-2.5 rounded-xl bg-bg-subtle border border-gray-200">
                    {[
                      { key: 'reflectionIntensity', label: 'Reflection Strength', min: 0, max: 100, unit: '%' },
                      { key: 'reflectionBlur', label: 'Blur', min: 1, max: 10, unit: 'px' },
                      { key: 'reflectionFade', label: 'Fade', min: 25, max: 100, unit: '%' },
                      { key: 'reflectionOffset', label: 'Position Offset', min: -10, max: 15, unit: '' },
                    ].map((ctrl) => (
                      <div key={ctrl.key} className="space-y-0.5">
                        <div className="flex justify-between text-[11px] text-text-secondary">
                          <span>{ctrl.label}</span>
                          <span className="font-mono text-text-primary">
                            {realism[ctrl.key] ?? 0}
                            {ctrl.unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={ctrl.min}
                          max={ctrl.max}
                          value={realism[ctrl.key] ?? 0}
                          onChange={(e) =>
                            setRealism((p) => ({
                              ...p,
                              reflectionPreset: 'custom',
                              [ctrl.key]: Number(e.target.value),
                            }))
                          }
                          onMouseUp={() => pushHistory()}
                          className="w-full accent-[#0284C7]"
                        />
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Dedicated Section: Transparency & Reflections (Glass / Chrome) */}
              <div className="space-y-3 pt-3 border-t border-gray-200" data-testid="transparency-reflections-panel">
                <div>
                  <p className="text-xs font-semibold text-text-primary inline-flex items-center gap-1.5">
                    <Droplets className="w-3.5 h-3.5 text-accent" /> Transparency &amp; Reflections
                  </p>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    Reveal new backgrounds through glass or blend reflections on chrome non-destructively.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'opaque', label: 'Standard' },
                    { id: 'glass', label: 'Glass' },
                    { id: 'chrome', label: 'Chrome' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`material-mode-${m.id}`}
                      onClick={() => {
                        setMaterial((prev) => ({ ...prev, mode: m.id }));
                        pushHistory();
                      }}
                      className={`py-1.5 rounded-lg text-[11px] font-medium border ${
                        material.mode === m.id
                          ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                          : 'bg-white text-text-secondary border-gray-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {material.mode === 'glass' ? (
                  <div className="space-y-2.5 p-3 rounded-xl bg-bg-subtle border border-gray-200">
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[11px] text-text-secondary">
                        <span>Transparency Strength</span>
                        <span className="font-mono text-text-primary">{material.transparencyStrength}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={85}
                        value={material.transparencyStrength}
                        onChange={(e) =>
                          setMaterial((p) => ({ ...p, transparencyStrength: Number(e.target.value) }))
                        }
                        className="w-full accent-[#0284C7]"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[11px] text-text-secondary">
                        <span>Background Visibility</span>
                        <span className="font-mono text-text-primary">{material.backgroundVisibility}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={90}
                        value={material.backgroundVisibility}
                        onChange={(e) =>
                          setMaterial((p) => ({ ...p, backgroundVisibility: Number(e.target.value) }))
                        }
                        className="w-full accent-[#0284C7]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!hasImage || !project?.id}
                      onClick={() => {
                        setMaskEditKind('glass');
                        setMaskModalOpen(true);
                      }}
                      className="btn-outline w-full !py-1.5 text-[11px]"
                    >
                      <Brush className="w-3.5 h-3.5" /> Paint Transparent Glass Areas
                    </button>
                  </div>
                ) : null}

                {material.mode === 'chrome' ? (
                  <div className="space-y-2.5 p-3 rounded-xl bg-bg-subtle border border-gray-200">
                    <label className="flex items-center justify-between text-[11px] text-text-primary cursor-pointer">
                      <span className="inline-flex items-center gap-1">
                        <Shield className="w-3 h-3 text-accent" /> Preserve Original Highlights
                      </span>
                      <input
                        type="checkbox"
                        checked={material.preserveOriginalReflections !== false}
                        onChange={(e) =>
                          setMaterial((p) => ({ ...p, preserveOriginalReflections: e.target.checked }))
                        }
                        className="accent-[#0284C7] w-3.5 h-3.5"
                      />
                    </label>
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[11px] text-text-secondary">
                        <span>Reflection Strength</span>
                        <span className="font-mono text-text-primary">{material.reflectionStrength}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={material.reflectionStrength}
                        onChange={(e) =>
                          setMaterial((p) => ({ ...p, reflectionStrength: Number(e.target.value) }))
                        }
                        className="w-full accent-[#0284C7]"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[11px] text-text-secondary">
                        <span>Background Blending</span>
                        <span className="font-mono text-text-primary">{material.backgroundBlending}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={70}
                        value={material.backgroundBlending}
                        onChange={(e) =>
                          setMaterial((p) => ({ ...p, backgroundBlending: Number(e.target.value) }))
                        }
                        className="w-full accent-[#0284C7]"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!hasImage || !project?.id}
                      onClick={() => {
                        setMaskEditKind('chrome');
                        setMaskModalOpen(true);
                      }}
                      className="btn-outline w-full !py-1.5 text-[11px]"
                    >
                      <Brush className="w-3.5 h-3.5" /> Paint Reflection Mask
                    </button>
                    <p className="text-[10px] text-text-muted leading-snug">
                      Chrome stays solid — never turned transparent. Complex reflection areas can be painted manually above.
                    </p>
                  </div>
                ) : null}

                {/* Edge Quality Controls */}
                <div className="space-y-2 pt-1">
                  <p className="text-[10px] font-mono uppercase text-text-muted">Edge Refinement</p>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="text-[10px] text-text-secondary">
                      Feather ({material.edgeFeather}px)
                      <input
                        type="range"
                        min={0}
                        max={6}
                        value={material.edgeFeather}
                        onChange={(e) => setMaterial((p) => ({ ...p, edgeFeather: Number(e.target.value) }))}
                        className="w-full accent-[#0284C7]"
                      />
                    </label>
                    <label className="text-[10px] text-text-secondary">
                      Shift ({material.maskShift}px)
                      <input
                        type="range"
                        min={-3}
                        max={3}
                        value={material.maskShift}
                        onChange={(e) => setMaterial((p) => ({ ...p, maskShift: Number(e.target.value) }))}
                        className="w-full accent-[#0284C7]"
                      />
                    </label>
                    <label className="text-[10px] text-text-secondary">
                      Anti-Halo ({material.haloRemoval}%)
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={material.haloRemoval}
                        onChange={(e) => setMaterial((p) => ({ ...p, haloRemoval: Number(e.target.value) }))}
                        className="w-full accent-[#0284C7]"
                      />
                    </label>
                  </div>
                  {material.materialMaskUrl ? (
                    <button
                      type="button"
                      onClick={() => setMaterial((p) => ({ ...p, materialMaskUrl: '' }))}
                      className="text-[11px] text-red-600 hover:underline"
                    >
                      Restore Original Appearance (Clear Mask)
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {/* PANEL D: BRANDING */}
          {activeRightTab === 'branding' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-text-primary inline-flex items-center gap-1.5">
                  <BadgeCheck className="w-3.5 h-3.5 text-accent" /> Company Branding
                </p>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(branding.enabled)}
                    onChange={(e) => {
                      setBranding((p) => ({ ...p, enabled: e.target.checked }));
                      pushHistory();
                    }}
                    data-testid="editor-branding-toggle"
                    className="accent-[#0284C7] w-4 h-4"
                  />
                  On
                </label>
              </div>

              <div className="space-y-2.5 p-3 rounded-xl bg-bg-subtle border border-gray-200">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={uploadingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="btn-outline !py-1.5 !px-2.5 text-xs flex-1"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingLogo ? 'Uploading...' : branding.logoUrl ? 'Change Logo' : 'Upload Logo'}
                  </button>
                  {branding.logoUrl ? (
                    <button
                      type="button"
                      onClick={() => setBranding((p) => ({ ...p, logoUrl: '' }))}
                      className="text-xs text-red-600 px-1.5"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>

                <div>
                  <label className="text-[10px] font-mono uppercase text-text-muted block mb-1">
                    Logo Position
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { id: 'top-left', label: 'Top Left' },
                      { id: 'top-right', label: 'Top Right' },
                      { id: 'center', label: 'Center' },
                      { id: 'bottom-left', label: 'Bottom Left' },
                      { id: 'bottom-right', label: 'Bottom Right' },
                    ].map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setBranding((p) => ({ ...p, enabled: true, logoPosition: pos.id }))}
                        className={`py-1 rounded text-[10px] font-medium border ${
                          branding.logoPosition === pos.id
                            ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                            : 'bg-white text-text-secondary border-gray-200'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] text-text-secondary">
                    Size ({branding.logoScale}%)
                    <input
                      type="range"
                      min={8}
                      max={35}
                      value={branding.logoScale}
                      onChange={(e) => setBranding((p) => ({ ...p, logoScale: Number(e.target.value) }))}
                      className="w-full accent-[#0284C7]"
                    />
                  </label>
                  <label className="text-[11px] text-text-secondary">
                    Transparency ({branding.logoOpacity}%)
                    <input
                      type="range"
                      min={25}
                      max={100}
                      value={branding.logoOpacity}
                      onChange={(e) => setBranding((p) => ({ ...p, logoOpacity: Number(e.target.value) }))}
                      className="w-full accent-[#0284C7]"
                    />
                  </label>
                </div>

                <input
                  type="text"
                  placeholder="Optional watermark text..."
                  value={branding.customText || ''}
                  onChange={(e) => setBranding((p) => ({ ...p, enabled: true, customText: e.target.value }))}
                  className="digi-input !py-1.5 text-xs"
                />

                <label className="flex items-center justify-between text-xs font-medium text-text-primary cursor-pointer pt-1">
                  <span>Show Dealership Footer Bar</span>
                  <input
                    type="checkbox"
                    checked={Boolean(branding.bannerEnabled)}
                    onChange={(e) =>
                      setBranding((p) => ({ ...p, enabled: true, bannerEnabled: e.target.checked }))
                    }
                    data-testid="editor-banner-toggle"
                    className="accent-[#0284C7] w-3.5 h-3.5"
                  />
                </label>

                {branding.bannerEnabled ? (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      placeholder="Dealership Name"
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

                <button
                  type="button"
                  disabled={savingBrandKit}
                  onClick={handleSaveBrandKit}
                  data-testid="editor-save-brandkit-btn"
                  className="btn-outline w-full !py-1.5 text-xs"
                >
                  {savingBrandKit ? 'Saving...' : 'Save Branding Preset'}
                </button>
              </div>
            </div>
          ) : null}

          {/* STEP 7: ALWAYS-ACCESSIBLE DOWNLOAD PANEL */}
          <div ref={rightDownloadRef} className="space-y-3 pt-3 border-t border-gray-200">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-mono uppercase tracking-wider text-text-muted">
                7. Download
              </p>
              <span className="text-[10px] font-mono text-text-muted">Est. ~{estKb} KB</span>
            </div>

            {/* Export Size Presets */}
            <select
              aria-label="Export size preset"
              value={sizePreset}
              onChange={(e) => setSizePreset(e.target.value)}
              data-testid="export-size-preset"
              className="studio-input !py-1.5 text-xs"
            >
              {EXPORT_SIZE_PRESETS.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.label}
                </option>
              ))}
            </select>

            {sizePreset === 'custom' ? (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={200}
                  max={4096}
                  value={customWidth}
                  onChange={(e) => setCustomWidth(Number(e.target.value))}
                  placeholder="Width"
                  className="studio-input !py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={200}
                  max={4096}
                  value={customHeight}
                  onChange={(e) => setCustomHeight(Number(e.target.value))}
                  placeholder="Height"
                  className="studio-input !py-1.5 text-xs"
                />
              </div>
            ) : null}

            {/* Formats: PNG / JPG / WebP */}
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'jpeg', label: 'JPG', disabled: bgType === 'transparent' },
                { id: 'png', label: 'PNG', disabled: false },
                { id: 'webp', label: 'WebP', disabled: false },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  disabled={f.disabled}
                  onClick={() => setFormat(f.id)}
                  className={`py-1.5 rounded-lg text-xs font-mono border disabled:opacity-40 ${
                    (bgType === 'transparent' && format === 'jpeg' ? 'png' : format) === f.id
                      ? 'border-[#0B0D12] bg-[#0B0D12] text-white'
                      : 'border-gray-200 text-text-secondary'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {format !== 'png' && bgType !== 'transparent' ? (
              <div className="space-y-0.5">
                <div className="flex justify-between text-[11px] text-text-secondary">
                  <span>Quality</span>
                  <span className="font-mono text-text-primary">{qualityPct}%</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={100}
                  value={qualityPct}
                  onChange={(e) => setQualityPct(Number(e.target.value))}
                  className="w-full accent-[#0284C7]"
                />
              </div>
            ) : null}

            {/* 500 KB & Full HD Export Buttons (preserving entitlement rules & testids) */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={!hasImage || Boolean(downloading)}
                onClick={() => handleDownload('500kb')}
                data-testid="download-500kb-btn"
                className="btn-outline w-full !py-2 text-xs"
              >
                {downloading === '500kb' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Download Web (≤ 500 KB)
              </button>

              <button
                type="button"
                disabled={!hasImage || isFreeLockedHd || Boolean(downloading)}
                onClick={() => handleDownload('hd')}
                data-testid="download-hd-btn"
                className="btn-primary w-full !py-2 text-xs"
              >
                {downloading === 'hd' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isFreeLockedHd ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {isFreeLockedHd ? 'Full HD ($0.29 / image)' : 'Download Full HD'}
              </button>

              <button
                type="button"
                disabled={!hasImage || copyingImage || Boolean(downloading)}
                onClick={handleCopyToClipboard}
                data-testid="copy-image-clipboard-btn"
                className="btn-outline w-full !py-1.5 text-xs"
              >
                {copyingImage ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : copiedRecently ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <ClipboardCopy className="w-3.5 h-3.5" />
                )}
                {copiedRecently ? 'Copied PNG to Clipboard!' : 'Copy Studio Photo'}
              </button>
            </div>

            {/* Compact Usage Summary */}
            <div className="p-2.5 rounded-lg bg-bg-subtle border border-gray-200 grid grid-cols-3 gap-2 text-center text-[11px]">
              <div>
                <p className="text-text-muted">Free</p>
                <p className="font-mono font-semibold text-text-primary" data-testid="editor-free-remaining">
                  {isUnlimited ? '∞' : `${usage.remainingFreeImages} / ${usage.freeLimit}`}
                </p>
              </div>
              <div>
                <p className="text-text-muted">Used</p>
                <p className="font-mono font-semibold text-text-primary" data-testid="editor-total-processed">
                  {usage.totalImagesProcessed}
                </p>
              </div>
              <div>
                <p className="text-text-muted">Billable</p>
                <p className="font-mono font-semibold text-accent" data-testid="editor-billable-usd">
                  ${usage.billableAmountUsd}
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Unified Non-Destructive Mask, Glass Transparency & Chrome Reflection Modal */}
      {project?.id ? (
        <MaskRefineModal
          open={maskModalOpen}
          onClose={() => setMaskModalOpen(false)}
          originalUrl={`/api/projects/${project.id}/asset?kind=original`}
          cutoutUrl={`/api/projects/${project.id}/asset?kind=cutout&v=${encodeURIComponent(project.cutoutUrl || '')}`}
          existingMaskUrl={maskEditKind === 'glass' ? canvasGlassMaskUrl : ''}
          backgroundPreviewUrl={canvasBgUrl}
          projectId={project.id}
          editKind={maskEditKind}
          onSaved={(newCutoutUrl) => {
            setProject((prev) => (prev ? { ...prev, cutoutUrl: newCutoutUrl } : prev));
            setAiWarning('');
            setSaveState('saved');
            toast({ title: 'Cutout updated' });
          }}
          onMaterialMaskSaved={(maskUrl, mode) => {
            if (mode === 'glass') {
              setMaterial((prev) => ({
                ...prev,
                glassEnabled: true,
                glassMaskUrl: maskUrl,
              }));
              setProject((prev) =>
                prev
                  ? {
                      ...prev,
                      material: { ...(prev.material || {}), glassEnabled: true, glassMaskUrl: maskUrl },
                    }
                  : prev
              );
              setSaveState('saved');
              toast({ title: 'Glass mask updated', description: 'See-through windows recomposed live.' });
            } else {
              setMaterial((prev) => ({ ...prev, mode, materialMaskUrl: maskUrl }));
              setSaveState('saved');
              toast({ title: 'Chrome reflection mask applied' });
            }
          }}
        />
      ) : null}
    </div>
  );
}
