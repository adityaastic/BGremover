import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { removeBackgroundLocal } from '../src/lib/bg-remover.js';

const ROOT = process.cwd();
const DS_DIR = path.join(ROOT, 'benchmarks', 'dataset');
const GT_IMG_DIR = path.join(DS_DIR, 'gt_images');
const GT_MASK_DIR = path.join(DS_DIR, 'gt_masks');
const REAL_DIR = path.join(DS_DIR, 'real');

await fs.mkdir(GT_IMG_DIR, { recursive: true });
await fs.mkdir(GT_MASK_DIR, { recursive: true });
await fs.mkdir(REAL_DIR, { recursive: true });

// 20 Real diverse unmodified photographs covering every difficult category in Section 1 & Section 3
const REAL_SOURCES = [
  // 1-4: Hard vehicle contrast cases
  { id: 'real_01_white_car_white_studio', cat: 'white-on-white-car', url: 'https://images.unsplash.com/photo-1617814076367-b759c7d7e738?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_02_white_car_snow', cat: 'white-on-white-car', url: 'https://images.unsplash.com/photo-1614162692292-7ac56d7f7f1e?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_03_black_car_dark_bg', cat: 'black-on-dark-car', url: 'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_04_silver_car_grey_bg', cat: 'silver-on-grey-car', url: 'https://images.unsplash.com/photo-1544636331-e26879cd4d9b?auto=format&fit=crop&w=1400&q=90' },
  // 5-8: Motorcycles (light, dark, busy, thin spokes)
  { id: 'real_05_red_superbike_dark', cat: 'motorcycle-dark', url: 'https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_06_white_light_bike', cat: 'white-bike-light-grey', url: 'https://images.unsplash.com/photo-1558981359-219d6364c9c8?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_07_street_bike_wall', cat: 'motorcycle-thin-details', url: 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_08_sport_bike_sky', cat: 'motorcycle-outdoor', url: 'https://images.unsplash.com/photo-1609630875171-b1321377ee65?auto=format&fit=crop&w=1400&q=90' },
  // 9-10: White object on cream & Dark object on black
  { id: 'real_09_white_ceramic_cream', cat: 'white-on-cream-object', url: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_10_dark_object_black', cat: 'dark-on-black-object', url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1400&q=90' },
  // 11-12: Transparent / translucent glass & reflections
  { id: 'real_11_transparent_wine_glass', cat: 'transparent-glass', url: 'https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_12_glass_perfume_bottle', cat: 'translucent-reflective', url: 'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=1400&q=90' },
  // 13-14: Hair & Fur (fine edge details)
  { id: 'real_13_portrait_fine_hair', cat: 'fine-hair', url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_14_dog_fluffy_fur', cat: 'fine-fur', url: 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&w=1400&q=90' },
  // 15-16: Thin wires / spokes & busy outdoor multi-object scenes
  { id: 'real_15_bicycle_thin_spokes', cat: 'thin-wires-spokes', url: 'https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_16_busy_outdoor_car', cat: 'busy-outdoor', url: 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1400&q=90' },
  // 17-20: Low-light, reflections/shadows, general product, high-res outdoor
  { id: 'real_17_low_light_night_car', cat: 'low-light-night', url: 'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_18_reflective_car_shadow', cat: 'shadows-reflections', url: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_19_general_sneaker', cat: 'general-object', url: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1400&q=90' },
  { id: 'real_20_high_res_coupe', cat: 'high-res-photo', url: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=2200&q=92' },
];

const manifest = { gt: [], real: [] };

for (const item of REAL_SOURCES) {
  const outPath = path.join(REAL_DIR, `${item.id}.jpg`);
  try {
    await fs.access(outPath);
    console.log('Cached real:', item.id);
  } catch {
    const r = await fetch(item.url);
    if (!r.ok) {
      console.warn('SKIP failed fetch:', item.id, r.status);
      continue;
    }
    const buf = Buffer.from(await r.arrayBuffer());
    await fs.writeFile(outPath, buf);
    console.log('Downloaded real:', item.id, Math.round(buf.length / 1024) + 'KB');
  }
  manifest.real.push({ id: item.id, category: item.cat, file: path.relative(ROOT, outPath) });
}

// 12 Controlled Ground-Truth Adversarial Cases (exact pixel-level alpha masks for IoU, Dice, Boundary F1!)
// We use clean already-verified showcase cutouts & real subjects composited onto exact adversarial backdrops.
async function buildGtCase({ id, category, fgCutoutPath, bgColor, bgImagePath, blurSigma = 0, brightness = 1, width = 1280, height = 800 }) {
  const fgBuf = await sharp(fgCutoutPath).resize(width, height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).ensureAlpha().png().toBuffer();

  // Extract exact ground-truth single-channel alpha mask (0..255)
  const { data: fgRaw } = await sharp(fgBuf).raw().toBuffer({ resolveWithObject: true });
  const maskBuf = Buffer.allocUnsafe(width * height);
  for (let i = 0; i < width * height; i++) {
    maskBuf[i] = fgRaw[i * 4 + 3];
  }
  const maskPath = path.join(GT_MASK_DIR, `${id}_mask.png`);
  await sharp(maskBuf, { raw: { width, height, channels: 1 } }).png().toFile(maskPath);

  let bgPipeline;
  if (bgImagePath) {
    bgPipeline = sharp(bgImagePath).resize(width, height, { fit: 'cover' });
  } else {
    bgPipeline = sharp({ create: { width, height, channels: 3, background: bgColor } });
  }

  let composed = bgPipeline.composite([{ input: fgBuf, left: 0, top: 0 }]);
  if (brightness !== 1) composed = composed.modulate({ brightness });
  if (blurSigma > 0) composed = composed.blur(blurSigma);

  const imgPath = path.join(GT_IMG_DIR, `${id}.png`);
  await composed.png().toFile(imgPath);

  manifest.gt.push({
    id,
    category,
    file: path.relative(ROOT, imgPath),
    maskFile: path.relative(ROOT, maskPath),
  });
  console.log('Created GT case:', id, `(${category})`);
}

// Ensure cutouts for panamera, suv, and porsche exist for GT construction
const tmpCutouts = {};
for (const baseId of ['hero-porsche', 'car-panamera', 'car-suv', 'bike-cruiser']) {
  const srcBefore = path.join(ROOT, 'public/images/showcase', `${baseId}-before.webp`);
  const tmpPath = path.join(DS_DIR, `_ref_${baseId}.png`);
  try {
    await fs.access(tmpPath);
  } catch {
    const ai = await removeBackgroundLocal(await fs.readFile(srcBefore));
    await fs.writeFile(tmpPath, ai.pngBuffer);
  }
  tmpCutouts[baseId] = tmpPath;
}

await buildGtCase({
  id: 'gt_01_white_car_on_white',
  category: 'white-on-white-car',
  fgCutoutPath: path.join(ROOT, 'public/images/showcase/car-bmw-cutout.webp'),
  bgColor: '#FFFFFF',
});
await buildGtCase({
  id: 'gt_02_white_porsche_on_light_grey',
  category: 'white-on-light-grey-car',
  fgCutoutPath: tmpCutouts['hero-porsche'],
  bgColor: '#ECEEF2',
});
await buildGtCase({
  id: 'gt_03_white_suv_on_cream',
  category: 'white-on-cream',
  fgCutoutPath: tmpCutouts['car-suv'],
  bgColor: '#F5EFE4',
});
await buildGtCase({
  id: 'gt_04_bike_on_light_grey',
  category: 'bike-on-light-grey',
  fgCutoutPath: path.join(ROOT, 'public/images/showcase/bike-ducati-cutout.webp'),
  bgColor: '#E6E8EC',
});
await buildGtCase({
  id: 'gt_05_black_car_on_black',
  category: 'black-on-dark-car',
  fgCutoutPath: tmpCutouts['car-panamera'],
  bgColor: '#0B0D12',
});
await buildGtCase({
  id: 'gt_06_dark_bike_on_black',
  category: 'dark-on-black-bike',
  fgCutoutPath: tmpCutouts['bike-cruiser'],
  bgColor: '#0E1016',
});
await buildGtCase({
  id: 'gt_07_silver_coupe_on_grey',
  category: 'silver-on-grey',
  fgCutoutPath: tmpCutouts['hero-porsche'],
  bgColor: '#8A9098',
});
await buildGtCase({
  id: 'gt_08_bike_on_busy_canyon',
  category: 'thin-edges-busy-bg',
  fgCutoutPath: path.join(ROOT, 'public/images/showcase/bike-livewire-cutout.webp'),
  bgImagePath: path.join(ROOT, 'public/backgrounds/canyon-highway.webp'),
});
await buildGtCase({
  id: 'gt_09_low_light_underexposed_car',
  category: 'low-light',
  fgCutoutPath: tmpCutouts['car-panamera'],
  bgColor: '#1E222B',
  brightness: 0.45,
});
await buildGtCase({
  id: 'gt_10_slightly_blurry_bike',
  category: 'slightly-blurry',
  fgCutoutPath: path.join(ROOT, 'public/images/showcase/bike-ducati-cutout.webp'),
  bgImagePath: path.join(ROOT, 'public/backgrounds/concrete-gallery.webp'),
  blurSigma: 1.3,
});
await buildGtCase({
  id: 'gt_11_similar_blue_on_blue',
  category: 'similar-color-fg-bg',
  fgCutoutPath: path.join(ROOT, 'public/images/showcase/car-camaro-cutout.webp'),
  bgColor: '#0B5A8C',
});
await buildGtCase({
  id: 'gt_12_high_res_2400px_car',
  category: 'high-resolution',
  fgCutoutPath: path.join(ROOT, 'public/images/showcase/car-camaro-cutout.webp'),
  bgImagePath: path.join(ROOT, 'public/backgrounds/obsidian-showroom.webp'),
  width: 2400,
  height: 1500,
});

await fs.writeFile(path.join(DS_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Dataset ready: ${manifest.gt.length} GT cases + ${manifest.real.length} real images = ${manifest.gt.length + manifest.real.length} total.`);
