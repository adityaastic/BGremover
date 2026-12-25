import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import { AutoModel, AutoProcessor, RawImage, env } from '@huggingface/transformers';
import {
  analyzeImageContrast,
  removeSmallFragments,
  guidedFilterEdgeMatting,
  decontaminateEdges,
  validateForegroundMask,
} from '../src/lib/mask-refiner.js';

const ROOT = process.cwd();
const DS_DIR = path.join(ROOT, 'benchmarks', 'dataset');
const RES_DIR = path.join(ROOT, 'benchmarks', 'results');
await fs.mkdir(RES_DIR, { recursive: true });

env.cacheDir = path.resolve(ROOT, '.models-cache');
env.allowLocalModels = true;

const manifest = JSON.parse(await fs.readFile(path.join(DS_DIR, 'manifest.json'), 'utf8'));
const CPU_THREADS = Math.min(8, Math.max(2, os.cpus().length));

// Hard subset for expensive transformer comparisons (covers every Section 3 & Section 1 hard case)
const HARD_GT_IDS = [
  'gt_01_white_car_on_white',
  'gt_02_white_porsche_on_light_grey',
  'gt_03_white_suv_on_cream',
  'gt_05_black_car_on_black',
  'gt_07_silver_coupe_on_grey',
  'gt_08_bike_on_busy_canyon',
];

const HARD_REAL_IDS = [
  'real_01_white_car_white_studio',
  'real_03_black_car_dark_bg',
  'real_06_white_light_bike',
  'real_09_white_ceramic_cream',
  'real_10_dark_object_black',
  'real_11_transparent_wine_glass',
  'real_12_glass_perfume_bottle',
  'real_13_portrait_fine_hair',
  'real_14_dog_fluffy_fur',
  'real_15_bicycle_thin_spokes',
];

const MODELS = [
  { key: 'ormbg_raw', id: 'onnx-community/ormbg-ONNX', dtype: 'fp32', license: 'Apache-2.0', sizeMb: 168, fullDataset: true, refine: false },
  { key: 'ormbg_pipeline', id: 'onnx-community/ormbg-ONNX', dtype: 'fp32', license: 'Apache-2.0', sizeMb: 168, fullDataset: true, refine: true },
  { key: 'birefnet_lite', id: 'onnx-community/BiRefNet_lite-ONNX', dtype: 'fp32', license: 'MIT', sizeMb: 214, fullDataset: false, refine: true },
  { key: 'ben2', id: 'onnx-community/BEN2-ONNX', dtype: 'fp16', license: 'MIT', sizeMb: 209, fullDataset: false, refine: true },
];

function computeMetrics(predAlpha, gtAlpha, width, height) {
  const n = width * height;
  let inter = 0, union = 0, predPos = 0, gtPos = 0, maeSum = 0;

  for (let i = 0; i < n; i++) {
    const p = predAlpha[i];
    const g = gtAlpha[i];
    maeSum += Math.abs(p - g) / 255;
    const pb = p >= 128 ? 1 : 0;
    const gb = g >= 128 ? 1 : 0;
    if (pb && gb) inter++;
    if (pb || gb) union++;
    if (pb) predPos++;
    if (gb) gtPos++;
  }

  const radius = 3;
  let bTp = 0, bFp = 0, bFn = 0;
  for (let y = radius; y < height - radius; y += 2) {
    for (let x = radius; x < width - radius; x += 2) {
      const idx = y * width + x;
      const gCenter = gtAlpha[idx] >= 128;
      let nearGtEdge = false;
      for (let dy = -radius; dy <= radius && !nearGtEdge; dy += radius) {
        for (let dx = -radius; dx <= radius; dx += radius) {
          if ((gtAlpha[(y + dy) * width + (x + dx)] >= 128) !== gCenter) {
            nearGtEdge = true;
            break;
          }
        }
      }
      if (!nearGtEdge) continue;
      const pBin = predAlpha[idx] >= 128;
      if (pBin && gCenter) bTp++;
      else if (pBin && !gCenter) bFp++;
      else if (!pBin && gCenter) bFn++;
    }
  }

  return {
    iou: Number((union > 0 ? inter / union : 1).toFixed(4)),
    dice: Number((predPos + gtPos > 0 ? (2 * inter) / (predPos + gtPos) : 1).toFixed(4)),
    boundaryF1: Number((2 * bTp + bFp + bFn > 0 ? (2 * bTp) / (2 * bTp + bFp + bFn) : 1).toFixed(4)),
    mae: Number((maeSum / n).toFixed(4)),
  };
}

function tensorToMaskUint8(tensor) {
  const data = tensor.data;
  let minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < data.length; i++) {
    if (data[i] < minV) minV = data[i];
    if (data[i] > maxV) maxV = data[i];
  }
  const needsSigmoid = minV < -0.05 || maxV > 1.05;
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i++) {
    let v = data[i];
    if (needsSigmoid) v = 1 / (1 + Math.exp(-v));
    if (v < 0) v = 0;
    if (v > 1) v = 1;
    out[i] = Math.round(v * 255);
  }
  return out;
}

