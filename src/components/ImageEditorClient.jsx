'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Undo2,
  Redo2,
  SplitSquareHorizontal,
  ZoomIn,
  ZoomOut,
  Download,
  Check,
  Loader2,
  Upload,
  Move,
  Image as ImageIcon,
  Sun,
  Droplets,
  Brush,
  Scissors,
  Eraser,
  PenTool,
  Trash2,
  BadgeCheck,
  Hand,
  Eye,
  Lock,
  ClipboardCopy,
  MoveHorizontal,
  RotateCw,
  AlertTriangle,
  Keyboard,
  Layers,
  ChevronDown,
  X,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { getBuiltinBackgroundById } from '@/lib/backgrounds';
import {
  EXPORT_SIZE_PRESETS,
  DEFAULT_REALISM,
  DEFAULT_MATERIAL,
  DEFAULT_BG_TRANSFORM,
  getSolidBackgroundById,
  estimateExportBytes,
} from '@/lib/studio-presets';
import VehicleShadowOverlay from './VehicleShadowOverlay';
import VehicleGlassCanvas from './VehicleGlassCanvas';
import { ShowroomFloorLightOverlay, VehicleGlassLightOverlay } from './ShowroomLightOverlay';
import OnCanvasMaskBrush from './OnCanvasMaskBrush';
import EditorLayersPanel from './EditorLayersPanel';
import EditorOptionsBar from './EditorOptionsBar';
import EditorPropertiesPanel from './EditorPropertiesPanel';
import { useToast } from './ToastProvider';

const FAV_STORAGE_KEY = 'tsw_fav_backgrounds_v1';
const EXPORT_STORAGE_KEY = 'tsw_last_export_v1';
const PLACEMENT_STORAGE_KEY = 'tsw_custom_placements_v1';

