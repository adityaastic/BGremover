'use client';

import { useState } from 'react';
import {
  Upload,
  Car,
  Bike,
  Star,
  ImagePlus,
  ChevronDown,
  ChevronUp,
  Sun,
  Droplets,
  Sparkles,
  Brush,
  Eraser,
  Scissors,
  PenTool,
  Trash2,
  BadgeCheck,
  Hand,
  Loader2,
  Check,
  Undo2,
  Redo2,
  Move,
  Palette,
  RotateCcw,
} from 'lucide-react';
import { BUILTIN_BACKGROUNDS, BACKGROUND_CATEGORIES } from '@/lib/backgrounds';
import {
  STUDIO_LOOK_PRESETS,
  SHADOW_PRESETS,
  REFLECTION_PRESETS,
  PLACEMENT_PRESETS,
  SOLID_BACKGROUNDS,
  DEFAULT_BG_TRANSFORM,
} from '@/lib/studio-presets';

const GLASS_PRESETS = [
  { id: 'clear', label: 'Clear Glass', tag: 'Light', front: 28, rear: 44, desc: 'More background visible through glass' },
  { id: 'factory', label: 'Factory Tint', tag: 'Default', front: 42, rear: 58, desc: 'Balanced opacity front + tinted rear' },
  { id: 'privacy', label: 'Dark Privacy', tag: 'Dark', front: 58, rear: 76, desc: 'Higher opacity darker privacy glass' },
  { id: 'off', label: 'Original Glass', tag: 'Off', front: 0, rear: 0, desc: 'Keep 100% opaque original glass', off: true },
];