async function runInference(model, processor, imgPath, applyRefiner) {
  const t0 = Date.now();
  const { data: rgbData, info } = await sharp(imgPath)
    .rotate()
    .removeAlpha()
    .toColorspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const contrast = analyzeImageContrast(rgbData, width, height);

  const rawImg = new RawImage(new Uint8ClampedArray(rgbData), width, height, channels);
  const inputs = await processor(rawImg);
  const inputName = model.sessions?.model?.inputNames?.[0] || Object.keys(inputs)[0] || 'pixel_values';
  const tensorIn = inputs.pixel_values || inputs[Object.keys(inputs)[0]];
  const outputs = await model({ [inputName]: tensorIn });

  const outKeys = Object.keys(outputs);
  const outTensor =
    outputs.alphas ||
    outputs.output_image ||
    outputs.output ||
    outputs[outKeys[outKeys.length - 1]];

  const dims = outTensor.dims;
  const mh = dims[dims.length - 2];
  const mw = dims[dims.length - 1];
  const maskU8 = tensorToMaskUint8(outTensor);

  const resizedMask = await new RawImage(maskU8, mw, mh, 1).resize(width, height);
  let alphaFull = resizedMask.data;
  let rgba;

  if (applyRefiner) {
    alphaFull = removeSmallFragments(alphaFull, width, height);
    alphaFull = guidedFilterEdgeMatting(rgbData, alphaFull, width, height, { radius: 5, eps: 0.002 });
    rgba = decontaminateEdges(rgbData, alphaFull, width, height, 5);
  } else {
    rgba = Buffer.allocUnsafe(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      rgba[i * 4] = rgbData[i * 3];
      rgba[i * 4 + 1] = rgbData[i * 3 + 1];
      rgba[i * 4 + 2] = rgbData[i * 3 + 2];
      rgba[i * 4 + 3] = alphaFull[i];
    }
  }

  const validation = validateForegroundMask(alphaFull, width, height);
  const ms = Date.now() - t0;
  return { alphaFull, rgba, width, height, ms, contrast, validation };
}

