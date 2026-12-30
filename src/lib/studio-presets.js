/**
 * Plain-English Commercial Studio Presets
 * Shared across Editor, Bulk Batch Studio, and Export Engine.
 */

export const SHADOW_PRESETS = [
  {
    id: 'none',
    label: 'None',
    values: { shadowIntensity: 0, shadowBlur: 0, shadowSize: 100, shadowDistance: 0, shadowDirection: 0 },
  },
  {
    id: 'soft',
    label: 'Soft',
    values: { shadowIntensity: 48, shadowBlur: 18, shadowSize: 104, shadowDistance: 4, shadowDirection: 0 },
  },
  {
    id: 'natural',
    label: 'Natural',
    values: { shadowIntensity: 82, shadowBlur: 12, shadowSize: 100, shadowDistance: 1, shadowDirection: 0 },
  },
  {
    id: 'strong',
    label: 'Strong',
    values: { shadowIntensity: 94, shadowBlur: 9, shadowSize: 98, shadowDistance: 1, shadowDirection: 0 },
  },
  {
    id: 'studio',
    label: 'Showroom',
    values: { shadowIntensity: 86, shadowBlur: 12, shadowSize: 103, shadowDistance: 1, shadowDirection: 0 },
  },
];

export const REFLECTION_PRESETS = [
  {
    id: 'none',
    label: 'None',
    values: { reflectionIntensity: 0, reflectionBlur: 3, reflectionFade: 70, reflectionOffset: 0, colorReflectionIntensity: 0, lightReflectionIntensity: 0 },
  },
  {
    id: 'subtle',
    label: 'Subtle',
    values: { reflectionIntensity: 36, reflectionBlur: 2.5, reflectionFade: 66, reflectionOffset: 0, colorReflectionIntensity: 55, lightReflectionIntensity: 62 },
  },
  {
    id: 'medium',
    label: 'Showroom',
    values: { reflectionIntensity: 52, reflectionBlur: 2.0, reflectionFade: 58, reflectionOffset: 0, colorReflectionIntensity: 78, lightReflectionIntensity: 75 },
  },
  {
    id: 'glossy',
    label: 'Glossy',
    values: { reflectionIntensity: 74, reflectionBlur: 1.6, reflectionFade: 50, reflectionOffset: 0, colorReflectionIntensity: 92, lightReflectionIntensity: 90 },
  },
];

export const STUDIO_LOOK_PRESETS = [
  {
    id: 'dealership-ground',
    label: 'Showroom Ground',
    tag: 'Target',
    desc: 'Tight tyre contact + deep under-chassis + soft ambient shadow, zero floor mirror',
    values: {
      shadowPreset: 'studio',
      shadowIntensity: 88,
      shadowBlur: 16,
      shadowSize: 100,
      shadowDistance: 1,
      shadowDirection: 0,
      reflectionPreset: 'none',
      reflectionIntensity: 0,
      reflectionBlur: 2,
      reflectionFade: 60,
      reflectionOffset: 0,
      colorReflectionIntensity: 0,
      lightReflectionIntensity: 0,
      matchLighting: false,
    },
  },
  {
    id: 'soft-concrete',
    label: 'Soft Matte',
    tag: 'Soft',
    desc: 'Softer feathered ambient ground shadow on matte concrete, zero reflection',
    values: {
      shadowPreset: 'soft',
      shadowIntensity: 74,
      shadowBlur: 20,
      shadowSize: 104,
      shadowDistance: 1,
      shadowDirection: 0,
      reflectionPreset: 'none',
      reflectionIntensity: 0,
      reflectionBlur: 2.8,
      reflectionFade: 68,
      reflectionOffset: 0,
      colorReflectionIntensity: 0,
      lightReflectionIntensity: 0,
      matchLighting: false,
    },
  },
  {
    id: 'lallier-showroom',
    label: 'Glossy Epoxy',
    tag: 'Gloss',
    desc: 'Optional glossy floor reflection + LED beams on shiny concrete',
    values: {
      shadowPreset: 'natural',
      shadowIntensity: 86,
      shadowBlur: 13,
      shadowSize: 100,
      shadowDistance: 1,
      shadowDirection: 0,
      reflectionPreset: 'medium',
      reflectionIntensity: 44,
      reflectionBlur: 2,
      reflectionFade: 58,
      reflectionOffset: 0,
      colorReflectionIntensity: 55,
      lightReflectionIntensity: 55,
      matchLighting: false,
    },
  },
  {
    id: 'dark-luxury',
    label: 'Dark Studio',
    tag: 'Deep',
    desc: 'Stronger contact & underbody shadow for dark studio backdrops',
    values: {
      shadowPreset: 'strong',
      shadowIntensity: 96,
      shadowBlur: 12,
      shadowSize: 103,
      shadowDistance: 1,
      shadowDirection: 0,
      reflectionPreset: 'none',
      reflectionIntensity: 0,
      reflectionBlur: 2,
      reflectionFade: 60,
      reflectionOffset: 0,
      colorReflectionIntensity: 0,
      lightReflectionIntensity: 0,
      matchLighting: false,
    },
  },
];

