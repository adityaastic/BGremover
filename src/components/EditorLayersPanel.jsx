'use client';

import { Eye, EyeOff, BadgeCheck, Car, Sparkles, Sun, Image as ImageIcon, Layers } from 'lucide-react';

const FIXED_LAYERS = [
  { id: 'branding', label: 'Branding', icon: BadgeCheck },
  { id: 'car', label: 'Car', icon: Car },
  { id: 'reflection', label: 'Reflection', icon: Sparkles },
  { id: 'shadow', label: 'Shadow', icon: Sun },
  { id: 'background', label: 'Background', icon: ImageIcon },
];

/**
 * Fixed-order Photoshop-style Layers Panel (NO reordering allowed).
 * Layers: Branding -> Car -> Reflection -> Shadow -> Background.
 * Supports Show/Hide visibility toggle + click-to-select layer.
 */
export default function EditorLayersPanel({
  selectedLayer,
  layerVisibility,
  layerMeta = {},
  onSelectLayer,
  onToggleVisibility,
}) {
  return (
    <div className="border-t border-gray-200 bg-bg-subtle flex flex-col shrink-0" data-testid="editor-layers-panel">
      <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between bg-white">
        <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-text-primary inline-flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-accent" /> Layers
        </span>
        <span className="text-[10px] font-mono text-text-muted">Fixed order</span>
      </div>

      <div className="p-1.5 space-y-0.5">
        {FIXED_LAYERS.map((layer) => {
          const Icon = layer.icon;
          const isVisible = layerVisibility?.[layer.id] !== false;
          const isSelected = selectedLayer === layer.id;
          const sub = layerMeta?.[layer.id] || '';

          return (
            <div
              key={layer.id}
              data-testid={`layer-row-${layer.id}`}
              onClick={() => onSelectLayer(layer.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectLayer(layer.id);
                }
              }}
              className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition-colors select-none ${
                isSelected
                  ? 'bg-[#0B0D12] text-white'
                  : 'bg-white/70 hover:bg-white text-text-primary border border-transparent hover:border-gray-200'
              } ${!isVisible ? 'opacity-55' : ''}`}
            >
              <button
                type="button"
                aria-label={`${isVisible ? 'Hide' : 'Show'} ${layer.label} layer`}
                title={isVisible ? `Hide ${layer.label}` : `Show ${layer.label}`}
                data-testid={`layer-toggle-${layer.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleVisibility(layer.id);
                }}
                className={`p-1 rounded transition-colors ${
                  isSelected
                    ? 'hover:bg-white/15 text-white/90'
                    : 'hover:bg-gray-100 text-text-secondary'
                }`}
              >
                {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>

              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${
                  isSelected ? 'text-sky-300' : 'text-text-secondary'
                }`}
              />

              <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                <span className="text-xs font-medium truncate">{layer.label}</span>
                {sub ? (
                  <span
                    className={`text-[10px] font-mono truncate max-w-[105px] ${
                      isSelected ? 'text-white/70' : 'text-text-muted'
                    }`}
                  >
                    {sub}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
