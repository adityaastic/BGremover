export const BUILTIN_BACKGROUNDS = [
  {
    id: 'obsidian-showroom',
    name: 'Obsidian Showroom',
    category: 'Studio',
    url: '/backgrounds/obsidian-showroom.png',
    previewColor: '#12161F',
  },
  {
    id: 'white-cyclorama',
    name: 'Pure White Studio',
    category: 'Studio',
    url: '/backgrounds/white-cyclorama.png',
    previewColor: '#F3F5F8',
  },
  {
    id: 'concrete-gallery',
    name: 'Concrete Gallery',
    category: 'Architectural',
    url: '/backgrounds/concrete-gallery.png',
    previewColor: '#5B616A',
  },
  {
    id: 'titanium-spotlight',
    name: 'Titanium Spotlight',
    category: 'Studio',
    url: '/backgrounds/titanium-spotlight.png',
    previewColor: '#1F2530',
  },
  {
    id: 'warm-loft',
    name: 'Warm Showroom Loft',
    category: 'Architectural',
    url: '/backgrounds/warm-loft.png',
    previewColor: '#CFC7BC',
  },
  {
    id: 'twilight-paddock',
    name: 'Twilight Paddock',
    category: 'Outdoor',
    url: '/backgrounds/twilight-paddock.png',
    previewColor: '#252B3B',
  },
];

export function getBuiltinBackgroundById(id) {
  return BUILTIN_BACKGROUNDS.find((bg) => bg.id === id) || null;
}