const TOOLS = [
  { id: 'move', label: 'Move', shortcut: 'V', icon: Move, layer: 'car' },
  { id: 'background', label: 'Backdrop', shortcut: 'B', icon: ImageIcon, layer: 'background' },
  { id: 'erase', label: 'Erase', shortcut: 'E', icon: Eraser, layer: 'car' },
  { id: 'glass', label: 'Windows', shortcut: 'G', icon: Droplets, layer: 'car' },
  { id: 'brush', label: 'Free Cut', shortcut: 'M', icon: Scissors, layer: 'car' },
  { id: 'shadow', label: 'Shadow', shortcut: 'S', icon: Sun, layer: 'shadow' },
  { id: 'brand', label: 'Logo', shortcut: 'T', icon: BadgeCheck, layer: 'branding' },
  { id: 'hand', label: 'Pan', shortcut: 'H', icon: Hand, layer: null },
];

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
  const workspaceRef = useRef(null);
  const stageRef = useRef(null);
  const carBoxRef = useRef(null);
  const brushRef = useRef(null);
  const downloadMenuRef = useRef(null);

  const [usage, setUsage] = useState(initialUser.usage);
  const [project, setProject] = useState(initialProject);
  const [projectName, setProjectName] = useState(initialProject?.name || 'Untitled Vehicle');
  const [vehicleType, setVehicleType] = useState(initialProject?.vehicleType || defaultVehicle);

  // Photoshop-style Tool & Layer Selection
  const [activeTool, setActiveTool] = useState('move'); // 'move'|'background'|'shadow'|'glass'|'brush'|'brand'|'hand'
  const [selectedLayer, setSelectedLayer] = useState('car'); // 'branding'|'car'|'reflection'|'shadow'|'background'
  const [carSelected, setCarSelected] = useState(true);
  const [layerVis, setLayerVis] = useState({
    branding: true,
    car: true,
    reflection: true,
    shadow: true,
    background: true,
  });

  // Mobile sheet state
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileSheetView, setMobileSheetView] = useState('tool'); // 'tool' | 'layers'

  // Background state
  const [bgType, setBgType] = useState(initialProject?.backgroundType || 'transparent');
  const [bgId, setBgId] = useState(initialProject?.backgroundId || '');
  const [bgColor, setBgColor] = useState(initialProject?.bgColor || '#FFFFFF');
  const [bgTransform, setBgTransform] = useState(initialProject?.bgTransform || DEFAULT_BG_TRANSFORM);
  const [bgCategory, setBgCategory] = useState('All');
  const [customBgUrl, setCustomBgUrl] = useState(initialProject?.customBackgroundUrl || '');
  const [favBgs, setFavBgs] = useState([]);
  const [showBgAdjust, setShowBgAdjust] = useState(false);

  // Car Transform
  const [transform, setTransform] = useState({
    x: initialProject?.transform?.x ?? 0,
    y: initialProject?.transform?.y ?? 0,
    scale: initialProject?.transform?.scale ?? 0.85,
    flipX: Boolean(initialProject?.transform?.flipX),
    rotate: Number(initialProject?.transform?.rotate ?? 0),
  });
  const [customPlacements, setCustomPlacements] = useState([]);

  // Shadow, Reflection & Glass Material
  const [realism, setRealism] = useState({ ...DEFAULT_REALISM, ...(initialProject?.realism || {}) });
  const [material, setMaterial] = useState({ ...DEFAULT_MATERIAL, ...(initialProject?.material || {}) });
  const [dominantCarColor, setDominantCarColor] = useState('#334155');
  const [activeStudioLook, setActiveStudioLook] = useState('dealership-ground');
  const [glassCanvasReady, setGlassCanvasReady] = useState(false);
  const [detectingGlass, setDetectingGlass] = useState(false);
  const autoGlassTriedRef = useRef(new Set());

  // On-Canvas Free Cut (Lasso / Point Cut) & Mask Brush state
  const [maskTarget, setMaskTarget] = useState('glass'); // 'glass' | 'cutout'
  const [drawTool, setDrawTool] = useState('lasso'); // 'lasso' | 'polygon' | 'brush'
  const [brushMode, setBrushMode] = useState('front'); // 'front'|'rear'|'restore'|'erase'
  const [brushSize, setBrushSize] = useState(36);
  const [brushOpacity, setBrushOpacity] = useState(85);
  const [brushSoftness, setBrushSoftness] = useState(35);
  const [brushViewMode, setBrushViewMode] = useState('overlay'); // 'overlay' | 'clean' | 'ghost'
  const [brushHistory, setBrushHistory] = useState({ canUndo: false, canRedo: false });
  const [brushDirty, setBrushDirty] = useState(false);
  const [brushSaving, setBrushSaving] = useState(false);
  const [liveGlassMaskPreview, setLiveGlassMaskPreview] = useState('');

  // Branding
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

  // Viewport: Zoom + Pan + Guides + Peek (P key!) + Compare
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [peekOriginal, setPeekOriginal] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [comparePercent, setComparePercent] = useState(50);
  const [showGrid, setShowGrid] = useState(false);
  const [showSafeMargins, setShowSafeMargins] = useState(false);
  const [snapGuide, setSnapGuide] = useState({ x: false, y: false });
  const [dragActive, setDragActive] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);

  // Export settings (inside Top Bar Download popover)
  const [sizePreset, setSizePreset] = useState('original');
  const [customWidth, setCustomWidth] = useState(1200);
  const [customHeight, setCustomHeight] = useState(1200);
  const [format, setFormat] = useState('jpeg');
  const [qualityPct, setQualityPct] = useState(92);

  // Undo / Redo History
  const historyRef = useRef([]);
  const historyIdxRef = useRef(-1);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  // Async / Save indicators
  const [processing, setProcessing] = useState(false);
  const [progressInfo, setProgressInfo] = useState({ percent: 0, detail: '' });
  const [uploadingBg, setUploadingBg] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingBrandKit, setSavingBrandKit] = useState(false);
  const [saveState, setSaveState] = useState(initialProject?.id ? 'saved' : 'idle');
  const [downloading, setDownloading] = useState('');
  const [copyingImage, setCopyingImage] = useState(false);
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [aiWarning, setAiWarning] = useState('');
  const [aiRendering, setAiRendering] = useState(false);
  const [aiRenderingLabel, setAiRenderingLabel] = useState('');
  const [aiRenderUrl, setAiRenderUrl] = useState('');
  const [removeRoofExtras, setRemoveRoofExtras] = useState(true);
  const [aiFloorStyle, setAiFloorStyle] = useState('auto'); // 'auto' | 'epoxy' | 'dark-gloss' | 'matte'
  const aiRenderBgSigRef = useRef('');

  // Pointer & Multi-Touch (Pinch Zoom + 2-Finger Pan) refs
  const interactionRef = useRef(null);
  const pointersRef = useRef(new Map());
  const pinchStartRef = useRef(null);
  const autoSaveTimerRef = useRef(null);
  const mountedRef = useRef(false);

  // Load saved favourites, custom placements & export prefs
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

  useEffect(() => {
    if (!mountedRef.current) return;
    try {
      localStorage.setItem(
        EXPORT_STORAGE_KEY,
        JSON.stringify({ format, sizePreset, qualityPct, customWidth, customHeight })
      );
    } catch {}
  }, [format, sizePreset, qualityPct, customWidth, customHeight]);

  // Close Download popover on outside click
  useEffect(() => {
    if (!downloadOpen) return;
    const onDocClick = (e) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target)) {
        setDownloadOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [downloadOpen]);

  // History snapshot helpers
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
    if (activeTool === 'brush' && brushHistory.canUndo) {
      brushRef.current?.undo();
      return;
    }
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    applySnapshot(historyRef.current[historyIdxRef.current]);
    setCanUndo(historyIdxRef.current > 0);
    setCanRedo(true);
  };

  const handleRedo = () => {
    if (activeTool === 'brush' && brushHistory.canRedo) {
      brushRef.current?.redo();
      return;
    }
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    applySnapshot(historyRef.current[historyIdxRef.current]);
    setCanUndo(true);
    setCanRedo(historyIdxRef.current < historyRef.current.length - 1);
  };

  // Automatic background auto-save (1.8s debounce)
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
        setSaveState(res.ok ? 'saved' : 'unsaved');
      } catch {
        setSaveState('unsaved');
      }
    }, 1800);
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

  // Derived assets & effective layer visibility
  const effectiveBgType = layerVis.background ? bgType : 'transparent';
  const activePreset = effectiveBgType === 'preset' ? getBuiltinBackgroundById(bgId) : null;
  const activeSolid = effectiveBgType === 'solid' ? getSolidBackgroundById(bgId) : null;
  const activeBgUrl =
    effectiveBgType === 'preset'
      ? activePreset?.url || ''
      : effectiveBgType === 'custom'
        ? customBgUrl
        : '';
  const hasVisibleBg = effectiveBgType !== 'transparent';

  const canvasCutoutUrl =
    project?.id && project?.cutoutUrl
      ? `/api/projects/${project.id}/asset?kind=cutout&v=${encodeURIComponent(project.cutoutUrl)}`
      : project?.cutoutUrl || '';
  const canvasOriginalUrl =
    project?.id && project?.originalUrl ? `/api/projects/${project.id}/asset?kind=original` : '';
  const canvasBgUrl =
    effectiveBgType === 'custom' && project?.id && customBgUrl && /^https?:\/\//i.test(customBgUrl)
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
  const canvasAiRenderUrl =
    project?.id && aiRenderUrl
      ? `/api/projects/${project.id}/asset?kind=final&v=${encodeURIComponent(aiRenderUrl)}`
      : '';
  const isAiRenderShowing = Boolean(canvasAiRenderUrl) && activeTool !== 'brush';

  // Auto-exit AI render view when user picks a different background or moves/resizes the car so live preview stays accurate
  useEffect(() => {
    const sig = `${bgType}|${bgId}|${bgColor}|${customBgUrl}|${transform.x}|${transform.y}|${transform.scale}|${transform.flipX}|${transform.rotate}`;
    if (aiRenderUrl && aiRenderBgSigRef.current && aiRenderBgSigRef.current !== sig) {
      setAiRenderUrl('');
    }
  }, [
    bgType,
    bgId,
    bgColor,
    customBgUrl,
    transform.x,
    transform.y,
    transform.scale,
    transform.flipX,
    transform.rotate,
    aiRenderUrl,
  ]);

  const effectiveBranding = {
    ...branding,
    enabled: Boolean(branding.enabled) && layerVis.branding,
  };
  const effectiveRealism = {
    ...realism,
    shadowIntensity: layerVis.shadow ? realism.shadowIntensity : 0,
    reflectionIntensity: layerVis.reflection ? realism.reflectionIntensity : 0,
    colorReflectionIntensity: layerVis.reflection ? (realism.colorReflectionIntensity ?? 0) : 0,
    lightReflectionIntensity: layerVis.reflection ? (realism.lightReflectionIntensity ?? 0) : 0,
  };

  const floorOffsetY = hasVisibleBg
    ? activePreset?.category === 'Dealership' ||
      (effectiveBranding.enabled && effectiveBranding.bannerEnabled)
      ? 0.05
      : 0.085
    : 0;

  const hasImage = Boolean(project?.cutoutUrl);
  const glassSeeThroughActive =
    hasImage &&
    layerVis.car &&
    hasVisibleBg &&
    material.glassEnabled !== false &&
    Boolean(liveGlassMaskPreview || canvasGlassMaskUrl) &&
    !(activeTool === 'brush' && maskTarget === 'cutout');

  const handleAiStudioRender = async (mode = 'ai-shadow-reflection', floorOverride = null) => {
    if (!project?.id || !hasImage || aiRendering) {
      if (!hasImage) toast({ title: 'Upload a vehicle photo first', variant: 'error' });
      return;
    }
    if (activeTool === 'brush' && brushDirty) {
      await brushRef.current?.save();
    }

    const isLayered = mode === 'layered-cutout';
    const isShadowRefl = mode === 'ai-shadow-reflection';
    const targetBgType = bgType === 'transparent' ? 'preset' : bgType;
    const targetBgId =
      targetBgType === 'preset' ? bgId || 'kia-lallier-vimont' : targetBgType === 'solid' ? bgId : '';
    const chosenFloor = floorOverride || aiFloorStyle || 'auto';

    if (!isLayered && bgType === 'transparent') {
      aiRenderBgSigRef.current = `${targetBgType}|${targetBgId}|${bgColor}|${customBgUrl}|${transform.x}|${transform.y}|${transform.scale}|${transform.flipX}|${transform.rotate}`;
      setBgType(targetBgType);
      setBgId(targetBgId);
    }

    const glassStyle =
      Number(material.frontGlassTint ?? 42) <= 32
        ? 'clear'
        : Number(material.rearGlassTint ?? 58) >= 70
          ? 'privacy'
          : 'factory';

    setAiRendering(true);
    setAiRenderingLabel(
      isShadowRefl
        ? 'AI painting photorealistic floor shadow & epoxy reflection on your exact car placement (~9s)...'
        : isLayered
          ? 'AI cleaning car windows & building transparent-glass layer (~15s)...'
          : 'AI relighting studio scene (~15s)...'
    );
    try {
      const res = await fetch(`/api/projects/${project.id}/ai-studio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          backgroundType: targetBgType,
          backgroundId: targetBgId,
          bgColor,
          bgTransform,
          customBackgroundUrl: customBgUrl,
          transform,
          material,
          branding: effectiveBranding,
          floorStyle: chosenFloor,
          removeRoofExtras,
          floorReflection: Number(realism.reflectionIntensity || 0) > 15,
          glassStyle,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'AI processing failed.');
      }

      if (data.mode === 'layered-cutout' && data.cutoutUrl) {
        setAiRenderUrl('');
        aiRenderBgSigRef.current = '';
        setMaterial((prev) => ({
          ...prev,
          glassEnabled: true,
          glassMaskUrl: data.glassMaskUrl || prev.glassMaskUrl || '',
          glassSource: 'chroma-cutout',
          frontGlassTint: 42,
          rearGlassTint: 58,
        }));
        setProject((prev) =>
          prev
            ? {
                ...prev,
                cutoutUrl: data.cutoutUrl,
                width: data.width || prev.width,
                height: data.height || prev.height,
                material: {
                  ...(prev.material || {}),
                  glassEnabled: true,
                  glassMaskUrl: data.glassMaskUrl || prev.material?.glassMaskUrl || '',
                  glassSource: 'chroma-cutout',
                  frontGlassTint: 42,
                  rearGlassTint: 58,
                },
              }
            : prev
        );
        if (activeTool === 'brush') setActiveTool('move');
        setSaveState('saved');
        toast({
          title: 'AI Clean Glass ready (All layers editable)',
          description: `Windows cleared in ${((data.processingMs || 0) / 1000).toFixed(1)}s — resize, shadow, reflection & any BG work live!`,
        });
      } else if (data.finalUrl) {
        aiRenderBgSigRef.current = `${targetBgType}|${targetBgId}|${bgColor}|${customBgUrl}|${transform.x}|${transform.y}|${transform.scale}|${transform.flipX}|${transform.rotate}`;
        setAiRenderUrl(data.finalUrl);
        setProject((prev) => (prev ? { ...prev, finalUrl: data.finalUrl } : prev));
        if (activeTool === 'brush') setActiveTool('move');
        setSaveState('saved');
        toast({
          title: isShadowRefl ? 'AI Shadow & Reflection ready' : 'AI Studio render ready',
          description: `Rendered in ${((data.processingMs || 0) / 1000).toFixed(1)}s at your exact car size & position — click Edit Layers anytime to keep adjusting.`,
        });
      }
    } catch (err) {
      toast({ title: 'AI processing failed', description: err.message, variant: 'error' });
    } finally {
      setAiRendering(false);
      setAiRenderingLabel('');
    }
  };

  const handleDetectGlass = async (silent = false) => {
    if (!project?.id || !project?.originalUrl || !project?.cutoutUrl || detectingGlass) return;
    setDetectingGlass(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/detect-glass`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.glassMaskUrl) {
        if (!silent) toast({ title: 'Glass detection', description: data.error || 'Could not detect windows.', variant: 'error' });
        return;
      }
      setMaterial((prev) => ({ ...prev, glassEnabled: true, glassMaskUrl: data.glassMaskUrl }));
      setProject((prev) =>
        prev
          ? {
              ...prev,
              material: { ...(prev.material || {}), glassEnabled: true, glassMaskUrl: data.glassMaskUrl },
            }
          : prev
      );
      if (!silent) {
        toast({
          title: 'AI glass mask ready',
          description: 'New background now shows cleanly through windows.',
        });
      }
    } catch (err) {
      if (!silent) toast({ title: 'Glass detection failed', description: err.message, variant: 'error' });
    } finally {
      setDetectingGlass(false);
    }
  };

  // Auto-generate missing AI glass mask for existing car projects (uploaded before glass segmentation was live)
  useEffect(() => {
    if (!project?.id || vehicleType !== 'car' || !hasImage || !project?.originalUrl) return;
    if (activeGlassMaskKey || detectingGlass) return;
    if (autoGlassTriedRef.current.has(project.id)) return;
    autoGlassTriedRef.current.add(project.id);
    handleDetectGlass(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, vehicleType, hasImage, project?.originalUrl, activeGlassMaskKey]);
  const isUnlimited = Boolean(usage?.isUnlimited);
  const isFreeLockedHd =
    !isUnlimited && (project ? Boolean(project.isFreeQuota) : usage.remainingFreeImages > 0);

  // Tool & Layer coupling — AUTO-SAVES any unsaved Erase / Free Cut strokes when switching tools so work is NEVER lost!
  const switchMaskTargetSafe = async (nextTarget, nextDrawTool = null, nextBrushMode = null) => {
    if (activeTool === 'brush' && brushDirty && nextTarget !== maskTarget) {
      await brushRef.current?.save();
    }
    setMaskTarget(nextTarget);
    if (nextDrawTool) setDrawTool(nextDrawTool);
    setBrushMode(nextBrushMode || (nextTarget === 'cutout' ? 'erase' : 'front'));
  };

  const selectTool = async (toolId, openMobileSheet = false) => {
    // Auto-save pending Erase / Free Cut edits before switching away from canvas mask editing
    if (activeTool === 'brush' && brushDirty && toolId !== 'brush' && toolId !== 'erase') {
      await brushRef.current?.save();
    }

    if (toolId === 'erase') {
      await switchMaskTargetSafe('cutout', 'brush', 'erase');
      setActiveTool('brush');
      setSelectedLayer('car');
      setCompareMode(false);
    } else if (toolId === 'brush') {
      await switchMaskTargetSafe('glass', 'lasso', 'front');
      setActiveTool('brush');
      setSelectedLayer('car');
      setCompareMode(false);
    } else {
      setLiveGlassMaskPreview('');
      setActiveTool(toolId);
      const t = TOOLS.find((x) => x.id === toolId);
      if (t?.layer) setSelectedLayer(t.layer);
      if (toolId === 'move') setCarSelected(true);
    }

    if (openMobileSheet) {
      setMobileSheetView('tool');
      setMobileSheetOpen(true);
    }
  };

  const handleSelectLayer = (layerId) => {
    setSelectedLayer(layerId);
    if (layerId === 'background') setActiveTool('background');
    else if (layerId === 'shadow') setActiveTool('shadow');
    else if (layerId === 'branding') setActiveTool('brand');
    else if (layerId === 'car') {
      setActiveTool('move');
      setCarSelected(true);
    } else if (layerId === 'reflection') {
      // Keeps reflection properties active cleanly
      if (activeTool === 'brush') setActiveTool('shadow');
    }
  };

  const handleToggleLayerVisibility = (layerId) => {
    setLayerVis((prev) => ({ ...prev, [layerId]: !prev[layerId] }));
  };

  // Keyboard shortcuts (Photoshop-style: V/B/S/G/M/T/H, Space=Pan, P=Peek, [=Smaller Brush, ]=Larger Brush, \=Compare)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const key = e.key.toLowerCase();

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) setSpaceHeld(true);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (key === 'y' || (e.shiftKey && key === 'z'))) {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && key === 's') {
        e.preventDefault();
        if (project?.id) handleDone(false);
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (key === 'v') selectTool('move');
        else if (key === 'b') selectTool('background');
        else if (key === 'e' && hasImage) selectTool('erase');
        else if (key === 's') selectTool('shadow');
        else if (key === 'g') selectTool('glass');
        else if (key === 'm' && hasImage) selectTool('brush');
        else if (key === 't') selectTool('brand');
        else if (key === 'h') selectTool('hand');
        else if (key === 'p' && hasImage && project?.originalUrl) {
          if (!e.repeat) setPeekOriginal(true);
        } else if (key === '\\' && hasImage) {
          setCompareMode((v) => !v);
        } else if (e.key === '[' && activeTool === 'brush') {
          setBrushSize((s) => Math.max(6, s - 6));
        } else if (e.key === ']' && activeTool === 'brush') {
          setBrushSize((s) => Math.min(140, s + 6));
        } else if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          setZoom((z) => Math.min(4, Math.round((z + 0.15) * 100) / 100));
        } else if (e.key === '-') {
          e.preventDefault();
          setZoom((z) => Math.max(0.35, Math.round((z - 0.15) * 100) / 100));
        } else if (e.key === '0') {
          e.preventDefault();
          setZoom(1);
          setPan({ x: 0, y: 0 });
        } else if (hasImage && activeTool === 'move' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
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
        }
      }
    };

    const onKeyUp = (e) => {
      if (e.code === 'Space') setSpaceHeld(false);
      if (e.key.toLowerCase() === 'p') setPeekOriginal(false);
    };
    const onBlur = () => {
      setSpaceHeld(false);
      setPeekOriginal(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTool, hasImage, project?.id, project?.originalUrl, brushHistory]);

  // 1. Upload & process vehicle photo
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
      setAiRenderUrl('');
      aiRenderBgSigRef.current = '';
      setTransform({ x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 });
      setRealism({ ...DEFAULT_REALISM, ...(data.project?.realism || {}) });
      setMaterial({ ...DEFAULT_MATERIAL, ...(data.project?.material || {}) });
      setActiveStudioLook('dealership-ground');
      setCompareMode(false);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setCarSelected(true);
      setSaveState('saved');
      setAiWarning(
        data.ai?.lowConfidence
          ? data.ai.warning || 'Some edges had low confidence — switch to Mask Brush (M) to refine.'
          : ''
      );

      if (data.usage) setUsage(data.usage);

      toast({
        title:
          data.project?.material?.glassSource === 'chroma-cutout'
            ? 'Transparent-glass cutout ready'
            : 'Cutout & glass mask ready',
        description:
          data.project?.material?.glassSource === 'chroma-cutout'
            ? `Move, resize & swap any backdrop live (${(data.ai.processingMs / 1000).toFixed(1)}s)`
            : `Completed in ${(data.ai.processingMs / 1000).toFixed(1)}s`,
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

  // Custom BG upload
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
      pushHistory();
      toast({ title: 'Custom backdrop applied' });
    } catch (err) {
      toast({ title: 'Upload failed', description: err.message, variant: 'error' });
    } finally {
      setUploadingBg(false);
    }
  };

  // Logo upload & Brand Kit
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
      toast({ title: 'Logo uploaded' });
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
      toast({ title: 'Brand kit saved', description: 'Reused in future single & bulk edits.' });
    } catch (err) {
      toast({ title: 'Save failed', description: err.message, variant: 'error' });
    } finally {
      setSavingBrandKit(false);
    }
  };

  // Single "Done" action (replaces Save + Complete — saves, renders final, marks completed)
  const handleDone = async (markComplete = true) => {
    if (!project?.id) {
      toast({ title: 'Upload an image first', variant: 'error' });
      return;
    }
    if (activeTool === 'brush' && brushDirty) {
      await brushRef.current?.save();
    }
    setSaveState('saving');
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: projectName.trim() || project.name,
          vehicleType,
          backgroundType: effectiveBgType,
          backgroundId: bgId,
          bgColor,
          bgTransform,
          customBackgroundUrl: customBgUrl,
          transform,
          realism: effectiveRealism,
          material,
          branding: effectiveBranding,
          ...(markComplete ? { status: 'completed' } : {}),
          renderFinal: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save project.');
      setProject(data.project);
      setSaveState('saved');
      toast({
        title: markComplete ? 'Saved & marked Done' : 'Project saved',
        description: markComplete ? 'Available in Completed Projects.' : undefined,
      });
    } catch (err) {
      setSaveState('unsaved');
      toast({ title: 'Save failed', description: err.message, variant: 'error' });
    }
  };

  // Export / Download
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
    if (activeTool === 'brush' && brushDirty) {
      await brushRef.current?.save();
    }
    setDownloading(quality);
    setSaveState('exporting');
    try {
      const { w: outputWidth, h: outputHeight } = getExportDims();
      const targetFmt =
        effectiveBgType === 'transparent' ? (format === 'webp' ? 'webp' : 'png') : format;
      const res = await fetch(`/api/projects/${project.id}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          backgroundType: effectiveBgType,
          backgroundId: bgId,
          bgColor,
          bgTransform,
          customBackgroundUrl: customBgUrl,
          transform,
          realism: effectiveRealism,
          material,
          branding: effectiveBranding,
          quality,
          format: targetFmt,
          outputWidth,
          outputHeight,
          qualityPct,
          saveFinal: true,
          useAiRender: isAiRenderShowing,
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
      setDownloadOpen(false);
      toast({ title: `Downloaded (${kb} KB · ${ext.toUpperCase()})` });
    } catch (err) {
      setSaveState('unsaved');
      toast({ title: 'Export error', description: err.message, variant: 'error' });
    } finally {
      setDownloading('');
    }
  };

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
          backgroundType: effectiveBgType,
          backgroundId: bgId,
          bgColor,
          bgTransform,
          customBackgroundUrl: customBgUrl,
          transform,
          realism: effectiveRealism,
          material,
          branding: effectiveBranding,
          useAiRender: isAiRenderShowing,
        }),
      });
      if (!res.ok) throw new Error('Could not render image for clipboard.');
      const pngBlob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      setCopiedRecently(true);
      setTimeout(() => setCopiedRecently(false), 2200);
      toast({ title: 'Copied PNG to clipboard' });
    } catch (err) {
      toast({ title: 'Copy failed', description: err.message, variant: 'error' });
    } finally {
      setCopyingImage(false);
    }
  };

  const applyStudioLook = (look, forceShowroomBg = false) => {
    if (!look) return;
    setActiveStudioLook(look.id);
    setRealism((prev) => ({ ...prev, ...look.values }));
    if (forceShowroomBg || bgType === 'transparent') {
      setBgType('preset');
      setBgId('kia-lallier-vimont');
    }
    pushHistory();
    toast({ title: `${look.label} applied`, description: look.desc });
  };

  const toggleFavBg = (id) => {
    setFavBgs((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const saveCustomPlacement = () => {
    const label = `Custom #${customPlacements.length + 1}`;
    const next = [...customPlacements.slice(-3), { id: `custom_${Date.now()}`, label, transform: { ...transform } }];
    setCustomPlacements(next);
    try {
      localStorage.setItem(PLACEMENT_STORAGE_KEY, JSON.stringify(next));
    } catch {}
    toast({ title: `Saved "${label}"` });
  };

  // Non-passive wheel listener on workspace for smooth scroll-to-zoom with 0 console warnings
  useEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;
    const onWheel = (e) => {
      if (!hasImage) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setZoom((z) => Math.max(0.35, Math.min(4, Math.round(z * factor * 100) / 100)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [hasImage]);

  const onWorkspacePointerDown = (e) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch (2 fingers on mobile): Pinch-to-Zoom + Two-Finger Pan!
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      interactionRef.current = null;
      pinchStartRef.current = {
        dist: Math.max(10, dist),
        midX,
        midY,
        startZoom: zoom,
        startPanX: pan.x,
        startPanY: pan.y,
      };
      return;
    }

    const shouldPan = activeTool === 'hand' || spaceHeld || e.button === 1;
    if (shouldPan) {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      interactionRef.current = {
        type: 'pan',
        clientX: e.clientX,
        clientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      };
      return;
    }

    // Clicking empty neutral workspace deselects car
    if (e.target === workspaceRef.current || e.target === stageRef.current) {
      setCarSelected(false);
    }
  };

  const onCarPointerDown = (e) => {
    if (compareMode || !hasImage || activeTool === 'brush') return;
    if (activeTool === 'hand' || spaceHeld || e.button === 1) return; // let workspace pan handle it

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      // Second finger landed -> seamlessly promote to 2-finger pinch zoom & pan
      const pts = Array.from(pointersRef.current.values());
      interactionRef.current = null;
      pinchStartRef.current = {
        dist: Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
        startZoom: zoom,
        startPanX: pan.x,
        startPanY: pan.y,
      };
      return;
    }

    e.stopPropagation();
    e.preventDefault();
    setCarSelected(true);
    setSelectedLayer('car');
    if (activeTool !== 'move') setActiveTool('move');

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

  const onRotateHandlePointerDown = (e) => {
    if (compareMode || !hasImage || !carBoxRef.current) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const rect = carBoxRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
    interactionRef.current = {
      type: 'rotate',
      cx,
      cy,
      startAngle,
      startRotate: transform.rotate || 0,
    };
  };

  const onWorkspacePointerMove = (e) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Handle 2-finger pinch zoom & pan on mobile
    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const ps = pinchStartRef.current;
      const nextZoom = Math.max(0.4, Math.min(4, Math.round(ps.startZoom * (dist / ps.dist) * 100) / 100));
      setZoom(nextZoom);
      setPan({
        x: Math.round(ps.startPanX + (midX - ps.midX)),
        y: Math.round(ps.startPanY + (midY - ps.midY)),
      });
      return;
    }

    const act = interactionRef.current;
    if (!act) return;

    if (act.type === 'pan') {
      setPan({
        x: Math.round(act.startPanX + (e.clientX - act.clientX)),
        y: Math.round(act.startPanY + (e.clientY - act.clientY)),
      });
      return;
    }

    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();

    if (act.type === 'move') {
      let nx = act.startX + (e.clientX - act.clientX) / Math.max(1, rect.width);
      let ny = act.startY + (e.clientY - act.clientY) / Math.max(1, rect.height);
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
      const delta = ((e.clientX - act.clientX) * signX) / Math.max(1, rect.width * 0.65);
      const nextScale = Math.max(0.35, Math.min(1.4, Math.round((act.startScale + delta) * 100) / 100));
      setTransform((prev) => ({ ...prev, scale: nextScale }));
    } else if (act.type === 'rotate') {
      const curAngle = Math.atan2(e.clientY - act.cy, e.clientX - act.cx);
      let deg = act.startRotate + ((curAngle - act.startAngle) * 180) / Math.PI;
      if (Math.abs(deg) < 2.5) deg = 0; // gentle snap to 0° level
      deg = Math.max(-180, Math.min(180, Math.round(deg)));
      setTransform((prev) => ({ ...prev, rotate: deg }));
    }
  };

  const onWorkspacePointerUp = (e) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    const act = interactionRef.current;
    if (!act) return;
    interactionRef.current = null;
    setSnapGuide({ x: false, y: false });
    if (act.type === 'move' || act.type === 'resize' || act.type === 'rotate') {
      pushHistory();
    }
  };

  // Export size estimate
  const estDims = getExportDims();
  const estKb = Math.round(
    estimateExportBytes({
      width: estDims.w || project?.width || 1600,
      height: estDims.h || project?.height || 1066,
      format: effectiveBgType === 'transparent' ? 'png' : format,
      qualityPct,
      isTransparent: effectiveBgType === 'transparent',
    }) / 1024
  );

  const liveCanvasBgStyle =
    effectiveBgType === 'solid' ? { backgroundColor: activeSolid?.color || bgColor } : undefined;

  const layerMeta = {
    branding: effectiveBranding.enabled ? (effectiveBranding.bannerEnabled ? 'Logo + Bar' : 'On') : 'Off',
    car: hasImage ? (glassSeeThroughActive ? `Glass ${material.frontGlassTint ?? 42}/${material.rearGlassTint ?? 58}` : 'Cutout') : 'Empty',
    reflection: (effectiveRealism.reflectionIntensity || 0) > 0 ? `${effectiveRealism.reflectionIntensity}%` : 'Off',
    shadow: (effectiveRealism.shadowIntensity || 0) > 0 ? `${effectiveRealism.shadowIntensity}% · ${effectiveRealism.shadowBlur}px` : 'Off',
    background:
      effectiveBgType === 'transparent'
        ? 'Transparent'
        : effectiveBgType === 'solid'
          ? activeSolid?.name || bgColor
          : effectiveBgType === 'preset'
            ? activePreset?.name || 'Studio'
            : 'Custom',
  };

  const sharedPropsPanelProps = {
    activeTool,
    selectedLayer,
    hasImage,
    processing,
    vehicleType,
    setVehicleType,
    onTriggerVehicleUpload: () => vehicleInputRef.current?.click(),
    bgType,
    bgId,
    bgColor,
    bgCategory,
    setBgCategory,
    bgTransform,
    setBgTransform,
    setBgType,
    setBgId,
    setBgColor,
    favBgs,
    toggleFavBg,
    activeBgUrl,
    onTriggerBgUpload: () => bgInputRef.current?.click(),
    uploadingBg,
    showBgAdjust,
    transform,
    setTransform,
    customPlacements,
    saveCustomPlacement,
    realism,
    setRealism,
    activeStudioLook,
    setActiveStudioLook,
    applyStudioLook,
    dominantCarColor,
    material,
    setMaterial,
    activeGlassMaskKey,
    detectingGlass,
    onRedetectGlass: () => handleDetectGlass(false),
    onSwitchToGlassBrush: () => selectTool('brush'),
    onSwitchToCutoutTouchUp: () => selectTool('erase'),
    aiRendering,
    aiRenderActive: isAiRenderShowing,
    onAiStudioRender: handleAiStudioRender,
    onExitAiRender: () => setAiRenderUrl(''),
    removeRoofExtras,
    setRemoveRoofExtras,
    aiFloorStyle,
    setAiFloorStyle,
    maskTarget,
    setMaskTarget,
    drawTool,
    setDrawTool,
    brushMode,
    setBrushMode,
    brushSize,
    setBrushSize,
    brushOpacity,
    setBrushOpacity,
    brushSoftness,
    setBrushSoftness,
    brushViewMode,
    setBrushViewMode,
    brushHistory,
    brushDirty,
    brushSaving,
    onBrushUndo: () => brushRef.current?.undo(),
    onBrushRedo: () => brushRef.current?.redo(),
    onBrushReset: () => brushRef.current?.reset(),
    onBrushClearAll: () => brushRef.current?.clearAll(),
    onBrushSave: () => brushRef.current?.save(),
    branding,
    setBranding,
    onTriggerLogoUpload: () => logoInputRef.current?.click(),
    uploadingLogo,
    onSaveBrandKit: handleSaveBrandKit,
    savingBrandKit,
    zoom,
    onFitView: () => {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    },
    pushHistory,
  };

  const isPanCursor = activeTool === 'hand' || spaceHeld;
  const showHandles =
    hasImage &&
    layerVis.car &&
    carSelected &&
    !compareMode &&
    activeTool === 'move' &&
    !spaceHeld;

  return (
    <div
      data-testid="photoshop-editor-shell"
      className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#DDE1E7] text-text-primary select-none"
    >
      {/* Hidden File Inputs */}
      <input
        ref={vehicleInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) processVehicleFile(f);
        }}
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

      {/* 1. TOP BAR: Back, Project Name, Undo, Redo, Before/After, Zoom, Done, Download */}
      <header className="h-12 shrink-0 bg-white border-b border-gray-200 px-2.5 sm:px-3.5 flex items-center justify-between gap-2 z-30">
        {/* Left: Back + Brand + Project Name + Auto-save Status */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <Link
            href="/projects"
            title="Back to My Projects"
            data-testid="editor-back-link"
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-gray-100 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <Link
            href="/dashboard"
            title="TSW Auto AI Dashboard"
            className="hidden sm:inline-flex items-center bg-[#070B14] px-1.5 py-1 rounded-md shrink-0"
          >
            <img src="/images/tsw-logo.png" alt="TSW Auto AI" className="h-4 w-auto object-contain" />
          </Link>
          <input
            type="text"
            aria-label="Project name"
            value={projectName}
            onChange={(e) => {
              setProjectName(e.target.value);
              if (project?.id) setSaveState('unsaved');
            }}
            className="bg-transparent border border-transparent hover:border-gray-200 focus:border-accent rounded-md px-1.5 py-1 text-xs sm:text-sm font-display font-semibold text-text-primary outline-none w-28 sm:w-44 md:w-52 truncate"
          />
          {project?.id ? (
            <span
              data-testid="editor-save-state"
              className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                saveState === 'saved'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : saveState === 'saving' || saveState === 'exporting'
                    ? 'bg-sky-50 text-accent border border-sky-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {saveState === 'saving'
                ? 'Auto-saving...'
                : saveState === 'exporting'
                  ? 'Exporting...'
                  : saveState === 'saved'
                    ? 'Auto-saved'
                    : 'Unsaved'}
            </span>
          ) : null}
        </div>

        {/* Center: Undo, Redo, Before/After, Peek (P), Zoom */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-gray-100 border border-gray-200">
            <button
              type="button"
              disabled={activeTool === 'brush' ? !brushHistory.canUndo : !canUndo}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              data-testid="editor-undo-btn"
              className="p-1.5 rounded-md text-text-primary hover:bg-white disabled:opacity-35"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={activeTool === 'brush' ? !brushHistory.canRedo : !canRedo}
              onClick={handleRedo}
              title="Redo (Ctrl+Shift+Z)"
              data-testid="editor-redo-btn"
              className="p-1.5 rounded-md text-text-primary hover:bg-white disabled:opacity-35"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            disabled={!hasImage}
            onClick={() => setCompareMode((v) => !v)}
            data-testid="editor-compare-toggle"
            title="Before / After Split (\\)"
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-medium disabled:opacity-35 ${
              compareMode
                ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                : 'bg-white text-text-secondary border-gray-200 hover:text-text-primary'
            }`}
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Before / After</span>
          </button>

          <button
            type="button"
            disabled={!hasImage || !project?.originalUrl}
            onPointerDown={() => setPeekOriginal(true)}
            onPointerUp={() => setPeekOriginal(false)}
            onPointerLeave={() => setPeekOriginal(false)}
            onPointerCancel={() => setPeekOriginal(false)}
            title="Hold to Peek Original (Key: P)"
            data-testid="editor-peek-btn"
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-medium disabled:opacity-35 ${
              peekOriginal
                ? 'bg-accent text-white border-accent'
                : 'bg-white text-text-secondary border-gray-200 hover:text-text-primary'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Peek (P)</span>
          </button>

          {/* Zoom Controls (Desktop / Tablet) */}
          <div className="hidden sm:inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-white border border-gray-200">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.35, Math.round((z - 0.15) * 100) / 100))}
              className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-gray-100"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              title="Reset zoom & pan (0)"
              data-testid="editor-zoom-label"
              className="px-1.5 py-0.5 text-[11px] font-mono text-text-primary hover:bg-gray-100 rounded min-w-[44px] text-center"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(4, Math.round((z + 0.15) * 100) / 100))}
              className="p-1 rounded text-text-secondary hover:text-text-primary hover:bg-gray-100"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right: One "Done" Button + "Download" Popover */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!hasImage || saveState === 'saving'}
            onClick={() => handleDone(true)}
            data-testid="editor-done-btn"
            className="btn-outline !py-1.5 !px-2.5 sm:!px-3 text-xs"
          >
            {saveState === 'saving' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span>Done</span>
          </button>

          <div className="relative" ref={downloadMenuRef}>
            <button
              type="button"
              disabled={!hasImage}
              onClick={() => setDownloadOpen((v) => !v)}
              data-testid="editor-download-trigger"
              className="btn-primary !py-1.5 !px-2.5 sm:!px-3 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
              <ChevronDown className="w-3 h-3 opacity-75" />
            </button>

            {downloadOpen ? (
              <div
                data-testid="editor-download-popover"
                className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-white border border-gray-200 shadow-2xl p-4 space-y-3 z-50"
              >
                <div className="flex items-center justify-between">
                  <p className="font-display font-bold text-sm text-text-primary">Export Studio Photo</p>
                  <span className="text-[10px] font-mono text-text-muted">Est. ~{estKb} KB</span>
                </div>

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

                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'jpeg', label: 'JPG', disabled: effectiveBgType === 'transparent' },
                    { id: 'png', label: 'PNG', disabled: false },
                    { id: 'webp', label: 'WebP', disabled: false },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      disabled={f.disabled}
                      onClick={() => setFormat(f.id)}
                      className={`py-1.5 rounded-lg text-xs font-mono border disabled:opacity-40 ${
                        (effectiveBgType === 'transparent' && format === 'jpeg' ? 'png' : format) === f.id
                          ? 'border-[#0B0D12] bg-[#0B0D12] text-white'
                          : 'border-gray-200 text-text-secondary'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {format !== 'png' && effectiveBgType !== 'transparent' ? (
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

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    disabled={Boolean(downloading)}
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
                    disabled={isFreeLockedHd || Boolean(downloading)}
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
                    disabled={copyingImage || Boolean(downloading)}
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
                    {copiedRecently ? 'Copied PNG!' : 'Copy Studio Photo'}
                  </button>
                </div>

                <div className="p-2 rounded-lg bg-bg-subtle border border-gray-200 grid grid-cols-3 gap-2 text-center text-[10px]">
                  <div>
                    <p className="text-text-muted">Free</p>
                    <p className="font-mono font-semibold text-text-primary" data-testid="editor-free-remaining">
                      {isUnlimited ? '∞' : `${usage.remainingFreeImages}/${usage.freeLimit}`}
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
            ) : null}
          </div>
        </div>
      </header>

      {/* 2. CONTEXTUAL OPTIONS BAR (Desktop, settings for selected tool ONLY) */}
      <EditorOptionsBar
        activeTool={activeTool}
        hasImage={hasImage}
        transform={transform}
        setTransform={setTransform}
        pushHistory={pushHistory}
        showGrid={showGrid}
        setShowGrid={setShowGrid}
        showSafeMargins={showSafeMargins}
        setShowSafeMargins={setShowSafeMargins}
        bgType={bgType}
        bgId={bgId}
        bgColor={bgColor}
        setBgType={setBgType}
        setBgId={setBgId}
        setBgColor={setBgColor}
        activeBgUrl={activeBgUrl}
        onTriggerBgUpload={() => bgInputRef.current?.click()}
        uploadingBg={uploadingBg}
        showBgAdjust={showBgAdjust}
        setShowBgAdjust={setShowBgAdjust}
        realism={realism}
        setRealism={setRealism}
        activeStudioLook={activeStudioLook}
        applyStudioLook={applyStudioLook}
        material={material}
        setMaterial={setMaterial}
        onSwitchTool={(id) => selectTool(id)}
        aiRendering={aiRendering}
        aiRenderActive={isAiRenderShowing}
        onAiStudioRender={handleAiStudioRender}
        onExitAiRender={() => setAiRenderUrl('')}
        maskTarget={maskTarget}
        setMaskTarget={(t) => switchMaskTargetSafe(t)}
        drawTool={drawTool}
        setDrawTool={setDrawTool}
        brushMode={brushMode}
        setBrushMode={setBrushMode}
        brushSize={brushSize}
        setBrushSize={setBrushSize}
        brushOpacity={brushOpacity}
        setBrushOpacity={setBrushOpacity}
        brushSoftness={brushSoftness}
        setBrushSoftness={setBrushSoftness}
        brushViewMode={brushViewMode}
        setBrushViewMode={setBrushViewMode}
        brushHistory={brushHistory}
        brushDirty={brushDirty}
        brushSaving={brushSaving}
        onBrushUndo={() => brushRef.current?.undo()}
        onBrushRedo={() => brushRef.current?.redo()}
        onBrushReset={() => brushRef.current?.reset()}
        onBrushClearAll={() => brushRef.current?.clearAll()}
        onBrushSave={async () => {
          if (brushDirty) await brushRef.current?.save();
          setLiveGlassMaskPreview('');
          setActiveTool('move');
        }}
        branding={branding}
        setBranding={setBranding}
        onTriggerLogoUpload={() => logoInputRef.current?.click()}
        uploadingLogo={uploadingLogo}
        onSaveBrandKit={handleSaveBrandKit}
        savingBrandKit={savingBrandKit}
        zoom={zoom}
        onFitView={() => {
          setZoom(1);
          setPan({ x: 0, y: 0 });
        }}
        onResetAll={() => {
          setTransform({ x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 });
          setBgTransform(DEFAULT_BG_TRANSFORM);
          setZoom(1);
          setPan({ x: 0, y: 0 });
          setCompareMode(false);
          pushHistory();
        }}
      />

      {/* 3. MAIN WORKSPACE AREA: Left Tool Strip | Center Neutral Grey Canvas | Right Properties + Layers */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT LABELED TOOL RAIL (Desktop — clear 1-word names so every tool is obvious!) */}
        <aside
          data-testid="editor-left-toolbar"
          className="hidden lg:flex w-[72px] shrink-0 bg-white border-r border-gray-200 py-2 flex-col items-center justify-between z-20"
        >
          <div className="flex flex-col items-center gap-1 w-full px-1.5">
            {TOOLS.map((tool) => {
              const Icon = tool.icon;
              const isActive =
                tool.id === 'erase'
                  ? activeTool === 'brush' && maskTarget === 'cutout'
                  : tool.id === 'brush'
                    ? activeTool === 'brush' && maskTarget === 'glass'
                    : activeTool === tool.id;
              const disabled = (tool.id === 'brush' || tool.id === 'erase') && !hasImage;
              return (
                <button
                  key={tool.id}
                  type="button"
                  disabled={disabled}
                  data-testid={`tool-${tool.id}`}
                  title={`${tool.label} (${tool.shortcut})`}
                  onClick={() => selectTool(tool.id)}
                  className={`relative group w-full py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors disabled:opacity-35 ${
                    isActive
                      ? tool.id === 'erase'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : tool.id === 'brush'
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'bg-[#0B0D12] text-white shadow-sm'
                      : 'text-text-secondary hover:text-text-primary hover:bg-gray-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10px] font-semibold leading-tight tracking-tight">
                    {tool.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-1.5 px-1.5">
            <button
              type="button"
              onClick={() => vehicleInputRef.current?.click()}
              title={hasImage ? 'Replace Vehicle Photo' : 'Upload Vehicle Photo'}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-gray-100"
            >
              <Upload className="w-4 h-4" />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowShortcuts((v) => !v)}
                title="Keyboard Shortcuts"
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  showShortcuts ? 'bg-accent-soft text-accent' : 'text-text-secondary hover:bg-gray-100'
                }`}
              >
                <Keyboard className="w-4 h-4" />
              </button>
              {showShortcuts ? (
                <div className="absolute left-12 bottom-0 w-60 p-3 rounded-xl bg-white border border-gray-200 shadow-xl z-50 text-[11px] space-y-1.5">
                  <p className="font-semibold text-text-primary pb-1 border-b border-gray-100">
                    Editor Shortcuts
                  </p>
                  {[
                    ['V / B / S / G', 'Move / BG / Shadow / Glass'],
                    ['M / T / H', 'Brush / Brand / Hand'],
                    ['Scroll Wheel', 'Zoom canvas in / out'],
                    ['Hold Space + Drag', 'Pan canvas'],
                    ['Hold P', 'Peek original photo'],
                    ['\\', 'Toggle Before / After'],
                    ['[ / ]', 'Brush size smaller / larger'],
                    ['0', 'Fit canvas to screen'],
                    ['Ctrl + Z / Y', 'Undo / Redo'],
                  ].map(([k, d]) => (
                    <div key={k} className="flex items-center justify-between gap-2">
                      <kbd className="px-1.5 py-0.5 rounded bg-gray-100 border border-gray-200 font-mono text-[10px]">
                        {k}
                      </kbd>
                      <span className="text-text-secondary text-right">{d}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </aside>

        {/* CENTER: LARGE NEUTRAL GREY WORKSPACE CANVAS (Always on top on Mobile!) */}
        <section
          ref={workspaceRef}
          onPointerDown={onWorkspacePointerDown}
          onPointerMove={onWorkspacePointerMove}
          onPointerUp={onWorkspacePointerUp}
          onPointerCancel={onWorkspacePointerUp}
          className={`flex-1 min-w-0 min-h-0 relative flex items-center justify-center overflow-hidden bg-[#D9DDE4] p-3 sm:p-6 touch-none ${
            isPanCursor ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          }`}
        >
          {aiWarning ? (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 max-w-md px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5 shadow-md">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              <span className="truncate">{aiWarning}</span>
              <button
                type="button"
                onClick={() => {
                  setMaskTarget('cutout');
                  setBrushMode('restore');
                  selectTool('brush');
                }}
                className="font-semibold underline shrink-0"
              >
                Refine (M)
              </button>
              <button type="button" onClick={() => setAiWarning('')} className="text-amber-700">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : null}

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
              className={`w-full max-w-lg bg-white rounded-2xl p-8 sm:p-12 text-center space-y-4 border-2 border-dashed cursor-pointer shadow-sm transition-colors ${
                dragActive ? 'border-accent bg-accent-soft' : 'border-gray-300 hover:border-gray-400'
              }`}
            >
              <div className="w-12 h-12 mx-auto rounded-xl bg-gray-100 border border-gray-200 flex items-center justify-center text-accent">
                {processing ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
              </div>
              <div className="space-y-1">
                <h2 className="font-display font-semibold text-lg text-text-primary">
                  {processing ? `Creating Cutout (${progressInfo.percent || 10}%)` : 'Drop Your Vehicle Photo Here'}
                </h2>
                <p className="text-xs text-text-secondary">
                  {processing
                    ? progressInfo.detail || 'Removing background & detecting car glass locally...'
                    : 'JPG, PNG, or WebP up to 25 MB — automatic cutout & see-through glass mask.'}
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
            /* Zoomable & Pannable Stage Container */
            <div
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
              className="relative w-full max-w-[920px] max-h-full aspect-[16/10] transition-transform duration-75"
            >
              <div
                ref={stageRef}
                data-testid="editor-canvas"
                style={liveCanvasBgStyle}
                className="relative w-full h-full rounded-xl overflow-hidden border border-black/15 checkerboard shadow-xl"
              >
                {/* LAYER 5: BACKGROUND + OPTIONAL FLOOR LED BEAMS */}
                {activeBgUrl ? (
                  <>
                    <img
                      src={activeBgUrl}
                      alt="Selected backdrop"
                      draggable={false}
                      data-testid="editor-bg-layer"
                      className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                      style={{
                        transform: `translate(${bgTransform.x * 100}%, ${bgTransform.y * 100}%) scale(${bgTransform.scale})`,
                      }}
                    />
                    {layerVis.reflection ? (
                      <ShowroomFloorLightOverlay
                        bgUrl={canvasBgUrl}
                        bgTransform={bgTransform}
                        intensity={effectiveRealism.lightReflectionIntensity ?? 0}
                        hasBanner={
                          activePreset?.category === 'Dealership' ||
                          Boolean(effectiveBranding.enabled && effectiveBranding.bannerEnabled)
                        }
                      />
                    ) : null}
                  </>
                ) : null}

                {/* Alignment Grid & Safe Margins */}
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
                {snapGuide.x ? (
                  <div className="absolute top-0 bottom-0 left-1/2 w-[1.5px] bg-sky-500 z-30 pointer-events-none" />
                ) : null}
                {snapGuide.y ? (
                  <div className="absolute left-0 right-0 top-1/2 h-[1.5px] bg-sky-500 z-30 pointer-events-none" />
                ) : null}

                {/* LAYERS 4, 3, 2: SHADOW + REFLECTION + CAR (with Move, Resize & Rotate handles + On-Canvas Brush) */}
                <div
                  className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none"
                >
                  <div
                    ref={carBoxRef}
                    onPointerDown={onCarPointerDown}
                    className={`relative max-w-[90%] max-h-[88%] flex items-center justify-center ${
                      compareMode || isPanCursor
                        ? 'pointer-events-none'
                        : activeTool === 'brush'
                          ? 'pointer-events-auto'
                          : 'pointer-events-auto cursor-move'
                    } ${showHandles ? 'ring-[1.5px] ring-sky-500' : ''}`}
                    style={{
                      transform: `translate(${transform.x * 100}%, ${
                        (transform.y + floorOffsetY) * 100
                      }%) scale(${hasVisibleBg ? transform.scale * 0.94 : transform.scale}) rotate(${
                        transform.rotate || 0
                      }deg)`,
                    }}
                  >
                    {/* Ground Shadow & Floor Reflection */}
                    <VehicleShadowOverlay
                      cutoutUrl={canvasCutoutUrl}
                      visible={
                        hasVisibleBg &&
                        (effectiveRealism.shadowIntensity > 0 ||
                          effectiveRealism.reflectionIntensity > 0 ||
                          effectiveRealism.colorReflectionIntensity > 0)
                      }
                      flipX={Boolean(transform.flipX)}
                      realism={effectiveRealism}
                      onDominantColor={setDominantCarColor}
                    />

                    {/* Car Cutout + Live See-Through Glass */}
                    {layerVis.car ? (
                      <>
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
                            opacity:
                              (glassSeeThroughActive && glassCanvasReady) ||
                              (activeTool === 'brush' && maskTarget === 'cutout')
                                ? 0
                                : 1,
                          }}
                        />
                        <VehicleGlassCanvas
                          cutoutUrl={canvasCutoutUrl}
                          glassMaskUrl={liveGlassMaskPreview || canvasGlassMaskUrl}
                          bgType={effectiveBgType}
                          bgUrl={canvasBgUrl}
                          bgColor={bgColor}
                          bgTransform={bgTransform}
                          transform={transform}
                          floorOffsetY={floorOffsetY}
                          material={material}
                          stageRef={stageRef}
                          zoom={zoom}
                          active={glassSeeThroughActive}
                          onReadyChange={setGlassCanvasReady}
                        />
                        {layerVis.reflection ? (
                          <VehicleGlassLightOverlay
                            cutoutUrl={canvasCutoutUrl}
                            visible={hasVisibleBg && (effectiveRealism.lightReflectionIntensity ?? 0) > 0}
                            flipX={Boolean(transform.flipX)}
                            intensity={effectiveRealism.lightReflectionIntensity ?? 0}
                            hasGlassMask={glassSeeThroughActive}
                          />
                        ) : null}

                        {/* DIRECT ON-CANVAS FREE CUT (LASSO / POINT CUT) & MASK BRUSH */}
                        <OnCanvasMaskBrush
                          ref={brushRef}
                          active={activeTool === 'brush' && hasImage && Boolean(project?.id)}
                          projectId={project?.id}
                          originalUrl={canvasOriginalUrl}
                          cutoutUrl={canvasCutoutUrl}
                          existingMaskUrl={canvasGlassMaskUrl}
                          maskTarget={maskTarget}
                          drawTool={drawTool}
                          brushMode={brushMode}
                          brushSize={brushSize}
                          brushOpacity={brushOpacity}
                          brushSoftness={brushSoftness}
                          viewMode={brushViewMode}
                          flipX={Boolean(transform.flipX)}
                          spaceHeld={spaceHeld}
                          onHistoryChange={setBrushHistory}
                          onDirtyChange={setBrushDirty}
                          onSavingChange={setBrushSaving}
                          onLiveMaskPreview={(dataUrl) => setLiveGlassMaskPreview(dataUrl)}
                          onSwitchTarget={(nextTarget) => switchMaskTargetSafe(nextTarget)}
                          onCutoutSaved={(newCutoutUrl) => {
                            setProject((prev) => (prev ? { ...prev, cutoutUrl: newCutoutUrl } : prev));
                            setAiWarning('');
                            setSaveState('saved');
                            toast({ title: 'Cutout updated on canvas' });
                          }}
                          onGlassMaskSaved={(newMaskUrl) => {
                            setLiveGlassMaskPreview('');
                            setMaterial((prev) => ({
                              ...prev,
                              glassEnabled: true,
                              glassMaskUrl: newMaskUrl,
                            }));
                            setProject((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    material: {
                                      ...(prev.material || {}),
                                      glassEnabled: true,
                                      glassMaskUrl: newMaskUrl,
                                    },
                                  }
                                : prev
                            );
                            setSaveState('saved');
                            toast({ title: 'Free Cut glass saved', description: 'Window transparency updated live and for downloads.' });
                          }}
                          onError={(msg) => toast({ title: 'Free Cut error', description: msg, variant: 'error' })}
                        />
                      </>
                    ) : null}

                    {/* SELECTION HANDLES: 4 Corner Resize + Top-Center Rotate Handle */}
                    {showHandles && !isAiRenderShowing ? (
                      <>
                        {/* Top-Center Rotation Handle */}
                        <div className="absolute left-1/2 -top-7 -translate-x-1/2 flex flex-col items-center pointer-events-none z-30">
                          <button
                            type="button"
                            aria-label="Rotate car"
                            data-testid="car-rotate-handle"
                            onPointerDown={onRotateHandlePointerDown}
                            title="Drag to rotate car"
                            className="pointer-events-auto w-6 h-6 rounded-full bg-white border-2 border-sky-500 shadow flex items-center justify-center text-sky-600 hover:bg-sky-50 cursor-grab active:cursor-grabbing"
                          >
                            <RotateCw className="w-3 h-3" />
                          </button>
                          <div className="w-[1.5px] h-2 bg-sky-500" />
                        </div>

                        {/* 4 Corner Aspect-Locked Resize Handles */}
                        {['tl', 'tr', 'bl', 'br'].map((corner) => (
                          <div
                            key={corner}
                            data-testid={`car-resize-${corner}`}
                            onPointerDown={(e) => onResizeHandlePointerDown(e, corner)}
                            title="Drag corner to resize"
                            className={`absolute w-3.5 h-3.5 bg-white border-2 border-sky-500 rounded-full shadow z-30 pointer-events-auto ${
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

                {/* GEMINI AI STUDIO PHOTOREALISTIC RENDER OVERLAY */}
                {isAiRenderShowing ? (
                  <img
                    src={canvasAiRenderUrl}
                    alt={`${projectName} AI Studio render`}
                    draggable={false}
                    data-testid="editor-ai-render-img"
                    className="absolute inset-0 w-full h-full object-contain bg-white z-[15] pointer-events-none"
                  />
                ) : null}

                {/* LAYER 1: BRANDING OVERLAY */}
                {!compareMode && effectiveBranding.enabled ? (
                  <>
                    {effectiveBranding.logoUrl ? (
                      <img
                        src={effectiveBranding.logoUrl}
                        alt="Company logo"
                        draggable={false}
                        data-testid="editor-brand-logo-preview"
                        className="absolute pointer-events-none object-contain z-20"
                        style={{
                          width: `${effectiveBranding.logoScale}%`,
                          maxHeight: '16%',
                          opacity: effectiveBranding.logoOpacity / 100,
                          top: effectiveBranding.logoPosition.startsWith('top')
                            ? '3.2%'
                            : effectiveBranding.logoPosition === 'center'
                              ? '50%'
                              : undefined,
                          bottom: effectiveBranding.logoPosition.startsWith('bottom')
                            ? effectiveBranding.bannerEnabled
                              ? '14.5%'
                              : '3.2%'
                            : undefined,
                          left: effectiveBranding.logoPosition.endsWith('left')
                            ? '3.2%'
                            : effectiveBranding.logoPosition === 'center'
                              ? '50%'
                              : undefined,
                          right: effectiveBranding.logoPosition.endsWith('right') ? '3.2%' : undefined,
                          transform:
                            effectiveBranding.logoPosition === 'center' ? 'translate(-50%, -50%)' : undefined,
                        }}
                      />
                    ) : null}

                    {effectiveBranding.customText?.trim() ? (
                      <span
                        className="absolute top-3 right-4 px-2 py-0.5 rounded text-xs font-bold text-white drop-shadow pointer-events-none z-20"
                        style={{ opacity: effectiveBranding.logoOpacity / 100 }}
                      >
                        {effectiveBranding.customText}
                      </span>
                    ) : null}

                    {effectiveBranding.bannerEnabled ? (
                      <div
                        data-testid="editor-brand-banner-preview"
                        className="absolute inset-x-0 bottom-0 h-[11.5%] bg-white border-t border-gray-200 flex items-center justify-between px-4 pointer-events-none z-20 overflow-hidden"
                      >
                        <div className="flex flex-col justify-center min-w-0">
                          {effectiveBranding.website ? (
                            <span
                              className="inline-block px-2.5 py-0.5 text-[10px] font-semibold text-white rounded-r truncate max-w-[220px]"
                              style={{ backgroundColor: effectiveBranding.accentColor || '#0F172A' }}
                            >
                              {effectiveBranding.website}
                            </span>
                          ) : null}
                          {effectiveBranding.phone ? (
                            <span className="text-[11px] font-bold text-[#0F172A] mt-0.5 truncate">
                              {effectiveBranding.phone}
                            </span>
                          ) : null}
                        </div>
                        {effectiveBranding.dealershipName ? (
                          <span className="font-display font-extrabold text-xs sm:text-sm text-[#0F172A] tracking-wide truncate pl-3">
                            {effectiveBranding.dealershipName}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                ) : null}

                {/* HOLD P TO PEEK ORIGINAL */}
                {peekOriginal && project.originalUrl ? (
                  <div className="absolute inset-0 z-30 bg-[#0B0D12] pointer-events-none">
                    <img
                      src={project.originalUrl}
                      alt="Original vehicle"
                      draggable={false}
                      className="w-full h-full object-contain"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/75 text-white text-[10px] font-mono uppercase tracking-wider border border-white/20">
                      Original Photo (Release P)
                    </span>
                  </div>
                ) : null}

                {/* BEFORE / AFTER SPLIT SLIDER */}
                {compareMode && project.originalUrl ? (
                  <>
                    <div
                      className="absolute inset-0 pointer-events-none z-20"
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
                      className="absolute top-0 bottom-0 z-30 w-[2px] bg-white pointer-events-none shadow"
                      style={{ left: `${comparePercent}%` }}
                    >
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white border border-gray-200 text-gray-900 flex items-center justify-center shadow-md">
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

                {/* Processing / AI Studio Rendering Overlay */}
                {processing || aiRendering ? (
                  <div className="absolute inset-0 bg-[#0B0D12]/80 backdrop-blur-sm z-40 flex flex-col items-center justify-center gap-3 px-6 text-white">
                    <Loader2 className="w-7 h-7 text-sky-400 animate-spin" />
                    <p className="text-xs sm:text-sm font-semibold text-center">
                      {aiRendering
                        ? aiRenderingLabel || 'AI painting realistic studio shadow & floor reflection (~9s)...'
                        : progressInfo.detail || 'Processing vehicle...'}
                    </p>
                    {!aiRendering ? (
                      <div className="w-52 h-2 rounded-full bg-white/20 overflow-hidden">
                        <div
                          className="h-full bg-sky-400 transition-all duration-300"
                          style={{ width: `${Math.max(6, Math.min(100, progressInfo.percent || 10))}%` }}
                        />
                      </div>
                    ) : (
                      <span className="text-[11px] text-white/70 font-mono">
                        Powered by Gemini Image Studio
                      </span>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* Easy Floating Action Dock right below canvas when Erasing / Free-Cutting — zero hunting! */}
          {hasImage && activeTool === 'brush' ? (
            <div
              data-testid="floating-touchup-dock"
              className="hidden lg:flex absolute bottom-3 left-1/2 -translate-x-1/2 z-30 items-center gap-2 px-3 py-2 rounded-2xl bg-[#0B0D12]/95 text-white shadow-2xl border border-white/15 backdrop-blur-md"
            >
              {maskTarget === 'cutout' ? (
                <>
                  <div className="inline-flex rounded-xl bg-white/10 p-0.5">
                    <button
                      type="button"
                      onClick={() => setBrushMode('erase')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        brushMode === 'erase' ? 'bg-red-500 text-white' : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5" /> Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrushMode('restore')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        brushMode === 'restore' ? 'bg-emerald-500 text-white' : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <Brush className="w-3.5 h-3.5" /> Restore
                    </button>
                  </div>
                  <div className="h-5 w-px bg-white/15" />
                  <div className="inline-flex rounded-xl bg-white/10 p-0.5">
                    {[
                      { id: 'brush', label: 'Brush', icon: Brush },
                      { id: 'lasso', label: 'Lasso', icon: Scissors },
                      { id: 'polygon', label: 'Point', icon: PenTool },
                    ].map((dt) => {
                      const DtIcon = dt.icon;
                      return (
                        <button
                          key={dt.id}
                          type="button"
                          onClick={() => setDrawTool(dt.id)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium ${
                            drawTool === dt.id ? 'bg-white text-[#0B0D12]' : 'text-white/75 hover:text-white'
                          }`}
                        >
                          <DtIcon className="w-3 h-3" /> {dt.label}
                        </button>
                      );
                    })}
                  </div>
                  {drawTool === 'brush' ? (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-white/80 pl-1">
                      Size
                      <input
                        type="range"
                        min={6}
                        max={140}
                        value={brushSize}
                        onChange={(e) => setBrushSize(Number(e.target.value))}
                        className="w-20 accent-emerald-400"
                      />
                    </label>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setBrushViewMode((v) => (v === 'ghost' ? 'overlay' : 'ghost'))}
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium border ${
                      brushViewMode === 'ghost'
                        ? 'bg-sky-500 border-sky-400 text-white'
                        : 'bg-white/10 border-white/15 text-white/80 hover:text-white'
                    }`}
                  >
                    Ghost
                  </button>
                </>
              ) : (
                <>
                  <div className="inline-flex rounded-xl bg-white/10 p-0.5">
                    {[
                      { id: 'lasso', label: 'Free Cut', icon: Scissors },
                      { id: 'polygon', label: 'Point', icon: PenTool },
                      { id: 'brush', label: 'Brush', icon: Brush },
                    ].map((dt) => {
                      const DtIcon = dt.icon;
                      return (
                        <button
                          key={dt.id}
                          type="button"
                          onClick={() => setDrawTool(dt.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                            drawTool === dt.id ? 'bg-sky-500 text-white' : 'text-white/75 hover:text-white'
                          }`}
                        >
                          <DtIcon className="w-3.5 h-3.5" /> {dt.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="inline-flex rounded-xl bg-white/10 p-0.5">
                    <button
                      type="button"
                      onClick={() => setBrushMode('front')}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                        brushMode === 'front' ? 'bg-sky-500 text-white' : 'text-white/75 hover:text-white'
                      }`}
                    >
                      Front
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrushMode('rear')}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                        brushMode === 'rear' ? 'bg-fuchsia-500 text-white' : 'text-white/75 hover:text-white'
                      }`}
                    >
                      Rear
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrushMode('erase')}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold ${
                        brushMode === 'erase' ? 'bg-red-500 text-white' : 'text-white/75 hover:text-white'
                      }`}
                    >
                      Erase
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => brushRef.current?.clearAll()}
                    title="Clear glass mask to Free Cut fresh"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] bg-white/10 hover:bg-red-500/80 text-white/85"
                  >
                    <Trash2 className="w-3 h-3" /> Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrushViewMode((v) => (v === 'clean' ? 'overlay' : 'clean'))}
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium ${
                      brushViewMode === 'clean' ? 'bg-emerald-500 text-white' : 'bg-white/10 text-white/80 hover:text-white'
                    }`}
                  >
                    {brushViewMode === 'clean' ? 'Live BG' : 'Overlay'}
                  </button>
                </>
              )}

              <div className="h-5 w-px bg-white/15" />
              <button
                type="button"
                disabled={!brushHistory?.canUndo}
                onClick={() => brushRef.current?.undo()}
                title="Undo"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={brushSaving}
                onClick={async () => {
                  if (brushDirty) await brushRef.current?.save();
                  setLiveGlassMaskPreview('');
                  setActiveTool('move');
                }}
                data-testid="floating-dock-done-btn"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold shadow-sm disabled:opacity-50"
              >
                {brushSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Done
              </button>
            </div>
          ) : hasImage && isAiRenderShowing ? (
            <div
              data-testid="ai-render-active-bar"
              className="hidden lg:flex absolute bottom-3 left-1/2 -translate-x-1/2 z-30 items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#0B0D12]/95 text-white shadow-xl border border-white/15 backdrop-blur-md text-xs"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold text-sky-300">
                <Sparkles className="w-3.5 h-3.5" /> AI Shadow &amp; Reflection Active
              </span>
              <div className="h-4 w-px bg-white/20" />
              <button
                type="button"
                disabled={aiRendering}
                onClick={() => handleAiStudioRender('ai-shadow-reflection')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-medium disabled:opacity-40"
              >
                <RefreshCw className={`w-3 h-3 ${aiRendering ? 'animate-spin' : ''}`} /> Re-generate
              </button>
              <button
                type="button"
                onClick={() => setAiRenderUrl('')}
                data-testid="exit-ai-render-btn"
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-medium"
              >
                Edit Layers
              </button>
              <button
                type="button"
                onClick={() => setDownloadOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-[11px] font-semibold"
              >
                <Download className="w-3 h-3" /> Download
              </button>
            </div>
          ) : hasImage ? (
            <div className="hidden lg:flex absolute bottom-3 left-1/2 -translate-x-1/2 items-center gap-2.5 px-3 py-1 rounded-full bg-white/90 backdrop-blur border border-black/10 text-[10px] font-mono text-text-muted shadow-sm pointer-events-none">
              <span className="inline-flex items-center gap-1 text-text-primary font-semibold">
                <span
                  className="w-2 h-2 rounded-full border border-black/20"
                  style={{ backgroundColor: dominantCarColor }}
                />
                {project.width}×{project.height}
              </span>
              <span>·</span>
              <span>Zoom {Math.round(zoom * 100)}%</span>
              <span>·</span>
              <span>Scroll to zoom · Hold Space to pan · Hold P to peek</span>
            </div>
          ) : null}
        </section>

        {/* RIGHT DOCKED PANEL (Desktop): Properties on Top + Fixed Layers Below */}
        <aside className="hidden lg:flex w-72 xl:w-80 shrink-0 bg-white border-l border-gray-200 flex-col overflow-hidden z-20">
          <div className="flex-1 min-h-0 overflow-y-auto">
            <EditorPropertiesPanel {...sharedPropsPanelProps} />
          </div>

          <EditorLayersPanel
            selectedLayer={selectedLayer}
            layerVisibility={layerVis}
            layerMeta={layerMeta}
            onSelectLayer={handleSelectLayer}
            onToggleVisibility={handleToggleLayerVisibility}
          />
        </aside>
      </div>

      {/* 4. MOBILE COMPACT SHEET + SCROLLING BOTTOM TOOL BAR (< lg / 390px) */}
      <div className="lg:hidden shrink-0 bg-white border-t border-gray-200 z-30 flex flex-col">
        {mobileSheetOpen ? (
          <div
            data-testid="mobile-tool-sheet"
            className="border-b border-gray-200 bg-white max-h-[36vh] flex flex-col"
          >
            <div className="px-3 py-1.5 border-b border-gray-100 flex items-center justify-between bg-bg-subtle shrink-0">
              <span className="text-[11px] font-display font-semibold text-text-primary capitalize">
                {mobileSheetView === 'layers'
                  ? 'Layers'
                  : TOOLS.find((t) => t.id === activeTool)?.label || 'Properties'}
              </span>
              <button
                type="button"
                aria-label="Collapse tool sheet"
                onClick={() => setMobileSheetOpen(false)}
                className="p-1 rounded text-text-secondary hover:text-text-primary"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1">
              {mobileSheetView === 'layers' ? (
                <EditorLayersPanel
                  selectedLayer={selectedLayer}
                  layerVisibility={layerVis}
                  layerMeta={layerMeta}
                  onSelectLayer={(id) => {
                    handleSelectLayer(id);
                    setMobileSheetView('tool');
                  }}
                  onToggleVisibility={handleToggleLayerVisibility}
                />
              ) : (
                <EditorPropertiesPanel {...sharedPropsPanelProps} compact />
              )}
            </div>
          </div>
        ) : null}

        {/* Horizontal Scrolling Bottom Tool Bar */}
        <nav
          data-testid="mobile-bottom-toolbar"
          className="h-14 px-2 flex items-center gap-1 overflow-x-auto"
        >
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            const matchesTool =
              tool.id === 'erase'
                ? activeTool === 'brush' && maskTarget === 'cutout'
                : tool.id === 'brush'
                  ? activeTool === 'brush' && maskTarget === 'glass'
                  : activeTool === tool.id;
            const isActive = mobileSheetOpen && mobileSheetView === 'tool' && matchesTool;
            const disabled = (tool.id === 'brush' || tool.id === 'erase') && !hasImage;
            return (
              <button
                key={tool.id}
                type="button"
                disabled={disabled}
                data-testid={`mobile-tool-${tool.id}`}
                onClick={() => {
                  if (mobileSheetOpen && mobileSheetView === 'tool' && matchesTool) {
                    setMobileSheetOpen(false);
                  } else {
                    selectTool(tool.id, true);
                  }
                }}
                className={`shrink-0 min-w-[56px] h-11 px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors disabled:opacity-35 ${
                  isActive
                    ? 'bg-[#0B0D12] text-white'
                    : matchesTool
                      ? 'bg-sky-50 text-sky-700'
                      : 'text-text-secondary'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-medium leading-none">{tool.label.split(' ')[0]}</span>
              </button>
            );
          })}
          <button
            type="button"
            data-testid="mobile-tool-layers"
            onClick={() => {
              if (mobileSheetOpen && mobileSheetView === 'layers') {
                setMobileSheetOpen(false);
              } else {
                setMobileSheetView('layers');
                setMobileSheetOpen(true);
              }
            }}
            className={`shrink-0 min-w-[56px] h-11 px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 ${
              mobileSheetOpen && mobileSheetView === 'layers'
                ? 'bg-[#0B0D12] text-white'
                : 'text-text-secondary'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span className="text-[10px] font-medium leading-none">Layers</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
