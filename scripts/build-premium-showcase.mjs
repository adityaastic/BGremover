import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { removeBackgroundLocal } from '../src/lib/bg-remover.js';

const ROOT = process.cwd();
const CAND_DIR = 'C:/Users/Administrator/.gemini/antigravity/brain/866473cf-33d1-44fa-889c-275eca6204ca/scratch/candidates';
const BG_DIR = path.join(ROOT, 'public', 'backgrounds');
const SHOW_DIR = path.join(ROOT, 'public', 'images', 'showcase');
const AUTOCUT_DIR = path.join(ROOT, 'public', 'images', 'autocut');

await fs.mkdir(BG_DIR, { recursive: true });
await fs.mkdir(SHOW_DIR, { recursive: true });
await fs.mkdir(AUTOCUT_DIR, { recursive: true });

// 1. Create 6 crisp, realistic 1600x900 WebP automotive backgrounds
const studioBgs = [
  {
    id: 'white-cyclorama',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <linearGradient id="wbg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#F6F7F9"/>
          <stop offset="56%" stop-color="#EBEEF2"/>
          <stop offset="68%" stop-color="#E1E5EB"/>
          <stop offset="100%" stop-color="#F5F7FA"/>
        </linearGradient>
        <radialGradient id="topSoft" cx="50%" cy="12%" r="62%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="#E5E9F0" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="floorLight" cx="50%" cy="76%" r="55%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.9"/>
          <stop offset="100%" stop-color="#D8DDE6" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#wbg)"/>
      <rect width="1600" height="900" fill="url(#topSoft)"/>
      <rect y="500" width="1600" height="400" fill="url(#floorLight)"/>
      <rect x="360" y="28" width="880" height="16" rx="8" fill="#FFFFFF" opacity="0.98"/>
    </svg>`,
  },
  {
    id: 'obsidian-showroom',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <linearGradient id="owall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0A0D13"/>
          <stop offset="58%" stop-color="#171C26"/>
          <stop offset="100%" stop-color="#0B0E14"/>
        </linearGradient>
        <radialGradient id="oled" cx="50%" cy="16%" r="55%">
          <stop offset="0%" stop-color="#E2ECFF" stop-opacity="0.24"/>
          <stop offset="58%" stop-color="#7689A8" stop-opacity="0.06"/>
          <stop offset="100%" stop-color="#0A0D13" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="ofloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1C222E"/>
          <stop offset="32%" stop-color="#12161F"/>
          <stop offset="100%" stop-color="#080A0F"/>
        </linearGradient>
        <radialGradient id="oflGlow" cx="50%" cy="72%" r="48%">
          <stop offset="0%" stop-color="#A8BDD8" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#080A0F" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#owall)"/>
      <rect width="1600" height="585" fill="url(#oled)"/>
      <rect x="300" y="64" width="1000" height="10" rx="5" fill="#F0F6FF" opacity="0.88"/>
      <rect x="260" y="56" width="1080" height="26" rx="13" fill="#B8D4F8" opacity="0.18"/>
      <g stroke="#FFFFFF" stroke-opacity="0.055" stroke-width="1.5">
        <line x1="320" y1="0" x2="320" y2="585"/>
        <line x1="640" y1="0" x2="640" y2="585"/>
        <line x1="960" y1="0" x2="960" y2="585"/>
        <line x1="1280" y1="0" x2="1280" y2="585"/>
        <line x1="0" y1="585" x2="1600" y2="585" stroke-opacity="0.16"/>
      </g>
      <rect y="585" width="1600" height="315" fill="url(#ofloor)"/>
      <rect y="585" width="1600" height="315" fill="url(#oflGlow)"/>
      <g stroke="#FFFFFF" stroke-opacity="0.05" stroke-width="1">
        <line x1="480" y1="585" x2="100" y2="900"/>
        <line x1="1120" y1="585" x2="1500" y2="900"/>
        <line x1="800" y1="585" x2="800" y2="900"/>
      </g>
    </svg>`,
  },
  {
    id: 'concrete-gallery',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <linearGradient id="cwall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#8B919A"/>
          <stop offset="58%" stop-color="#A6ACB5"/>
          <stop offset="100%" stop-color="#7B818A"/>
        </linearGradient>
        <linearGradient id="cfloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#747A82"/>
          <stop offset="40%" stop-color="#5D636B"/>
          <stop offset="100%" stop-color="#484E56"/>
        </linearGradient>
        <radialGradient id="csky" cx="50%" cy="14%" r="60%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.42"/>
          <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1600" height="580" fill="url(#cwall)"/>
      <rect width="1600" height="580" fill="url(#csky)"/>
      <g stroke="#2F343B" stroke-opacity="0.16" stroke-width="2">
        <line x1="0" y1="190" x2="1600" y2="190"/>
        <line x1="0" y1="385" x2="1600" y2="385"/>
        <line x1="320" y1="0" x2="320" y2="580"/>
        <line x1="640" y1="0" x2="640" y2="580"/>
        <line x1="960" y1="0" x2="960" y2="580"/>
        <line x1="1280" y1="0" x2="1280" y2="580"/>
      </g>
      <rect y="580" width="1600" height="320" fill="url(#cfloor)"/>
      <line x1="0" y1="580" x2="1600" y2="580" stroke="#22262C" stroke-width="2.5" stroke-opacity="0.35"/>
      <g stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1.5">
        <line x1="420" y1="580" x2="80" y2="900"/>
        <line x1="1180" y1="580" x2="1520" y2="900"/>
      </g>
    </svg>`,
  },
  {
    id: 'titanium-spotlight',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <radialGradient id="tspot" cx="50%" cy="35%" r="58%">
          <stop offset="0%" stop-color="#3E495C"/>
          <stop offset="48%" stop-color="#1E2430"/>
          <stop offset="100%" stop-color="#0B0E14"/>
        </radialGradient>
        <linearGradient id="tfl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#242C3A"/>
          <stop offset="45%" stop-color="#141923"/>
          <stop offset="100%" stop-color="#080A0F"/>
        </linearGradient>
        <radialGradient id="tpool" cx="50%" cy="68%" r="44%">
          <stop offset="0%" stop-color="#A7C2E8" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#080A0F" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1600" height="595" fill="url(#tspot)"/>
      <rect y="595" width="1600" height="305" fill="url(#tfl)"/>
      <rect y="510" width="1600" height="390" fill="url(#tpool)"/>
      <line x1="0" y1="595" x2="1600" y2="595" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="1"/>
    </svg>`,
  },
  {
    id: 'warm-loft',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <linearGradient id="wwall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#EFECE6"/>
          <stop offset="60%" stop-color="#E2DDD4"/>
          <stop offset="100%" stop-color="#D2CCC2"/>
        </linearGradient>
        <linearGradient id="wfl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#C8C1B6"/>
          <stop offset="45%" stop-color="#B7B0A4"/>
          <stop offset="100%" stop-color="#A19A8E"/>
        </linearGradient>
        <radialGradient id="wday" cx="25%" cy="18%" r="62%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1600" height="585" fill="url(#wwall)"/>
      <rect width="1600" height="585" fill="url(#wday)"/>
      <g stroke="#7A7267" stroke-opacity="0.12" stroke-width="1.5">
        <line x1="400" y1="0" x2="400" y2="585"/>
        <line x1="800" y1="0" x2="800" y2="585"/>
        <line x1="1200" y1="0" x2="1200" y2="585"/>
      </g>
      <rect y="585" width="1600" height="315" fill="url(#wfl)"/>
      <line x1="0" y1="585" x2="1600" y2="585" stroke="#7A7267" stroke-opacity="0.22" stroke-width="1.5"/>
    </svg>`,
  },
];

for (const bg of studioBgs) {
  await sharp(Buffer.from(bg.svg)).webp({ quality: 90 }).toFile(path.join(BG_DIR, `${bg.id}.webp`));
  console.log('Saved studio backdrop:', `${bg.id}.webp`);
}

// 6th backdrop: REAL photographic Red-Rock Canyon Asphalt Highway!
await sharp(path.join(CAND_DIR, 'bg-empty-road3.jpg'))
  .resize(1600, 900, { fit: 'cover', position: 'center' })
  .webp({ quality: 86 })
  .toFile(path.join(BG_DIR, 'canyon-highway.webp'));
console.log('Saved photographic backdrop: canyon-highway.webp');

// Helper: Composite vehicle cutout onto backdrop with subtle realistic soft ground contact shadow
async function makeComposite({ cutoutBuf, bgFile, outFile, width = 1280, height = 800, scale = 0.86, yOffset = 36 }) {
  const bgBuf = await sharp(path.join(BG_DIR, bgFile)).resize(width, height, { fit: 'cover' }).toBuffer();
  const trimmed = await sharp(cutoutBuf).trim({ threshold: 10 }).png().toBuffer();
  const maxW = Math.round(width * scale);
  const maxH = Math.round(height * scale);
  const veh = await sharp(trimmed).resize(maxW, maxH, { fit: 'inside' }).png().toBuffer();
  const meta = await sharp(veh).metadata();

  const left = Math.round((width - meta.width) / 2);
  const top = Math.round((height - meta.height) / 2 + yOffset);

  // Subtle realistic contact shadow ellipse directly under tires
  const shadowW = Math.round(meta.width * 0.88);
  const shadowH = Math.max(26, Math.round(meta.height * 0.12));
  const shadowSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${shadowW}" height="${shadowH}">
    <defs>
      <radialGradient id="sh" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#000000" stop-opacity="0.52"/>
        <stop offset="60%" stop-color="#000000" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="${shadowW / 2}" cy="${shadowH / 2}" rx="${shadowW / 2}" ry="${shadowH / 2}" fill="url(#sh)"/>
  </svg>`;
  const shadowBuf = await sharp(Buffer.from(shadowSvg)).png().toBuffer();

  const shadowLeft = Math.max(0, Math.round((width - shadowW) / 2));
  const shadowTop = Math.min(height - shadowH, Math.max(0, top + meta.height - Math.round(shadowH * 0.62)));

  await sharp(bgBuf)
    .composite([
      { input: shadowBuf, left: shadowLeft, top: shadowTop },
      { input: veh, left: Math.max(0, left), top: Math.max(0, top) },
    ])
    .webp({ quality: 90 })
    .toFile(outFile);
}

// 2. Process 7 DISTINCT commercial vehicles through our REAL local ORMBG-ONNX AI model!
const jobs = [
  // Hero: Porsche 911 GT3 (Alpine snow -> Obsidian Showroom)
  { id: 'hero-porsche', src: 'car-porsche911.jpg', bg: 'obsidian-showroom.webp', scale: 0.88, yOffset: 42 },
  // Example 1: Blue Camaro SS Coupe (Golden desert -> Transparent PNG + Titanium Spotlight)
  { id: 'car-camaro', src: 'car-side.jpg', bg: 'titanium-spotlight.webp', scale: 0.86, yOffset: 38 },
  // Example 2: White BMW M5 Sedan (Palm street -> Pure White Cyclorama Studio)
  { id: 'car-bmw', src: 'car-sedan.jpg', bg: 'white-cyclorama.webp', scale: 0.86, yOffset: 36 },
  // Car Rear 3/4: Black Porsche Panamera Turbo (Highway -> Concrete Architectural Gallery)
  { id: 'car-panamera', src: 'car-front34.jpg', bg: 'concrete-gallery.webp', scale: 0.86, yOffset: 38 },
  // Car SUV: White SUV (Icelandic ice -> Warm Showroom Loft)
  { id: 'car-suv', src: 'car-suv2.jpg', bg: 'warm-loft.webp', scale: 0.84, yOffset: 36 },
  // Example 3: Red Ducati SuperSport (Dark garage -> Transparent PNG + Pure White Studio)
  { id: 'bike-ducati', src: 'bike-superbike.jpg', bg: 'white-cyclorama.webp', scale: 0.82, yOffset: 28 },
  // Example 4: Harley-Davidson LiveWire (Tile wall -> Cinematic Canyon Sunset Highway)
  { id: 'bike-livewire', src: 'bike-cruiser.jpg', bg: 'canyon-highway.webp', scale: 0.78, yOffset: 75 },
  // Bike 3: Black Cruiser (Forest road -> Obsidian Showroom)
  { id: 'bike-cruiser', src: 'bike-track.jpg', bg: 'obsidian-showroom.webp', scale: 0.82, yOffset: 44 },
];

const previewPairs = [];
for (const job of jobs) {
  const srcPath = path.join(CAND_DIR, job.src);
  const beforePath = path.join(SHOW_DIR, `${job.id}-before.webp`);
  const cutoutPath = path.join(SHOW_DIR, `${job.id}-cutout.png`);
  const afterPath = path.join(SHOW_DIR, `${job.id}-after.webp`);

  const beforeBuf = await sharp(srcPath).resize(1280, 800, { fit: 'cover' }).webp({ quality: 88 }).toBuffer();
  await fs.writeFile(beforePath, beforeBuf);

  const ai = await removeBackgroundLocal(beforeBuf);
  await fs.writeFile(cutoutPath, ai.pngBuffer);

  await makeComposite({
    cutoutBuf: ai.pngBuffer,
    bgFile: job.bg,
    outFile: afterPath,
    scale: job.scale,
    yOffset: job.yOffset,
  });

  previewPairs.push(afterPath);
  console.log(`Processed ${job.id}: ${ai.processingMs}ms | transparent ${ai.transparentRatio}%`);
}

// Keep Playwright test fixtures crisp (car-before.jpg & bike-before.jpg in public/images/autocut/)
await sharp(path.join(CAND_DIR, 'car-porsche911.jpg')).resize(1200, 750, { fit: 'cover' }).jpeg({ quality: 90 }).toFile(path.join(AUTOCUT_DIR, 'car-before.jpg'));
await sharp(path.join(CAND_DIR, 'bike-superbike.jpg')).resize(1200, 750, { fit: 'cover' }).jpeg({ quality: 90 }).toFile(path.join(AUTOCUT_DIR, 'bike-before.jpg'));

// Generate visual verification contact sheet of all 8 AI-composited results
const cols = 2, cw = 480, ch = 300;
const rows = Math.ceil(previewPairs.length / cols);
const comps = [];
for (let i = 0; i < previewPairs.length; i++) {
  const b = await sharp(previewPairs[i]).resize(cw, ch, { fit: 'cover' }).jpeg({ quality: 84 }).toBuffer();
  comps.push({ input: b, left: (i % cols) * cw, top: Math.floor(i / cols) * ch });
}
await sharp({ create: { width: cols * cw, height: rows * ch, channels: 3, background: '#111' } })
  .composite(comps)
  .jpeg({ quality: 86 })
  .toFile('C:/Users/Administrator/.gemini/antigravity/brain/866473cf-33d1-44fa-889c-275eca6204ca/scratch/final_composites_sheet.jpg');
console.log('ALL_PREMIUM_ASSETS_READY');
