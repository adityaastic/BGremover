export const BUILTIN_BACKGROUNDS = [
  {
    id: 'white-cyclorama',
    name: 'Pure White Studio',
    category: 'Studio',
    url: '/backgrounds/white-cyclorama.webp',
    previewColor: '#F3F5F8',
  },
  {
    id: 'obsidian-showroom',
    name: 'Obsidian Showroom',
    category: 'Studio',
    url: '/backgrounds/obsidian-showroom.webp',
    previewColor: '#12161F',
  },
  {
    id: 'concrete-gallery',
    name: 'Concrete Gallery',
    category: 'Architectural',
    url: '/backgrounds/concrete-gallery.webp',
    previewColor: '#8B919A',
  },
  {
    id: 'titanium-spotlight',
    name: 'Titanium Spotlight',
    category: 'Studio',
    url: '/backgrounds/titanium-spotlight.webp',
    previewColor: '#1F2530',
  },
  {
    id: 'warm-loft',
    name: 'Warm Showroom Loft',
    category: 'Architectural',
    url: '/backgrounds/warm-loft.webp',
    previewColor: '#DFD9CF',
  },
  {
    id: 'canyon-highway',
    name: 'Canyon Sunset Highway',
    category: 'Outdoor',
    url: '/backgrounds/canyon-highway.webp',
    previewColor: '#6E473B',
  },
];

export function getBuiltinBackgroundById(id) {
  return BUILTIN_BACKGROUNDS.find((bg) => bg.id === id) || null;
}
