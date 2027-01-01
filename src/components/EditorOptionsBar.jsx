'use client';

import {
  FlipHorizontal2,
  RotateCcw,
  RotateCw,
  Grid3X3,
  Frame,
  ImagePlus,
  Upload,
  Brush,
  Eraser,
  Scissors,
  PenTool,
  Trash2,
  Undo2,
  Redo2,
  Check,
  Loader2,
  Sliders,
  Sparkles,
  Maximize2,
} from 'lucide-react';
import { SOLID_BACKGROUNDS, SHADOW_PRESETS, STUDIO_LOOK_PRESETS } from '@/lib/studio-presets';

const GLASS_QUICK_PRESETS = [
  { id: 'clear', label: 'Clear', front: 28, rear: 44 },
  { id: 'factory', label: 'Factory', front: 42, rear: 58 },
  { id: 'dark', label: 'Dark Privacy', front: 58, rear: 76 },
];

/**
 * Contextual Tool Options Bar (Photoshop-style):
 * Sits directly under the Top Bar and displays ONLY the quick settings for the active tool.
 */
export default function EditorOptionsBar({
  activeTool,
  hasImage,
  transform,
  setTransform,
  pushHistory,
  showGrid,
  setShowGrid,
  showSafeMargins,
  setShowSafeMargins,
  bgType,
  bgId,
  bgColor,
  setBgType,
  setBgId,
  setBgColor,
  activeBgUrl,
  onTriggerBgUpload,
  uploadingBg,
  showBgAdjust,
  setShowBgAdjust,
  realism,
  setRealism,
  activeStudioLook,
  applyStudioLook,
  material,
  setMaterial,
  onSwitchTool,
  // Gemini AI Studio
  aiRendering = false,
  aiRenderActive = false,
  onAiStudioRender,
  onExitAiRender,
  // Mask brush / Free Cut options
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
  // Brand options
  branding,
  setBranding,
  onTriggerLogoUpload,
  uploadingLogo,
  onSaveBrandKit,
  savingBrandKit,
  // Hand / zoom
  zoom,
  onFitView,
  onResetAll,
}) {
  return (
    <div
      data-testid="editor-options-bar"
      className="hidden lg:flex h-11 shrink-0 border-b border-gray-200 bg-[#F8F9FB] px-3 items-center justify-between gap-3 overflow-x-auto text-xs"
    >
      {/* MOVE TOOL OPTIONS */}
      {activeTool === 'move' ? (
        <div className="flex items-center gap-2 min-w-max">
          <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted pr-1 border-r border-gray-200">
            Move (V)
          </span>
          <button
            type="button"
            disabled={!hasImage}
            onClick={() => {
              setTransform((p) => ({ ...p, x: 0, y: 0, scale: 0.85, rotate: 0 }));
              pushHistory();
            }}
            className="px-2 py-1 rounded-md bg-white border border-gray-200 hover:border-gray-400 text-[11px] font-medium disabled:opacity-40"
          >
            Center
          </button>
          <button
            type="button"
            disabled={!hasImage}
            onClick={() => {
              setTransform((p) => ({ ...p, x: 0, y: 0, scale: 0.88 }));
              pushHistory();
            }}
            className="px-2 py-1 rounded-md bg-white border border-gray-200 hover:border-gray-400 text-[11px] font-medium disabled:opacity-40"
          >
            Fit
          </button>
          <button
            type="button"
            disabled={!hasImage}
            onClick={() => {
              setTransform((p) => ({ ...p, x: 0, y: 0, scale: 1.04 }));
              pushHistory();
            }}
            className="px-2 py-1 rounded-md bg-white border border-gray-200 hover:border-gray-400 text-[11px] font-medium disabled:opacity-40"
          >
            Fill
          </button>
          <div className="h-4 w-px bg-gray-200" />
          <button
            type="button"
            disabled={!hasImage}
            data-testid="editor-flip-btn"
            onClick={() => {
              setTransform((p) => ({ ...p, flipX: !p.flipX }));
              pushHistory();
            }}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium disabled:opacity-40 ${
              transform.flipX
                ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                : 'bg-white text-text-primary border-gray-200 hover:border-gray-400'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" /> Flip
          </button>
          <div className="inline-flex items-center gap-1 bg-white border border-gray-200 rounded-md px-1.5 py-0.5">
            <button
              type="button"
              disabled={!hasImage}
              title="Rotate -15°"
              onClick={() => {
                setTransform((p) => ({ ...p, rotate: Math.max(-180, (p.rotate || 0) - 15) }));
                pushHistory();
              }}
              className="p-0.5 text-text-secondary hover:text-text-primary disabled:opacity-40"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            <span className="font-mono text-[11px] min-w-[30px] text-center">{transform.rotate || 0}°</span>
            <button
              type="button"
              disabled={!hasImage}
              title="Rotate +15°"
              onClick={() => {
                setTransform((p) => ({ ...p, rotate: Math.min(180, (p.rotate || 0) + 15) }));
                pushHistory();
              }}
              className="p-0.5 text-text-secondary hover:text-text-primary disabled:opacity-40"
            >
              <RotateCw className="w-3 h-3" />
            </button>
          </div>
          <div className="h-4 w-px bg-gray-200" />
          <button
            type="button"
            disabled={!hasImage}
            onClick={() => onSwitchTool?.('erase')}
            data-testid="quick-erase-extra-btn"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-600 hover:text-white text-[11px] font-semibold transition-colors disabled:opacity-40"
          >
            <Eraser className="w-3.5 h-3.5" /> Erase Extra
          </button>
          <button
            type="button"
            disabled={!hasImage}
            onClick={() => onSwitchTool?.('brush')}
            data-testid="quick-cut-window-btn"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-600 hover:text-white text-[11px] font-semibold transition-colors disabled:opacity-40"
          >
            <Scissors className="w-3.5 h-3.5" /> Cut Window
          </button>
          <div className="h-4 w-px bg-gray-200" />
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            title="Toggle alignment grid"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] ${
              showGrid
                ? 'bg-accent-soft border-accent/30 text-accent font-medium'
                : 'bg-white border-gray-200 text-text-secondary hover:text-text-primary'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" /> Grid
          </button>
          <button
            type="button"
            onClick={() => setShowSafeMargins((v) => !v)}
            title="Toggle safe margins"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] ${
              showSafeMargins
                ? 'bg-accent-soft border-accent/30 text-accent font-medium'
                : 'bg-white border-gray-200 text-text-secondary hover:text-text-primary'
            }`}
          >
            <Frame className="w-3.5 h-3.5" /> Guides
          </button>
          <button
            type="button"
            onClick={onResetAll}
            data-testid="editor-reset-btn"
            className="px-2 py-1 rounded-md text-[11px] text-text-secondary hover:text-text-primary hover:bg-gray-200/60"
          >
            Reset View
          </button>
        </div>
      ) : null}

      {/* BACKGROUND TOOL OPTIONS */}
      {activeTool === 'background' ? (
        <div className="flex items-center gap-2 min-w-max">
          <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted pr-1 border-r border-gray-200">
            Background (B)
          </span>
          <button
            type="button"
            data-testid="bg-transparent-btn"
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
          <label title="Custom solid color" className="w-6 h-6 rounded border border-gray-300 overflow-hidden cursor-pointer">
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
          <div className="h-4 w-px bg-gray-200" />
          <button
            type="button"
            disabled={uploadingBg}
            onClick={onTriggerBgUpload}
            data-testid="editor-upload-bg-btn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-gray-200 hover:border-gray-400 text-[11px] font-medium"
          >
            {uploadingBg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
            Upload Backdrop
          </button>
          {activeBgUrl ? (
            <button
              type="button"
              onClick={() => setShowBgAdjust((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] ${
                showBgAdjust
                  ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                  : 'bg-white border-gray-200 text-text-secondary hover:text-text-primary'
              }`}
            >
              <Sliders className="w-3 h-3" /> Fit / Pan BG
            </button>
          ) : null}
        </div>
      ) : null}

      {/* SHADOW TOOL OPTIONS */}
      {activeTool === 'shadow' ? (
        <div className="flex items-center gap-2 min-w-max">
          <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted pr-1 border-r border-gray-200">
            Shadow (S)
          </span>
          <div className="inline-flex items-center gap-1">
            {STUDIO_LOOK_PRESETS.map((look) => (
              <button
                key={look.id}
                type="button"
                onClick={() => applyStudioLook(look)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                  activeStudioLook === look.id
                    ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                    : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                }`}
              >
                {look.label}
              </button>
            ))}
          </div>
          <div className="h-4 w-px bg-gray-200" />
          <div className="inline-flex items-center gap-1">
            {SHADOW_PRESETS.map((sp) => (
              <button
                key={sp.id}
                type="button"
                data-testid={`shadow-preset-${sp.id}`}
                onClick={() => {
                  setRealism((p) => ({ ...p, shadowPreset: sp.id, ...sp.values }));
                  pushHistory();
                }}
                className={`px-2 py-1 rounded-md text-[11px] border ${
                  realism.shadowPreset === sp.id
                    ? 'bg-accent text-white border-accent font-medium'
                    : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* GLASS TOOL OPTIONS */}
      {activeTool === 'glass' ? (
        <div className="flex items-center gap-2.5 min-w-max">
          <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted pr-1 border-r border-gray-200">
            Glass (G)
          </span>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={material.glassEnabled !== false}
              onChange={(e) => {
                setMaterial((p) => ({ ...p, glassEnabled: e.target.checked }));
                pushHistory();
              }}
              className="accent-[#0284C7] w-3.5 h-3.5"
            />
            See-Through Windows
          </label>
          <div className="h-4 w-px bg-gray-200" />
          {GLASS_QUICK_PRESETS.map((gp) => {
            const active =
              material.glassEnabled !== false &&
              Number(material.frontGlassTint ?? 42) === gp.front &&
              Number(material.rearGlassTint ?? 58) === gp.rear;
            return (
              <button
                key={gp.id}
                type="button"
                onClick={() => {
                  setMaterial((p) => ({
                    ...p,
                    glassEnabled: true,
                    frontGlassTint: gp.front,
                    rearGlassTint: gp.rear,
                  }));
                  pushHistory();
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                  active
                    ? 'bg-[#0B0D12] text-white border-[#0B0D12]'
                    : 'bg-white text-text-secondary border-gray-200 hover:border-gray-400'
                }`}
              >
                {gp.label}
              </button>
            );
          })}
          <div className="h-4 w-px bg-gray-200" />
          <button
            type="button"
            disabled={!hasImage}
            onClick={() => {
              setMaskTarget('glass');
              setBrushMode('front');
              onSwitchTool('brush');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 text-[11px] font-semibold disabled:opacity-40"
          >
            <Brush className="w-3 h-3" /> Refine Glass on Canvas (M)
          </button>
        </div>
      ) : null}

      {/* FREE CUT & MASK BRUSH TOOL OPTIONS (ON-CANVAS) */}
      {activeTool === 'brush' ? (
        <div className="flex items-center gap-2 min-w-max w-full justify-between">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted pr-1 border-r border-gray-200">
              Free Cut (M)
            </span>

            {/* 3-Way Draw Tool: Free Cut (Lasso) | Point Cut (Polygon) | Brush */}
            <div className="inline-flex rounded-md border border-gray-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setDrawTool?.('lasso')}
                data-testid="mask-tool-lasso"
                title="Freehand Free Cut — draw around any window"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                  drawTool === 'lasso' ? 'bg-sky-600 text-white' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Scissors className="w-3 h-3" /> Free Cut
              </button>
              <button
                type="button"
                onClick={() => setDrawTool?.('polygon')}
                data-testid="mask-tool-polygon"
                title="Point-to-Point Cut — click window corners"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                  drawTool === 'polygon' ? 'bg-sky-600 text-white' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <PenTool className="w-3 h-3" /> Point Cut
              </button>
              <button
                type="button"
                onClick={() => setDrawTool?.('brush')}
                data-testid="mask-tool-brush"
                title="Soft circular brush"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                  drawTool === 'brush' ? 'bg-sky-600 text-white' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Brush className="w-3 h-3" /> Brush
              </button>
            </div>

            <div className="inline-flex rounded-md border border-gray-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => {
                  setMaskTarget('glass');
                  setBrushMode('front');
                }}
                data-testid="brush-target-glass"
                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                  maskTarget === 'glass' ? 'bg-sky-600 text-white' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Glass
              </button>
              <button
                type="button"
                onClick={() => {
                  setMaskTarget('cutout');
                  setBrushMode('erase');
                }}
                data-testid="brush-target-cutout"
                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                  maskTarget === 'cutout' ? 'bg-emerald-600 text-white' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Car Cutout
              </button>
            </div>

            {maskTarget === 'glass' ? (
              <>
                <button
                  type="button"
                  data-testid="mask-brush-front-glass"
                  onClick={() => setBrushMode('front')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border ${
                    brushMode === 'front'
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white text-text-secondary border-gray-200'
                  }`}
                >
                  Front
                </button>
                <button
                  type="button"
                  data-testid="mask-brush-rear-glass"
                  onClick={() => setBrushMode('rear')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border ${
                    brushMode === 'rear'
                      ? 'bg-fuchsia-600 text-white border-fuchsia-600'
                      : 'bg-white text-text-secondary border-gray-200'
                  }`}
                >
                  Rear
                </button>
              </>
            ) : (
              <button
                type="button"
                data-testid="mask-brush-restore"
                onClick={() => setBrushMode('restore')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border ${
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
              data-testid="mask-brush-erase"
              onClick={() => setBrushMode('erase')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border ${
                brushMode === 'erase'
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-white text-text-secondary border-gray-200'
              }`}
            >
              <Eraser className="w-3 h-3" /> {maskTarget === 'glass' ? 'Erase' : 'Remove'}
            </button>

            <div className="h-4 w-px bg-gray-200" />
            {drawTool === 'brush' ? (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-text-secondary">
                Size
                <input
                  type="range"
                  min={6}
                  max={140}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="w-16 accent-[#0284C7]"
                />
                <span className="font-mono text-text-primary w-6">{brushSize}</span>
              </label>
            ) : null}
            <label className="inline-flex items-center gap-1.5 text-[11px] text-text-secondary">
              Feather
              <input
                type="range"
                min={0}
                max={100}
                value={brushSoftness}
                onChange={(e) => setBrushSoftness(Number(e.target.value))}
                className="w-14 accent-[#0284C7]"
              />
              <span className="font-mono text-text-primary w-7">{brushSoftness}%</span>
            </label>
            <button
              type="button"
              onClick={() =>
                setBrushViewMode((v) => (v === 'overlay' ? 'clean' : v === 'clean' ? 'ghost' : 'overlay'))
              }
              title="Toggle Overlay / Clean Live Preview / Original Ghost"
              className={`px-2 py-1 rounded-md text-[11px] border ${
                brushViewMode === 'clean'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : brushViewMode === 'ghost'
                    ? 'bg-accent text-white border-accent'
                    : 'bg-white text-text-secondary border-gray-200'
              }`}
            >
              {brushViewMode === 'clean' ? 'Live BG' : brushViewMode === 'ghost' ? 'Ghost' : 'Overlay'}
            </button>
          </div>

          <div className="sticky right-0 flex items-center gap-1.5 shrink-0 bg-white/95 backdrop-blur-sm pl-2.5 shadow-[-10px_0_12px_rgba(255,255,255,0.95)]">
            {maskTarget === 'glass' ? (
              <button
                type="button"
                onClick={onBrushClearAll}
                data-testid="mask-clear-all-btn"
                title="Clear entire glass mask so you can Free Cut fresh"
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-gray-200 text-[11px] text-red-600 hover:bg-red-50"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            ) : null}
            <button
              type="button"
              disabled={!brushHistory?.canUndo}
              onClick={onBrushUndo}
              title="Undo"
              className="p-1 rounded bg-white border border-gray-200 disabled:opacity-35"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!brushHistory?.canRedo}
              onClick={onBrushRedo}
              title="Redo"
              className="p-1 rounded bg-white border border-gray-200 disabled:opacity-35"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!brushDirty}
              onClick={onBrushReset}
              className="px-2 py-1 rounded bg-white border border-gray-200 text-[11px] text-text-secondary disabled:opacity-35"
            >
              Reset
            </button>
            <button
              type="button"
              disabled={brushSaving}
              onClick={onBrushSave}
              data-testid="mask-save-btn"
              className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-500 disabled:opacity-40"
            >
              {brushSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
              Done &amp; Save
            </button>
          </div>
        </div>
      ) : null}

      {/* BRAND TOOL OPTIONS */}
      {activeTool === 'brand' ? (
        <div className="flex items-center gap-2.5 min-w-max">
          <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted pr-1 border-r border-gray-200">
            Brand (T)
          </span>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(branding.enabled)}
              onChange={(e) => {
                setBranding((p) => ({ ...p, enabled: e.target.checked }));
                pushHistory();
              }}
              className="accent-[#0284C7] w-3.5 h-3.5"
            />
            Show Branding
          </label>
          <button
            type="button"
            disabled={uploadingLogo}
            onClick={onTriggerLogoUpload}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-gray-200 hover:border-gray-400 text-[11px] font-medium"
          >
            <Upload className="w-3 h-3" /> {uploadingLogo ? 'Uploading...' : branding.logoUrl ? 'Change Logo' : 'Upload Logo'}
          </button>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-text-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(branding.bannerEnabled)}
              onChange={(e) =>
                setBranding((p) => ({ ...p, enabled: true, bannerEnabled: e.target.checked }))
              }
              className="accent-[#0284C7] w-3.5 h-3.5"
            />
            Footer Bar
          </label>
          <button
            type="button"
            disabled={savingBrandKit}
            onClick={onSaveBrandKit}
            className="px-2.5 py-1 rounded-md bg-white border border-gray-200 hover:border-gray-400 text-[11px] font-medium"
          >
            {savingBrandKit ? 'Saving...' : 'Save Brand Kit'}
          </button>
        </div>
      ) : null}

      {/* HAND / PAN TOOL OPTIONS */}
      {activeTool === 'hand' ? (
        <div className="flex items-center gap-2.5 min-w-max">
          <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted pr-1 border-r border-gray-200">
            Hand / Pan (H)
          </span>
          <button
            type="button"
            onClick={onFitView}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-gray-200 hover:border-gray-400 text-[11px] font-medium"
          >
            <Maximize2 className="w-3 h-3" /> Fit Canvas ({Math.round(zoom * 100)}%)
          </button>
          <span className="text-[11px] text-text-muted">
            Drag to pan · Scroll wheel to zoom · Hold <kbd className="px-1 py-0.5 rounded bg-white border border-gray-200 font-mono text-[10px]">Space</kbd> from any tool to pan · Hold <kbd className="px-1 py-0.5 rounded bg-white border border-gray-200 font-mono text-[10px]">P</kbd> to peek original
          </span>
        </div>
      ) : null}

      {/* Quick AI Studio (Gemini) + 1-Click Local Studio buttons on right end */}
      {activeTool !== 'brush' && hasImage ? (
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          {aiRenderActive ? (
            <button
              type="button"
              onClick={onExitAiRender}
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-white text-text-secondary border border-gray-200 hover:border-gray-400"
            >
              Edit Layers
            </button>
          ) : null}
          <button
            type="button"
            disabled={aiRendering}
            onClick={() => onAiStudioRender?.('ai-shadow-reflection')}
            data-testid="ai-shadow-refl-btn"
            title="AI Real Shadow & Reflection (~9s) — paints photorealistic dealership shadow & glossy concrete/turntable reflection right under your EXACT car size & position"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-semibold bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-sm hover:from-sky-500 hover:to-indigo-500 transition-all disabled:opacity-55"
          >
            {aiRendering ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Sparkles className="w-3 h-3" />
            )}
            {aiRendering ? 'Generating (~9s)...' : aiRenderActive ? 'Re-gen AI Reflection' : 'AI Shadow & Reflection'}
          </button>
          <button
            type="button"
            onClick={() => applyStudioLook(STUDIO_LOOK_PRESETS[0], true)}
            title="Apply Local Kia Lallier Showroom + Ground Shadow in 1 click"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-accent-soft text-accent border border-accent/25 hover:bg-accent hover:text-white transition-colors"
          >
            1-Click Local
          </button>
        </div>
      ) : null}
    </div>
  );
}