function AdvancedSection({ label = 'Advanced', open, onToggle, children }) {
  return (
    <div className="pt-2 border-t border-gray-200/80">
      <button
        type="button"
        onClick={onToggle}
        data-testid={`advanced-toggle-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
        className="w-full flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-bg-subtle border border-gray-200 text-[11px] font-medium text-text-secondary hover:text-text-primary"
      >
        <span>{label}</span>
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>
      {open ? (
        <div className="mt-2 p-2.5 rounded-xl bg-bg-subtle border border-gray-200 space-y-2.5">
          {children}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Context-sensitive Properties Panel:
 * - Shows Preset Looks FIRST for dealer simplicity
 * - Tucks detailed numeric sliders cleanly inside collapsible "Advanced"
 * - Zero duplicate controls
 * - Reused identically in the Desktop Right Panel AND Mobile Bottom Sheet
 */
export default function EditorPropertiesPanel({
  activeTool,
  selectedLayer,
  hasImage,
  processing,
  vehicleType,
  setVehicleType,
  onTriggerVehicleUpload,
  // Background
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
  onTriggerBgUpload,
  uploadingBg,
  showBgAdjust,
  // Transform
  transform,
  setTransform,
  customPlacements,
  saveCustomPlacement,
  // Shadow & Reflection
  realism,
  setRealism,
  activeStudioLook,
  setActiveStudioLook,
  applyStudioLook,
  dominantCarColor,
  // Glass & Material
  material,
  setMaterial,
  activeGlassMaskKey,
  detectingGlass,
  onRedetectGlass,
  onSwitchToGlassBrush,
  onSwitchToCutoutTouchUp,
  // Gemini AI Studio
  aiRendering = false,
  aiRenderActive = false,
  onAiStudioRender,
  onExitAiRender,
  removeRoofExtras = true,
  setRemoveRoofExtras,
  aiFloorStyle = 'auto',
  setAiFloorStyle,
  // Brush / Free Cut
  maskTarget,
  setMaskTarget,
  drawTool = 'lasso',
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
  onBrushUndo,
  onBrushRedo,
  onBrushReset,
  onBrushClearAll,
  onBrushSave,
  // Branding
  branding,
  setBranding,
  onTriggerLogoUpload,
  uploadingLogo,
  onSaveBrandKit,
  savingBrandKit,
  // Hand / View
  zoom,
  onFitView,
  pushHistory,
  compact = false,
}) {
  const [advOpen, setAdvOpen] = useState(false);

  // Determine which property view to display (Reflection layer has its own focused panel)
  const panelMode = selectedLayer === 'reflection' && activeTool !== 'brush' ? 'reflection' : activeTool;

  const visibleBackgrounds =
    bgCategory === 'Favourites'
      ? BUILTIN_BACKGROUNDS.filter((b) => favBgs.includes(b.id))
      : BUILTIN_BACKGROUNDS.filter((b) => bgCategory === 'All' || b.category === bgCategory);

  return (
    <div className={`space-y-3 ${compact ? 'p-3' : 'p-3.5'}`} data-testid="editor-properties-panel">
      {/* 1. MOVE / CAR PROPERTIES */}
      {panelMode === 'move' ? (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-primary inline-flex items-center gap-1.5">
              <Move className="w-3.5 h-3.5 text-accent" /> Car &amp; Placement
            </span>
            <div className="inline-flex rounded-md border border-gray-200 p-0.5 bg-gray-50">
              <button
                type="button"
                data-testid="editor-type-car"
                onClick={() => setVehicleType('car')}
                className={`px-2 py-0.5 rounded text-[10px] font-medium inline-flex items-center gap-1 ${
                  vehicleType === 'car' ? 'bg-[#0B0D12] text-white' : 'text-text-secondary'
                }`}
              >
                <Car className="w-3 h-3" /> Car
              </button>
              <button
                type="button"
                data-testid="editor-type-bike"
                onClick={() => setVehicleType('bike')}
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
            onClick={onTriggerVehicleUpload}
            data-testid="editor-upload-vehicle-btn"
            className="btn-primary w-full !py-2 text-xs"
          >
            {processing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            {processing ? 'Processing...' : hasImage ? 'Replace Vehicle Photo' : 'Upload Vehicle Photo'}
          </button>

          {hasImage ? (
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-sky-50 via-indigo-50/70 to-white border border-sky-200/90 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-900 inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-sky-600" /> AI Clean Glass (Layered)
                </span>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-emerald-600/10 text-emerald-700 font-semibold">
                  EDITABLE
                </span>
              </div>
              <p className="text-[10px] leading-snug text-slate-600">
                Clears old garage from every window so ANY backdrop shines through while Size, Shadow, Reflection &amp; Branding stay 100% live.
              </p>
              <label className="flex items-center gap-1.5 text-[10px] text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={removeRoofExtras}
                  onChange={(e) => setRemoveRoofExtras?.(e.target.checked)}
                  className="accent-sky-600 w-3 h-3"
                />
                Auto-remove roof cones / lot tags
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={aiRendering}
                  onClick={() => onAiStudioRender?.('layered-cutout')}
                  data-testid="panel-ai-studio-btn"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-[11px] font-semibold shadow-sm disabled:opacity-55"
                >
                  {aiRendering ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {aiRendering ? 'Cleaning Glass (~15s)...' : 'AI Clean Glass (Keep Layers)'}
                </button>
              </div>
            </div>
          ) : null}

          {hasImage ? (
            <button
              type="button"
              onClick={onSwitchToCutoutTouchUp}
              data-testid="editor-touchup-cutout-btn"
              className="btn-outline w-full !py-1.5 text-xs"
            >
              <Eraser className="w-3.5 h-3.5 text-red-500" /> Touch Up Car Cutout (Remove / Restore)
            </button>
          ) : null}

          {/* Placement Presets FIRST */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-mono uppercase tracking-wider text-text-muted">
                Placement Looks
              </p>
              <button
                type="button"
                disabled={!hasImage}
                onClick={saveCustomPlacement}
                className="text-[10px] font-semibold text-accent hover:underline disabled:opacity-40"
              >
                + Save Current
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[...PLACEMENT_PRESETS, ...customPlacements].map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={!hasImage}
                  onClick={() => {
                    setTransform((prev) => ({ ...prev, ...preset.transform }));
                    pushHistory();
                  }}
                  className="px-2 py-1.5 rounded-lg border border-gray-200 hover:border-gray-400 text-left text-[11px] font-medium text-text-primary truncate bg-white disabled:opacity-40"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Advanced Sliders */}
          <AdvancedSection label="Advanced Position & Edges" open={advOpen} onToggle={() => setAdvOpen((v) => !v)}>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>Scale</span>
                <span className="font-mono text-text-primary">{Math.round(transform.scale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1.4}
                step={0.02}
                value={transform.scale}
                data-testid="editor-scale-slider"
                onChange={(e) => setTransform((p) => ({ ...p, scale: Number(e.target.value) }))}
                onMouseUp={() => pushHistory()}
                className="w-full accent-[#0284C7]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>Rotation</span>
                <span className="font-mono text-text-primary">{transform.rotate || 0}°</span>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                step={1}
                value={transform.rotate || 0}
                data-testid="editor-rotate-slider"
                onChange={(e) => setTransform((p) => ({ ...p, rotate: Number(e.target.value) }))}
                onMouseUp={() => pushHistory()}
                className="w-full accent-[#0284C7]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-[10px] text-text-secondary">
                X Offset ({Math.round(transform.x * 100)}%)
                <input
                  type="range"
                  min={-0.45}
                  max={0.45}
                  step={0.01}
                  value={transform.x}
                  onChange={(e) => setTransform((p) => ({ ...p, x: Number(e.target.value) }))}
                  onMouseUp={() => pushHistory()}
                  className="w-full accent-[#0284C7]"
                />
              </label>
              <label className="text-[10px] text-text-secondary">
                Y Offset ({Math.round(transform.y * 100)}%)
                <input
                  type="range"
                  min={-0.45}
                  max={0.45}
                  step={0.01}
                  value={transform.y}
                  onChange={(e) => setTransform((p) => ({ ...p, y: Number(e.target.value) }))}
                  onMouseUp={() => pushHistory()}
                  className="w-full accent-[#0284C7]"
                />
              </label>
            </div>

            <div className="pt-2 border-t border-gray-200 space-y-1.5">
              <p className="text-[10px] font-mono uppercase text-text-muted">Cutout Edge Polish</p>
              <div className="grid grid-cols-3 gap-1.5">
                <label className="text-[10px] text-text-secondary">
                  Feather {material.edgeFeather}px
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
                  Shift {material.maskShift}px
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
                  Anti-Halo {material.haloRemoval}%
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
            </div>
          </AdvancedSection>
        </>
      ) : null}

      {/* 2. BACKGROUND PROPERTIES */}
      {panelMode === 'background' ? (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-primary">Studio Backdrops</span>
            <button
              type="button"
              disabled={uploadingBg}
              onClick={onTriggerBgUpload}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
            >
              {uploadingBg ? <Loader2 className="w-3 h-3 animate-spin" /> : <ImagePlus className="w-3 h-3" />}
              Custom
            </button>
          </div>

          {hasImage ? (
            <button
              type="button"
              disabled={aiRendering}
              onClick={() => onAiStudioRender?.('ai-shadow-reflection')}
              data-testid="bg-panel-ai-studio-btn"
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-sm disabled:opacity-55"
            >
              {aiRendering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {aiRendering ? 'Generating Real Shadow & Reflection (~9s)...' : 'AI Real Shadow & Reflection on This Backdrop'}
            </button>
          ) : null}

          {/* Transparent + Solid Swatches (always handy on mobile too) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              title="Transparent PNG"
              onClick={() => {
                setBgType('transparent');
                setBgId('');
                pushHistory();
              }}
              className={`w-6 h-6 rounded checkerboard border-2 ${
                bgType === 'transparent' ? 'border-accent ring-1 ring-accent' : 'border-gray-300'
              }`}
            />
            {SOLID_BACKGROUNDS.map((s) => (
              <button
                key={s.id}
                type="button"
                title={s.name}
                onClick={() => {
                  setBgType('solid');
                  setBgId(s.id);
                  setBgColor(s.color);
                  pushHistory();
                }}
                style={{ backgroundColor: s.color }}
                className={`w-6 h-6 rounded border-2 ${
                  bgType === 'solid' && bgId === s.id ? 'border-accent ring-1 ring-accent' : 'border-gray-300'
                }`}
              />
            ))}
            <label title="Pick custom color" className="w-6 h-6 rounded border border-gray-300 overflow-hidden cursor-pointer">
              <input
                type="color"
                value={bgColor}
                onChange={(e) => {
                  setBgType('solid');
                  setBgId('');
                  setBgColor(e.target.value);
                }}
                className="w-8 h-8 cursor-pointer border-0 p-0 -m-1"
              />
            </label>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-1">
            {['All', 'Favourites', ...BACKGROUND_CATEGORIES.filter((c) => c !== 'All')].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setBgCategory(cat)}
                className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                  bgCategory === cat
                    ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                    : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                }`}
              >
                {cat === 'Favourites' ? `★ (${favBgs.length})` : cat}
              </button>
            ))}
          </div>

          {/* Showroom Preset Grid */}
          <div className={`grid grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 ${compact ? 'max-h-40' : 'max-h-[340px]'}`}>
            {visibleBackgrounds.length === 0 ? (
              <p className="col-span-2 text-xs text-text-muted py-4 text-center">
                Star any backdrop to save it as a favourite.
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
                      aria-label={isFav ? 'Remove favourite' : 'Save favourite'}
                      className={`absolute top-1 right-1 p-0.5 rounded-full bg-white/85 ${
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

          {activeBgUrl ? (
            <AdvancedSection
              label="Advanced Background Fit"
              open={advOpen || showBgAdjust}
              onToggle={() => setAdvOpen((v) => !v)}
            >
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setBgTransform(DEFAULT_BG_TRANSFORM)}
                  className="text-[10px] text-accent hover:underline"
                >
                  Reset Fit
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
                Pan X ({Math.round(bgTransform.x * 100)}%)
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
                Pan Y ({Math.round(bgTransform.y * 100)}%)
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
            </AdvancedSection>
          ) : null}
        </>
      ) : null}

      {/* 3. SHADOW PROPERTIES (AI Real Shadow & Reflection + Presets -> Sliders -> Advanced) */}
      {panelMode === 'shadow' ? (
        <>
          {hasImage ? (
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-sky-50 via-indigo-50/70 to-white border border-sky-200/90 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-900 inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-sky-600" /> AI Real Shadow &amp; Reflection
                </span>
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-sky-600/10 text-sky-700 font-semibold">
                  ~9 SEC
                </span>
              </div>
              <p className="text-[10px] leading-snug text-slate-600">
                Paints photorealistic dealership floor shadow &amp; epoxy reflection right under your exact car size &amp; position.
              </p>
              <div className="grid grid-cols-4 gap-1">
                {[
                  { id: 'auto', label: 'Auto' },
                  { id: 'epoxy', label: 'Epoxy' },
                  { id: 'dark-gloss', label: 'Dark Gloss' },
                  { id: 'matte', label: 'Matte' },
                ].map((fs) => (
                  <button
                    key={fs.id}
                    type="button"
                    onClick={() => setAiFloorStyle?.(fs.id)}
                    className={`py-1 rounded-md text-[10px] font-medium border ${
                      aiFloorStyle === fs.id
                        ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                        : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                    }`}
                  >
                    {fs.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={aiRendering}
                  onClick={() => onAiStudioRender?.('ai-shadow-reflection')}
                  data-testid="shadow-panel-ai-refl-btn"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-[11px] font-semibold shadow-sm disabled:opacity-55"
                >
                  {aiRendering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {aiRendering ? 'Generating (~9s)...' : 'Generate AI Shadow & Reflection'}
                </button>
                {aiRenderActive ? (
                  <button
                    type="button"
                    onClick={onExitAiRender}
                    className="px-2 py-1.5 rounded-lg border border-gray-200 bg-white text-[10px] font-medium text-text-secondary hover:text-text-primary"
                  >
                    Layers
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <p className="text-[10px] font-mono uppercase tracking-wider text-text-muted">
              Preset Looks
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {STUDIO_LOOK_PRESETS.map((look) => (
                <button
                  key={look.id}
                  type="button"
                  onClick={() => applyStudioLook(look)}
                  className={`px-2.5 py-2 rounded-lg border text-left transition-all ${
                    activeStudioLook === look.id
                      ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                      : 'bg-white text-text-primary border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold truncate">{look.label}</span>
                    <span
                      className={`text-[9px] font-mono px-1 py-0.5 rounded ${
                        activeStudioLook === look.id ? 'bg-white/15 text-sky-300' : 'bg-gray-100 text-text-muted'
                      }`}
                    >
                      {look.tag}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[10px] font-mono uppercase tracking-wider text-text-muted">Shadow Strength</p>
            <div className="grid grid-cols-5 gap-1">
              {SHADOW_PRESETS.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => {
                    setActiveStudioLook('');
                    setRealism((p) => ({ ...p, shadowPreset: sp.id, ...sp.values }));
                    pushHistory();
                  }}
                  className={`py-1.5 rounded-md text-[10px] font-medium border ${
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

          {/* Core Dealer Sliders: Opacity & Softness (NO duplicates inside Advanced!) */}
          <div className="p-2.5 rounded-xl bg-bg-subtle border border-gray-200 space-y-2">
            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span className="font-semibold text-text-primary">Opacity</span>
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
                  setRealism((p) => ({ ...p, shadowPreset: 'custom', shadowIntensity: Number(e.target.value) }));
                }}
                onMouseUp={() => pushHistory()}
                className="w-full accent-[#0284C7]"
              />
            </div>
            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span className="font-semibold text-text-primary">Softness</span>
                <span className="font-mono text-text-primary">{realism.shadowBlur ?? 16}px</span>
              </div>
              <input
                type="range"
                min={4}
                max={36}
                value={realism.shadowBlur ?? 16}
                data-testid="editor-shadow-softness-slider"
                onChange={(e) => {
                  setActiveStudioLook('');
                  setRealism((p) => ({ ...p, shadowPreset: 'custom', shadowBlur: Number(e.target.value) }));
                }}
                onMouseUp={() => pushHistory()}
                className="w-full accent-[#0284C7]"
              />
            </div>
          </div>

          <AdvancedSection label="Advanced Shadow" open={advOpen} onToggle={() => setAdvOpen((v) => !v)}>
            {[
              { key: 'shadowSize', label: 'Spread / Size', min: 70, max: 140, unit: '%' },
              { key: 'shadowDistance', label: 'Vertical Distance', min: -10, max: 20, unit: '' },
              { key: 'shadowDirection', label: 'Light Angle', min: -45, max: 45, unit: '°' },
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
            <label className="flex items-center justify-between text-[11px] text-text-secondary cursor-pointer pt-1">
              <span>Match Background Lighting</span>
              <input
                type="checkbox"
                checked={realism.matchLighting === true}
                onChange={(e) => {
                  setRealism((p) => ({ ...p, matchLighting: e.target.checked }));
                  pushHistory();
                }}
                className="accent-[#0284C7] w-3.5 h-3.5"
              />
            </label>
          </AdvancedSection>
        </>
      ) : null}

      {/* 4. GLASS PROPERTIES (Presets First -> Front/Rear Tint -> Brush Shortcut -> Advanced) */}
      {panelMode === 'glass' ? (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-primary inline-flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5 text-sky-600" /> See-Through Glass
            </span>
            <button
              type="button"
              disabled={!hasImage || detectingGlass}
              onClick={onRedetectGlass}
              data-testid="editor-redetect-glass-btn"
              className="text-[10px] font-mono text-sky-700 hover:underline disabled:opacity-40 inline-flex items-center gap-1"
            >
              {detectingGlass ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" /> Detecting...
                </>
              ) : activeGlassMaskKey ? (
                'Re-detect AI'
              ) : (
                'Auto-Detect Glass'
              )}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {GLASS_PRESETS.map((gp) => {
              const isSelected = gp.off
                ? material.glassEnabled === false
                : material.glassEnabled !== false &&
                  Number(material.frontGlassTint ?? 42) === gp.front &&
                  Number(material.rearGlassTint ?? 58) === gp.rear;
              return (
                <button
                  key={gp.id}
                  type="button"
                  onClick={() => {
                    if (gp.off) {
                      setMaterial((p) => ({ ...p, glassEnabled: false }));
                    } else {
                      setMaterial((p) => ({
                        ...p,
                        glassEnabled: true,
                        frontGlassTint: gp.front,
                        rearGlassTint: gp.rear,
                      }));
                    }
                    pushHistory();
                  }}
                  className={`px-2.5 py-2 rounded-lg border text-left transition-all ${
                    isSelected
                      ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                      : 'bg-white text-text-primary border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold truncate">{gp.label}</span>
                    <span
                      className={`text-[9px] font-mono px-1 py-0.5 rounded ${
                        isSelected ? 'bg-white/15 text-sky-300' : 'bg-gray-100 text-text-muted'
                      }`}
                    >
                      {gp.tag}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {material.glassEnabled !== false ? (
            <div className="p-2.5 rounded-xl bg-sky-50/60 border border-sky-200/80 space-y-2">
              <div className="space-y-0.5">
                <div className="flex justify-between text-[11px] text-text-secondary">
                  <span className="font-semibold text-text-primary">Front Glass Opacity</span>
                  <span className="font-mono text-text-primary">{material.frontGlassTint ?? 42}%</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={95}
                  value={material.frontGlassTint ?? 42}
                  data-testid="editor-front-glass-tint-slider"
                  onChange={(e) => setMaterial((p) => ({ ...p, frontGlassTint: Number(e.target.value) }))}
                  onMouseUp={() => pushHistory()}
                  className="w-full accent-[#0284C7]"
                />
              </div>
              <div className="space-y-0.5">
                <div className="flex justify-between text-[11px] text-text-secondary">
                  <span className="font-semibold text-text-primary">Rear Glass Opacity</span>
                  <span className="font-mono text-text-primary">{material.rearGlassTint ?? 58}%</span>
                </div>
                <input
                  type="range"
                  min={22}
                  max={95}
                  value={material.rearGlassTint ?? 58}
                  data-testid="editor-rear-glass-tint-slider"
                  onChange={(e) => setMaterial((p) => ({ ...p, rearGlassTint: Number(e.target.value) }))}
                  onMouseUp={() => pushHistory()}
                  className="w-full accent-[#0284C7]"
                />
              </div>
            </div>
          ) : null}

          <button
            type="button"
            disabled={!hasImage}
            data-testid="editor-glass-brush-btn"
            onClick={onSwitchToGlassBrush}
            className="btn-primary w-full !py-2 text-xs"
          >
            <Scissors className="w-3.5 h-3.5" /> Free Cut Window (Lasso / Point)
          </button>

          <AdvancedSection label="Advanced Glass & Chrome" open={advOpen} onToggle={() => setAdvOpen((v) => !v)}>
            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>Natural Glass Glare</span>
                <span className="font-mono text-text-primary">{material.glassGlarePreserve ?? 45}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={material.glassGlarePreserve ?? 45}
                data-testid="editor-glass-glare-slider"
                onChange={(e) => setMaterial((p) => ({ ...p, glassGlarePreserve: Number(e.target.value) }))}
                onMouseUp={() => pushHistory()}
                className="w-full accent-[#0284C7]"
              />
            </div>

            <div className="pt-2 border-t border-gray-200 space-y-2">
              <label className="flex items-center justify-between text-[11px] font-medium text-text-primary cursor-pointer">
                <span>Chrome Trim Boost</span>
                <input
                  type="checkbox"
                  checked={material.mode === 'chrome'}
                  onChange={(e) => {
                    setMaterial((p) => ({ ...p, mode: e.target.checked ? 'chrome' : 'opaque' }));
                    pushHistory();
                  }}
                  className="accent-[#0284C7] w-3.5 h-3.5"
                />
              </label>
              {material.mode === 'chrome' ? (
                <div className="space-y-1.5">
                  <label className="block text-[10px] text-text-secondary">
                    Reflection Strength ({material.reflectionStrength}%)
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={material.reflectionStrength}
                      onChange={(e) => setMaterial((p) => ({ ...p, reflectionStrength: Number(e.target.value) }))}
                      className="w-full accent-[#0284C7]"
                    />
                  </label>
                  <label className="block text-[10px] text-text-secondary">
                    Background Blend ({material.backgroundBlending}%)
                    <input
                      type="range"
                      min={0}
                      max={70}
                      value={material.backgroundBlending}
                      onChange={(e) => setMaterial((p) => ({ ...p, backgroundBlending: Number(e.target.value) }))}
                      className="w-full accent-[#0284C7]"
                    />
                  </label>
                </div>
              ) : null}
            </div>
          </AdvancedSection>
        </>
      ) : null}

      {/* 5. REFLECTION LAYER PROPERTIES (when Reflection layer is clicked in Layers Panel) */}
      {panelMode === 'reflection' ? (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-primary inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-accent" /> Floor Reflection
            </span>
            <span className="text-[11px] font-mono text-text-muted">{realism.reflectionIntensity}%</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {REFLECTION_PRESETS.map((rp) => (
              <button
                key={rp.id}
                type="button"
                data-testid={`reflection-preset-${rp.id}`}
                onClick={() => {
                  setActiveStudioLook('');
                  setRealism((p) => ({ ...p, reflectionPreset: rp.id, ...rp.values }));
                  pushHistory();
                }}
                className={`py-2 rounded-lg text-xs font-medium border ${
                  realism.reflectionPreset === rp.id
                    ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                    : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                }`}
              >
                {rp.label}
              </button>
            ))}
          </div>

          <AdvancedSection label="Advanced Reflection" open={advOpen} onToggle={() => setAdvOpen((v) => !v)}>
            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>Mirror Strength</span>
                <span className="font-mono text-text-primary">{realism.reflectionIntensity ?? 0}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={realism.reflectionIntensity ?? 0}
                onChange={(e) =>
                  setRealism((p) => ({ ...p, reflectionPreset: 'custom', reflectionIntensity: Number(e.target.value) }))
                }
                onMouseUp={() => pushHistory()}
                className="w-full accent-[#0284C7]"
              />
            </div>

            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span className="inline-flex items-center gap-1">
                  <Palette className="w-3 h-3 text-accent" /> Paint Bounce
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-black/20 inline-block"
                    style={{ backgroundColor: dominantCarColor }}
                  />
                </span>
                <span className="font-mono text-text-primary">{realism.colorReflectionIntensity ?? 0}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={realism.colorReflectionIntensity ?? 0}
                onChange={(e) => setRealism((p) => ({ ...p, colorReflectionIntensity: Number(e.target.value) }))}
                onMouseUp={() => pushHistory()}
                className="w-full accent-[#0284C7]"
              />
            </div>

            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>LED Light Beams</span>
                <span className="font-mono text-text-primary">{realism.lightReflectionIntensity ?? 0}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={realism.lightReflectionIntensity ?? 0}
                onChange={(e) => setRealism((p) => ({ ...p, lightReflectionIntensity: Number(e.target.value) }))}
                onMouseUp={() => pushHistory()}
                className="w-full accent-[#0284C7]"
              />
            </div>

            {[
              { key: 'reflectionBlur', label: 'Blur', min: 1, max: 10, unit: 'px' },
              { key: 'reflectionFade', label: 'Fade', min: 25, max: 100, unit: '%' },
              { key: 'reflectionOffset', label: 'Offset', min: -10, max: 15, unit: '' },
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
                    setRealism((p) => ({ ...p, reflectionPreset: 'custom', [ctrl.key]: Number(e.target.value) }))
                  }
                  onMouseUp={() => pushHistory()}
                  className="w-full accent-[#0284C7]"
                />
              </div>
            ))}
          </AdvancedSection>
        </>
      ) : null}

      {/* 6. ON-CANVAS FREE CUT (LASSO / POINT CUT) & MASK BRUSH PROPERTIES */}
      {panelMode === 'brush' ? (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-primary inline-flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-sky-600" /> Free Cut &amp; Mask Tool
            </span>
            {maskTarget === 'glass' ? (
              <button
                type="button"
                onClick={onBrushClearAll}
                className="text-[10px] font-medium text-red-600 hover:underline inline-flex items-center gap-0.5"
                title="Clear entire glass mask so you can Free Cut fresh"
              >
                <Trash2 className="w-3 h-3" /> Clear Mask
              </button>
            ) : null}
          </div>

          {/* 3-Mode Draw Tool Selector */}
          <div className="grid grid-cols-3 gap-1">
            {[
              { id: 'lasso', label: 'Free Cut', icon: Scissors },
              { id: 'polygon', label: 'Point Cut', icon: PenTool },
              { id: 'brush', label: 'Brush', icon: Brush },
            ].map((item) => {
              const Icon = item.icon;
              const isAct = drawTool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDrawTool?.(item.id)}
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold border inline-flex flex-col items-center gap-0.5 transition-all ${
                    isAct
                      ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                      : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMaskTarget('glass');
                setBrushMode('front');
              }}
              className={`py-1.5 rounded-lg text-xs font-medium border ${
                maskTarget === 'glass'
                  ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                  : 'bg-white text-text-secondary border-gray-200'
              }`}
            >
              Glass / Mirror
            </button>
            <button
              type="button"
              onClick={() => {
                setMaskTarget('cutout');
                setBrushMode('erase');
              }}
              className={`py-1.5 rounded-lg text-xs font-medium border ${
                maskTarget === 'cutout'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-text-secondary border-gray-200'
              }`}
            >
              Car Cutout
            </button>
          </div>

          <div className={`grid gap-1.5 ${maskTarget === 'glass' ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {maskTarget === 'glass' ? (
              <>
                <button
                  type="button"
                  onClick={() => setBrushMode('front')}
                  className={`py-1.5 rounded-lg text-[11px] font-medium border ${
                    brushMode === 'front'
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white text-text-secondary border-gray-200'
                  }`}
                >
                  Front
                </button>
                <button
                  type="button"
                  onClick={() => setBrushMode('rear')}
                  className={`py-1.5 rounded-lg text-[11px] font-medium border ${
                    brushMode === 'rear'
                      ? 'bg-fuchsia-600 text-white border-fuchsia-600'
                      : 'bg-white text-text-secondary border-gray-200'
                  }`}
                >
                  Rear Dark
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setBrushMode('restore')}
                className={`py-1.5 rounded-lg text-[11px] font-medium border ${
                  brushMode === 'restore'
                    ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                    : 'bg-white text-text-secondary border-gray-200'
                }`}
              >
                Restore
              </button>
            )}
            <button
              type="button"
              onClick={() => setBrushMode('erase')}
              className={`py-1.5 rounded-lg text-[11px] font-medium border inline-flex items-center justify-center gap-1 ${
                brushMode === 'erase'
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-white text-text-secondary border-gray-200'
              }`}
            >
              <Eraser className="w-3 h-3" /> Erase
            </button>
          </div>

          <div className="p-2.5 rounded-xl bg-bg-subtle border border-gray-200 space-y-2">
            {drawTool === 'brush' ? (
              <div className="space-y-0.5">
                <div className="flex justify-between text-[11px] text-text-secondary">
                  <span>Brush Size</span>
                  <span className="font-mono text-text-primary">{brushSize}px</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={140}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="w-full accent-[#0284C7]"
                />
              </div>
            ) : null}

            <div className="space-y-0.5">
              <div className="flex justify-between text-[11px] text-text-secondary">
                <span>Edge Feather</span>
                <span className="font-mono text-text-primary">{brushSoftness}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={brushSoftness}
                onChange={(e) => setBrushSoftness(Number(e.target.value))}
                className="w-full accent-[#0284C7]"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-text-secondary">Canvas View</span>
              <div className="inline-flex rounded-md border border-gray-200 bg-white p-0.5">
                {[
                  { id: 'overlay', label: 'Overlay' },
                  { id: 'clean', label: 'Live BG' },
                  { id: 'ghost', label: 'Ghost' },
                ].map((vm) => (
                  <button
                    key={vm.id}
                    type="button"
                    onClick={() => setBrushViewMode(vm.id)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                      brushViewMode === vm.id ? 'bg-[#0B0D12] text-white' : 'text-text-secondary'
                    }`}
                  >
                    {vm.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!brushHistory?.canUndo}
              onClick={onBrushUndo}
              className="p-2 rounded-lg border border-gray-200 bg-white disabled:opacity-35"
              title="Undo"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!brushHistory?.canRedo}
              onClick={onBrushRedo}
              className="p-2 rounded-lg border border-gray-200 bg-white disabled:opacity-35"
              title="Redo"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!brushDirty}
              onClick={onBrushReset}
              className="p-2 rounded-lg border border-gray-200 bg-white disabled:opacity-35"
              title="Reset changes"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={brushSaving || !brushDirty}
              onClick={onBrushSave}
              className="btn-primary flex-1 !py-2 text-xs"
            >
              {brushSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Apply Mask
            </button>
          </div>

          <p className="text-[10px] text-text-muted leading-snug">
            {drawTool === 'lasso'
              ? 'Free Cut: drag freely around any car window and release — it auto-closes and updates live.'
              : drawTool === 'polygon'
                ? 'Point Cut: click corners around the window frame, then click the first dot or press Enter to close.'
                : 'Brush: paint or erase directly on the car. Use [ / ] for size, Space + drag to pan.'}
          </p>
        </>
      ) : null}

      {/* 7. BRAND PROPERTIES */}
      {panelMode === 'brand' ? (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-primary inline-flex items-center gap-1.5">
              <BadgeCheck className="w-3.5 h-3.5 text-accent" /> Dealership Branding
            </span>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(branding.enabled)}
                data-testid="editor-branding-toggle"
                onChange={(e) => {
                  setBranding((p) => ({ ...p, enabled: e.target.checked }));
                  pushHistory();
                }}
                className="accent-[#0284C7] w-4 h-4"
              />
              On
            </label>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={onTriggerLogoUpload}
              className="btn-outline !py-1.5 text-xs flex-1"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploadingLogo ? 'Uploading...' : branding.logoUrl ? 'Change Logo' : 'Upload Logo'}
            </button>
            {branding.logoUrl ? (
              <button
                type="button"
                onClick={() => setBranding((p) => ({ ...p, logoUrl: '' }))}
                className="text-xs text-red-600 px-2"
              >
                Clear
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-3 gap-1">
            {[
              { id: 'top-left', label: 'Top Left' },
              { id: 'top-right', label: 'Top Right' },
              { id: 'center', label: 'Center' },
              { id: 'bottom-left', label: 'Bot Left' },
              { id: 'bottom-right', label: 'Bot Right' },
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

          <label className="flex items-center justify-between text-xs font-medium text-text-primary cursor-pointer pt-1">
            <span>Dealership Footer Bar</span>
            <input
              type="checkbox"
              checked={Boolean(branding.bannerEnabled)}
              data-testid="editor-banner-toggle"
              onChange={(e) =>
                setBranding((p) => ({ ...p, enabled: true, bannerEnabled: e.target.checked }))
              }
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
            onClick={onSaveBrandKit}
            data-testid="editor-save-brandkit-btn"
            className="btn-outline w-full !py-1.5 text-xs"
          >
            {savingBrandKit ? 'Saving...' : 'Save Brand Kit'}
          </button>

          <AdvancedSection label="Advanced Branding" open={advOpen} onToggle={() => setAdvOpen((v) => !v)}>
            <label className="block text-[11px] text-text-secondary">
              Logo Size ({branding.logoScale}%)
              <input
                type="range"
                min={8}
                max={35}
                value={branding.logoScale}
                onChange={(e) => setBranding((p) => ({ ...p, logoScale: Number(e.target.value) }))}
                className="w-full accent-[#0284C7]"
              />
            </label>
            <label className="block text-[11px] text-text-secondary">
              Logo Opacity ({branding.logoOpacity}%)
              <input
                type="range"
                min={25}
                max={100}
                value={branding.logoOpacity}
                onChange={(e) => setBranding((p) => ({ ...p, logoOpacity: Number(e.target.value) }))}
                className="w-full accent-[#0284C7]"
              />
            </label>
            <input
              type="text"
              placeholder="Watermark text..."
              value={branding.customText || ''}
              onChange={(e) => setBranding((p) => ({ ...p, enabled: true, customText: e.target.value }))}
              className="digi-input !py-1.5 text-xs"
            />
          </AdvancedSection>
        </>
      ) : null}

      {/* 8. HAND / PAN VIEW PROPERTIES */}
      {panelMode === 'hand' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-primary inline-flex items-center gap-1.5">
              <Hand className="w-3.5 h-3.5 text-accent" /> Viewport Navigation
            </span>
            <span className="font-mono text-xs text-text-primary">{Math.round(zoom * 100)}%</span>
          </div>
          <button type="button" onClick={onFitView} className="btn-outline w-full !py-1.5 text-xs">
            Fit Canvas to Screen (0)
          </button>
          <p className="text-[11px] text-text-secondary leading-relaxed">
            Drag anywhere to pan across the canvas, scroll wheel to zoom in/out, or hold{' '}
            <kbd className="px-1 py-0.5 rounded bg-gray-100 border font-mono text-[10px]">Space</kbd> temporarily from any tool.
          </p>
        </div>
      ) : null}
    </div>
  );
}