async function renderCutoutThumb(rgba, width, height, tw = 320, th = 200) {
  const cutThumb = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .resize(tw, th, { fit: 'cover' })
    .png()
    .toBuffer();

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${th}">
    <defs><pattern id="c" width="14" height="14" patternUnits="userSpaceOnUse">
      <rect width="14" height="14" fill="#F3F4F6"/><rect width="7" height="7" fill="#D5DBE3"/><rect x="7" y="7" width="7" height="7" fill="#D5DBE3"/>
    </pattern></defs>
    <rect width="${tw}" height="${th}" fill="url(#c)"/>
  </svg>`;
  return sharp(Buffer.from(svg))
    .composite([{ input: cutThumb, left: 0, top: 0 }])
    .jpeg({ quality: 86 })
    .toBuffer();
}

const report = {
  timestamp: new Date().toISOString(),
  hardware: { cpu: os.cpus()[0]?.model, logicalCores: os.cpus().length, threadsUsed: CPU_THREADS },
  datasetSize: { gt: manifest.gt.length, real: manifest.real.length, total: manifest.gt.length + manifest.real.length },
  models: {},
};

const thumbsGt = {};
const thumbsReal = {};

for (const spec of MODELS) {
  console.log(`\n========== BENCHMARKING ${spec.key} (${spec.id}, ${spec.dtype}, ${spec.license}) ==========`);
  const loadT0 = Date.now();
  const model = await AutoModel.from_pretrained(spec.id, {
    dtype: spec.dtype,
    session_options: { intraOpNumThreads: CPU_THREADS, interOpNumThreads: 1, enableCpuMemArena: false },
  });
  const processor = await AutoProcessor.from_pretrained(spec.id);
  const loadMs = Date.now() - loadT0;
  let peakRssMb = Math.round(process.memoryUsage().rss / 1024 / 1024);
  console.log(`Loaded in ${loadMs}ms | RSS: ${peakRssMb} MB`);

  const gtSubset = spec.fullDataset ? manifest.gt : manifest.gt.filter((x) => HARD_GT_IDS.includes(x.id));
  const realSubset = spec.fullDataset ? manifest.real : manifest.real.filter((x) => HARD_REAL_IDS.includes(x.id));

  const gtResults = [];
  for (const item of gtSubset) {
    const imgPath = path.join(ROOT, item.file);
    const maskPath = path.join(ROOT, item.maskFile);
    const { alphaFull, rgba, width, height, ms, validation } = await runInference(model, processor, imgPath, spec.refine);
    const gtMask = await sharp(maskPath).resize(width, height).greyscale().raw().toBuffer();
    const metrics = computeMetrics(alphaFull, gtMask, width, height);
    peakRssMb = Math.max(peakRssMb, Math.round(process.memoryUsage().rss / 1024 / 1024));
    gtResults.push({ id: item.id, category: item.category, ms, ...metrics, lowConfidence: validation.lowConfidence });
    console.log(`  [GT] ${item.id}: IoU=${metrics.iou} Dice=${metrics.dice} bF1=${metrics.boundaryF1} MAE=${metrics.mae} (${ms}ms)`);

    if (HARD_GT_IDS.includes(item.id)) {
      thumbsGt[item.id] = thumbsGt[item.id] || {};
      thumbsGt[item.id][spec.key] = await renderCutoutThumb(rgba, width, height);
    }
  }

  const realResults = [];
  for (const item of realSubset) {
    const imgPath = path.join(ROOT, item.file);
    const { rgba, width, height, ms, validation } = await runInference(model, processor, imgPath, spec.refine);
    peakRssMb = Math.max(peakRssMb, Math.round(process.memoryUsage().rss / 1024 / 1024));
    realResults.push({
      id: item.id,
      category: item.category,
      width,
      height,
      ms,
      fgRatio: validation.foregroundRatio,
      edgeSoftRatio: validation.edgeSoftRatio,
      valid: !validation.lowConfidence,
    });
    console.log(`  [REAL] ${item.id}: fg=${validation.foregroundRatio}% softEdge=${validation.edgeSoftRatio}% valid=${!validation.lowConfidence} (${ms}ms)`);

    if (HARD_REAL_IDS.includes(item.id)) {
      thumbsReal[item.id] = thumbsReal[item.id] || {};
      thumbsReal[item.id][spec.key] = await renderCutoutThumb(rgba, width, height);
    }
  }

  const avg = (arr, k) => Number((arr.reduce((s, x) => s + x[k], 0) / Math.max(1, arr.length)).toFixed(4));
  const hardOnlyGt = gtResults.filter((r) => HARD_GT_IDS.includes(r.id));

  report.models[spec.key] = {
    ...spec,
    loadMs,
    peakRssMb,
    summary: {
      gtCount: gtResults.length,
      realCount: realResults.length,
      meanIoU: avg(gtResults, 'iou'),
      meanDice: avg(gtResults, 'dice'),
      meanBoundaryF1: avg(gtResults, 'boundaryF1'),
      meanMAE: avg(gtResults, 'mae'),
      hard6MeanIoU: avg(hardOnlyGt, 'iou'),
      hard6MeanBoundaryF1: avg(hardOnlyGt, 'boundaryF1'),
      avgGtMs: Math.round(avg(gtResults, 'ms')),
      avgRealMs: Math.round(avg(realResults, 'ms')),
      realValidRate: Number((realResults.filter((r) => r.valid).length / realResults.length).toFixed(4)),
    },
    gtResults,
    realResults,
  };

  await model.dispose?.().catch(() => {});
}

async function buildSheet(ids, itemsMeta, thumbsMap, outFilename) {
  const keys = MODELS.map((m) => m.key);
  const cols = 1 + keys.length; // Original + 4 configs
  const tw = 320, th = 200;
  const composites = [];

  for (let r = 0; r < ids.length; r++) {
    const id = ids[r];
    const meta = itemsMeta.find((x) => x.id === id);
    if (!meta) continue;
    const orig = await sharp(path.join(ROOT, meta.file)).rotate().resize(tw, th, { fit: 'cover' }).jpeg({ quality: 86 }).toBuffer();
    composites.push({ input: orig, left: 0, top: r * th });
    for (let c = 0; c < keys.length; c++) {
      const buf = thumbsMap[id]?.[keys[c]];
      if (buf) composites.push({ input: buf, left: (c + 1) * tw, top: r * th });
    }
  }

  await sharp({ create: { width: cols * tw, height: ids.length * th, channels: 3, background: '#111' } })
    .composite(composites)
    .jpeg({ quality: 88 })
    .toFile(path.join(RES_DIR, outFilename));
  console.log('Saved visual comparison sheet:', outFilename);
}

await buildSheet(HARD_GT_IDS, manifest.gt, thumbsGt, 'compare_models_gt.jpg');
await buildSheet(HARD_REAL_IDS, manifest.real, thumbsReal, 'compare_models_real.jpg');

await fs.writeFile(path.join(RES_DIR, 'model_benchmark_report.json'), JSON.stringify(report, null, 2));
console.log('\n========== FINAL BENCHMARK SUMMARY ==========');
for (const [k, v] of Object.entries(report.models)) {
  console.log(k, JSON.stringify(v.summary), '| Peak RSS:', v.peakRssMb, 'MB');
}