export const PLACEMENT_PRESETS = [
  {
    id: 'ecommerce',
    label: 'Standard E-commerce',
    desc: 'Balanced product margin on studio floor',
    transform: { x: 0, y: 0, scale: 0.85, rotate: 0 },
  },
  {
    id: 'centered',
    label: 'Centered Product',
    desc: 'Dead-center framing for square catalogs',
    transform: { x: 0, y: -0.04, scale: 0.82, rotate: 0 },
  },
  {
    id: 'large',
    label: 'Large Product',
    desc: 'Hero close-up filling the canvas',
    transform: { x: 0, y: 0.02, scale: 1.0, rotate: 0 },
  },
  {
    id: 'small',
    label: 'Small Product',
    desc: 'Extra breathing room around the subject',
    transform: { x: 0, y: 0, scale: 0.68, rotate: 0 },
  },
  {
    id: 'bottom',
    label: 'Bottom Aligned',
    desc: 'Grounded lower for tall showroom walls',
    transform: { x: 0, y: 0.1, scale: 0.84, rotate: 0 },
  },
];

export const SOLID_BACKGROUNDS = [
  { id: 'solid-white', name: 'Pure White', category: 'White Studio', color: '#FFFFFF' },
  { id: 'solid-light-grey', name: 'Soft Studio Grey', category: 'Grey Studio', color: '#F1F3F6' },
  { id: 'solid-mid-grey', name: 'Neutral Grey', category: 'Grey Studio', color: '#D7DCE2' },
  { id: 'solid-warm-cream', name: 'Warm Cream', category: 'White Studio', color: '#F6F2EA' },
  { id: 'solid-slate', name: 'Deep Slate', category: 'Dark Studio', color: '#1E242E' },
  { id: 'solid-obsidian', name: 'Jet Black', category: 'Dark Studio', color: '#0B0D12' },
];

export const EXPORT_SIZE_PRESETS = [
  { id: 'original', label: 'Original Size', width: 0, height: 0, desc: 'Keep full resolution' },
  { id: 'web-900', label: 'Website Product — 900 × 900', width: 900, height: 900, desc: 'Fast web listings' },
  { id: 'hq-1200', label: 'High Quality — 1200 × 1200', width: 1200, height: 1200, desc: 'Marketplace HD' },
  { id: 'premium-1500', label: 'Premium — 1500 × 1500', width: 1500, height: 1500, desc: 'Zoom-ready print/web' },
  { id: 'custom', label: 'Custom Size', width: 1600, height: 1000, desc: 'Choose exact pixels' },
];

export const DEFAULT_REALISM = {
  shadowPreset: 'studio',
  shadowIntensity: 88,
  shadowBlur: 16,
  shadowSize: 100,
  shadowDistance: 1,
  shadowDirection: 0,
  reflectionPreset: 'none',
  reflectionIntensity: 0,
  reflectionBlur: 2,
  reflectionFade: 60,
  reflectionOffset: 0,
  colorReflectionIntensity: 0,
  lightReflectionIntensity: 0,
  matchLighting: false,
};

export const DEFAULT_MATERIAL = {
  mode: 'opaque', // 'opaque' | 'glass' | 'chrome'
  glassEnabled: true, // Automatic see-through car glass compositing (uses dedicated glassMaskUrl)
  frontGlassTint: 24, // 0..90% natural cool automotive tint on windshield & front side windows
  rearGlassTint: 54, // 0..94% sleek factory privacy tint on rear side windows, quarter glass & rear window
  glassGlarePreserve: 45, // 0..100% crisp natural glass glare retention
  glassMaskUrl: '', // Separate non-destructive 2-zone glass mask PNG (R=front, G=rear)
  transparencyStrength: 35, // 0..85 (legacy Glass mode)
  backgroundVisibility: 45, // 0..90 (legacy Glass mode)
  reflectionStrength: 40, // 0..100 (Chrome mode)
  backgroundBlending: 25, // 0..70 (Chrome mode)
  preserveOriginalReflections: true, // Chrome mode
  edgeFeather: 0, // 0..6 px
  maskShift: 0, // -3..3 px (contract/expand)
  haloRemoval: 35, // 0..100
  materialMaskUrl: '', // optional non-destructive painted transparency/reflection mask
};

export const DEFAULT_BG_TRANSFORM = {
  x: 0,
  y: 0,
  scale: 1,
};

export function getSolidBackgroundById(id) {
  return SOLID_BACKGROUNDS.find((s) => s.id === id) || null;
}

export function estimateExportBytes({ width = 1200, height = 900, format = 'jpeg', qualityPct = 90, isTransparent = false }) {
  const px = Math.max(10000, width * height);
  if (format === 'png' || isTransparent) {
    return Math.round(px * (isTransparent ? 0.52 : 0.72));
  }
  const qFactor = Math.max(0.18, Math.min(1.0, (qualityPct / 100) * 0.85));
  if (format === 'webp') {
    return Math.round(px * 0.16 * qFactor);
  }
  return Math.round(px * 0.24 * qFactor);
}
