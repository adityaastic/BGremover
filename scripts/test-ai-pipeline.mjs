import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { removeBackgroundLocal, getAiModelStatus } from '../src/lib/bg-remover.js';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'benchmarks', 'results', 'pipeline_samples');
await fs.mkdir(OUT_DIR, { recursive: true });

const cases = [
  { id: 'white_car_white', file: 'benchmarks/dataset/real/real_01_white_car_white_studio.jpg' },
  { id: 'black_car_dark', file: 'benchmarks/dataset/real/real_03_black_car_dark_bg.jpg' },
  { id: 'white_bike_grey', file: 'benchmarks/dataset/real/real_06_white_light_bike.jpg' },
  { id: 'white_ceramic_cream', file: 'benchmarks/dataset/real/real_09_white_ceramic_cream.jpg' },
  { id: 'dark_object_black', file: 'benchmarks/dataset/real/real_10_dark_object_black.jpg' },
  { id: 'transparent_glass', file: 'benchmarks/dataset/real/real_11_transparent_wine_glass.jpg' },
  { id: 'high_res_2200px', file: 'benchmarks/dataset/real/real_20_high_res_coupe.jpg' },
];

console.log('Initial AI status:', getAiModelStatus());

// Test concurrent queueing (2 jobs submitted simultaneously)
const [buf0, buf1] = await Promise.all([
  fs.readFile(path.join(ROOT, cases[0].file)),
  fs.readFile(path.join(ROOT, cases[1].file)),
]);
const [r0, r1] = await Promise.all([removeBackgroundLocal(buf0), removeBackgroundLocal(buf1)]);
console.log('Concurrent job 1:', cases[0].id, `${r0.width}x${r0.height}`, r0.processingMs + 'ms', 'fg=' + r0.foregroundRatio + '%', 'contrastFusion=' + r0.usedContrastFusion);
console.log('Concurrent job 2:', cases[1].id, `${r1.width}x${r1.height}`, r1.processingMs + 'ms', 'fg=' + r1.foregroundRatio + '%', 'contrastFusion=' + r1.usedContrastFusion);
await fs.writeFile(path.join(OUT_DIR, `${cases[0].id}.png`), r0.pngBuffer);
await fs.writeFile(path.join(OUT_DIR, `${cases[1].id}.png`), r1.pngBuffer);

for (const c of cases.slice(2)) {
  const srcBuf = await fs.readFile(path.join(ROOT, c.file));
  const origMeta = await sharp(srcBuf).rotate().metadata();
  const res = await removeBackgroundLocal(srcBuf);
  const outMeta = await sharp(res.pngBuffer).metadata();
  if (outMeta.format !== 'png' || !outMeta.hasAlpha) {
    throw new Error(`Invalid transparent PNG output for ${c.id}`);
  }
  if (origMeta.width <= 4096 && outMeta.width !== origMeta.width) {
    throw new Error(`Original resolution not preserved for ${c.id}: expected ${origMeta.width}, got ${outMeta.width}`);
  }
  await fs.writeFile(path.join(OUT_DIR, `${c.id}.png`), res.pngBuffer);
  console.log('Verified:', c.id, `${outMeta.width}x${outMeta.height}`, res.processingMs + 'ms', 'fg=' + res.foregroundRatio + '%', 'highResRefine=' + res.usedHighResRefine);
}

console.log('Final AI status:', getAiModelStatus());
process.exit(0);
