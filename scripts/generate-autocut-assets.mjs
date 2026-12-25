import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { removeBackgroundLocal } from '../src/lib/bg-remover.js';

const ROOT = process.cwd();
const BG_DIR = path.join(ROOT, 'public', 'backgrounds');
const IMG_DIR = path.join(ROOT, 'public', 'images', 'autocut');

await fs.mkdir(BG_DIR, { recursive: true });
await fs.mkdir(IMG_DIR, { recursive: true });

// 1. Generate 6 crisp 1600x900 automotive photography backdrops (strictly empty — zero vehicles)
const bgSpecs = [
  {
    file: 'obsidian-showroom.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#090C12"/>
          <stop offset="56%" stop-color="#141923"/>
          <stop offset="100%" stop-color="#0A0D13"/>
        </linearGradient>
        <radialGradient id="overhead" cx="50%" cy="18%" r="55%">
          <stop offset="0%" stop-color="#D8E4F8" stop-opacity="0.22"/>
          <stop offset="55%" stop-color="#6B7E9C" stop-opacity="0.06"/>
          <stop offset="100%" stop-color="#090C12" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#191F2B"/>
          <stop offset="35%" stop-color="#10141D"/>
          <stop offset="100%" stop-color="#07090E"/>
        </linearGradient>
        <radialGradient id="floorGlow" cx="50%" cy="72%" r="48%">
          <stop offset="0%" stop-color="#A8BDD8" stop-opacity="0.16"/>
          <stop offset="100%" stop-color="#07090E" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#wall)"/>
      <rect width="1600" height="585" fill="url(#overhead)"/>
      <!-- Overhead architectural light strip -->
      <rect x="300" y="72" width="1000" height="10" rx="5" fill="#EAF2FF" opacity="0.82"/>
      <rect x="260" y="64" width="1080" height="26" rx="13" fill="#B8D0F5" opacity="0.16"/>
      <!-- Wall architectural panel seams -->
      <g stroke="#FFFFFF" stroke-opacity="0.05" stroke-width="1.5">
        <line x1="320" y1="0" x2="320" y2="585"/>
        <line x1="640" y1="0" x2="640" y2="585"/>
        <line x1="960" y1="0" x2="960" y2="585"/>
        <line x1="1280" y1="0" x2="1280" y2="585"/>
        <line x1="0" y1="585" x2="1600" y2="585" stroke-opacity="0.14"/>
      </g>
      <rect y="585" width="1600" height="315" fill="url(#floor)"/>
      <rect y="585" width="1600" height="315" fill="url(#floorGlow)"/>
      <!-- Subtle perspective floor joints -->
      <g stroke="#FFFFFF" stroke-opacity="0.045" stroke-width="1">
        <line x1="480" y1="585" x2="120" y2="900"/>
        <line x1="1120" y1="585" x2="1480" y2="900"/>
        <line x1="800" y1="585" x2="800" y2="900"/>
      </g>
    </svg>`,
  },
  {
    file: 'white-cyclorama.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#F7F8FA"/>
          <stop offset="58%" stop-color="#ECEFF3"/>
          <stop offset="72%" stop-color="#E4E7EC"/>
          <stop offset="100%" stop-color="#F5F7FA"/>
        </linearGradient>
        <radialGradient id="softbox" cx="50%" cy="22%" r="58%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/>
          <stop offset="65%" stop-color="#FFFFFF" stop-opacity="0.25"/>
          <stop offset="100%" stop-color="#DFE4EC" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="cove" cx="50%" cy="76%" r="54%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.85"/>
          <stop offset="100%" stop-color="#D7DCE4" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#bg)"/>
      <rect width="1600" height="900" fill="url(#softbox)"/>
      <rect y="520" width="1600" height="380" fill="url(#cove)"/>
      <rect x="420" y="34" width="760" height="14" rx="7" fill="#FFFFFF" opacity="0.95"/>
    </svg>`,
  },
  {
    file: 'concrete-gallery.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <linearGradient id="cwall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#6A7078"/>
          <stop offset="55%" stop-color="#8A9098"/>
          <stop offset="100%" stop-color="#646A72"/>
        </linearGradient>
        <linearGradient id="cfloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#585E66"/>
          <stop offset="35%" stop-color="#474C54"/>
          <stop offset="100%" stop-color="#353A41"/>
        </linearGradient>
        <radialGradient id="skylight" cx="50%" cy="15%" r="60%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1600" height="580" fill="url(#cwall)"/>
      <rect width="1600" height="580" fill="url(#skylight)"/>
      <!-- Architectural concrete blocks -->
      <g stroke="#2F343B" stroke-opacity="0.22" stroke-width="2">
        <line x1="0" y1="190" x2="1600" y2="190"/>
        <line x1="0" y1="385" x2="1600" y2="385"/>
        <line x1="266" y1="0" x2="266" y2="580"/>
        <line x1="533" y1="0" x2="533" y2="580"/>
        <line x1="800" y1="0" x2="800" y2="580"/>
        <line x1="1066" y1="0" x2="1066" y2="580"/>
        <line x1="1333" y1="0" x2="1333" y2="580"/>
      </g>
      <rect y="580" width="1600" height="320" fill="url(#cfloor)"/>
      <line x1="0" y1="580" x2="1600" y2="580" stroke="#22262C" stroke-width="3" stroke-opacity="0.5"/>
      <g stroke="#FFFFFF" stroke-opacity="0.06" stroke-width="1.5">
        <line x1="400" y1="580" x2="80" y2="900"/>
        <line x1="1200" y1="580" x2="1520" y2="900"/>
      </g>
    </svg>`,
  },
  {
    file: 'titanium-spotlight.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <radialGradient id="spot" cx="50%" cy="38%" r="58%">
          <stop offset="0%" stop-color="#3C4658"/>
          <stop offset="48%" stop-color="#1E2430"/>
          <stop offset="100%" stop-color="#0B0E14"/>
        </radialGradient>
        <linearGradient id="tfloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#222936"/>
          <stop offset="45%" stop-color="#121620"/>
          <stop offset="100%" stop-color="#080A0F"/>
        </linearGradient>
        <radialGradient id="pool" cx="50%" cy="68%" r="42%">
          <stop offset="0%" stop-color="#9CB4D8" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#080A0F" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1600" height="600" fill="url(#spot)"/>
      <rect y="600" width="1600" height="300" fill="url(#tfloor)"/>
      <rect y="520" width="1600" height="380" fill="url(#pool)"/>
      <line x1="0" y1="600" x2="1600" y2="600" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="1"/>
    </svg>`,
  },
  {
    file: 'warm-loft.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <linearGradient id="wwall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#E7E1D8"/>
          <stop offset="60%" stop-color="#D6CEC2"/>
          <stop offset="100%" stop-color="#C4BBB0"/>
        </linearGradient>
        <linearGradient id="wfloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#B9B0A4"/>
          <stop offset="45%" stop-color="#A89F93"/>
          <stop offset="100%" stop-color="#8F877C"/>
        </linearGradient>
        <radialGradient id="daylight" cx="24%" cy="18%" r="60%">
          <stop offset="0%" stop-color="#FFFDF8" stop-opacity="0.65"/>
          <stop offset="100%" stop-color="#FFFDF8" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1600" height="590" fill="url(#wwall)"/>
      <rect width="1600" height="590" fill="url(#daylight)"/>
      <g stroke="#7A7267" stroke-opacity="0.15" stroke-width="1.5">
        <line x1="400" y1="0" x2="400" y2="590"/>
        <line x1="800" y1="0" x2="800" y2="590"/>
        <line x1="1200" y1="0" x2="1200" y2="590"/>
      </g>
      <rect y="590" width="1600" height="310" fill="url(#wfloor)"/>
      <line x1="0" y1="590" x2="1600" y2="590" stroke="#7A7267" stroke-opacity="0.3" stroke-width="2"/>
    </svg>`,
  },
  {
    file: 'twilight-paddock.png',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#131B2E"/>
          <stop offset="45%" stop-color="#29354F"/>
          <stop offset="78%" stop-color="#6F5B63"/>
          <stop offset="100%" stop-color="#C28862"/>
        </linearGradient>
        <linearGradient id="asphalt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2A2E38"/>
          <stop offset="40%" stop-color="#1C1F27"/>
          <stop offset="100%" stop-color="#111319"/>
        </linearGradient>
      </defs>
      <rect width="1600" height="575" fill="url(#sky)"/>
      <!-- Distant low horizon ridge -->
      <path d="M0 575 L0 532 Q280 500 540 526 T1080 518 T1600 536 L1600 575 Z" fill="#1C2230"/>
      <rect y="575" width="1600" height="325" fill="url(#asphalt)"/>
      <line x1="0" y1="575" x2="1600" y2="575" stroke="#E2A479" stroke-opacity="0.32" stroke-width="2"/>
      <!-- Subtle paddock lane line -->
      <line x1="0" y1="640" x2="1600" y2="640" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="2" stroke-dasharray="36 28"/>
    </svg>`,
  },
];

for (const bg of bgSpecs) {
  await sharp(Buffer.from(bg.svg)).png({ compressionLevel: 8 }).toFile(path.join(BG_DIR, bg.file));
  console.log('Generated background:', bg.file);
}

// 2. Prepare Car showcase Before + genuine AI-processed After (composited onto Obsidian Showroom)
const carSource = path.join(ROOT, 'public', 'images', 'showcase', 'automotive-before.jpg');
const carBeforeOut = path.join(IMG_DIR, 'car-before.jpg');
const carCutoutOut = path.join(IMG_DIR, 'car-cutout.png');
const carAfterOut = path.join(IMG_DIR, 'car-after.jpg');

const carBuf = await fs.readFile(carSource);
await sharp(carBuf).resize(1200, 750, { fit: 'cover' }).jpeg({ quality: 90 }).toFile(carBeforeOut);
const carRes = await removeBackgroundLocal(await fs.readFile(carBeforeOut));
await fs.writeFile(carCutoutOut, carRes.pngBuffer);
const showroomBuf = await fs.readFile(path.join(BG_DIR, 'obsidian-showroom.png'));
const carScaled = await sharp(carRes.pngBuffer).resize(1060, 660, { fit: 'inside' }).png().toBuffer();
const carScaledMeta = await sharp(carScaled).metadata();
await sharp(showroomBuf)
  .resize(1200, 750, { fit: 'cover' })
  .composite([
    {
      input: carScaled,
      left: Math.round((1200 - carScaledMeta.width) / 2),
      top: Math.round((750 - carScaledMeta.height) / 2 + 35),
    },
  ])
  .jpeg({ quality: 92 })
  .toFile(carAfterOut);
console.log('Generated REAL AI car showcase! Inference ms:', carRes.processingMs, 'transparent%:', carRes.transparentRatio);

// 3. Fetch a real CC0/Unsplash motorcycle photograph and run our REAL local AI background remover on it
const bikeUrls = [
  'https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?auto=format&fit=crop&w=1200&q=85',
];
let bikeBuf = null;
for (const url of bikeUrls) {
  try {
    const res = await fetch(url);
    if (res.ok) {
      bikeBuf = Buffer.from(await res.arrayBuffer());
      console.log('Fetched real motorcycle image from:', url);
      break;
    }
  } catch (e) {
    console.warn('Could not fetch:', url, e.message);
  }
}

if (bikeBuf) {
  const bikeBeforeOut = path.join(IMG_DIR, 'bike-before.jpg');
  const bikeCutoutOut = path.join(IMG_DIR, 'bike-cutout.png');
  const bikeAfterOut = path.join(IMG_DIR, 'bike-after.jpg');

  await sharp(bikeBuf).resize(1200, 750, { fit: 'cover' }).jpeg({ quality: 90 }).toFile(bikeBeforeOut);
  const bikeRes = await removeBackgroundLocal(await fs.readFile(bikeBeforeOut));
  await fs.writeFile(bikeCutoutOut, bikeRes.pngBuffer);
  const whiteStudioBuf = await fs.readFile(path.join(BG_DIR, 'white-cyclorama.png'));
  const bikeScaled = await sharp(bikeRes.pngBuffer).resize(1040, 640, { fit: 'inside' }).png().toBuffer();
  const bikeScaledMeta = await sharp(bikeScaled).metadata();
  await sharp(whiteStudioBuf)
    .resize(1200, 750, { fit: 'cover' })
    .composite([
      {
        input: bikeScaled,
        left: Math.round((1200 - bikeScaledMeta.width) / 2),
        top: Math.round((750 - bikeScaledMeta.height) / 2 + 25),
      },
    ])
    .jpeg({ quality: 92 })
    .toFile(bikeAfterOut);
  console.log('Generated REAL AI bike showcase! Inference ms:', bikeRes.processingMs, 'transparent%:', bikeRes.transparentRatio);
} else {
  throw new Error('Could not fetch a real motorcycle sample photo.');
}
