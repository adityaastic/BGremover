import os from 'os';
import path from 'path';
import { parentPort, workerData } from 'worker_threads';
import sharp from 'sharp';
import {
  analyzeImageContrast,
  assessMaskQualityAndMattingNeed,
  removeSmallFragments,
  refineHardEdgeMask,
  trimapColorAlphaMatting,
  decontaminateEdges,
  validateForegroundMask,
} from './mask-refiner.js';

const MODEL_ID = workerData?.modelId || process.env.AUTOCUT_MODEL_ID || 'onnx-community/BiRefNet_lite-ONNX';
const MODEL_DTYPE = workerData?.dtype || process.env.AUTOCUT_MODEL_DTYPE || 'fp32';
const CACHE_DIR =
  workerData?.cacheDir || path.resolve(process.cwd(), process.env.AUTOCUT_MODEL_CACHE_DIR || '.models-cache');
const REQUESTED_DEVICE = (process.env.AUTOCUT_AI_DEVICE || 'auto').toLowerCase();

let loadedEngine = null;
let detectedHardware = 'cpu';

async function detectHardwareBackend() {
  try {
    const ort = await import('onnxruntime-node');
    const supported = (ort.listSupportedBackends?.() || []).map((b) => b.name);
    if (REQUESTED_DEVICE === 'cuda' && supported.includes('cuda')) return 'cuda';
    if (REQUESTED_DEVICE === 'dml' && supported.includes('dml')) return 'dml';
    if (REQUESTED_DEVICE === 'auto') {
      if (process.platform === 'linux' && supported.includes('cuda') && process.env.CUDA_VISIBLE_DEVICES !== '') {
        return 'cuda';
      }
    }
    return 'cpu';
  } catch {
    return 'cpu';
  }
}

async function getEngine() {
  if (loadedEngine) return loadedEngine;

  const { AutoModel, AutoProcessor, RawImage, env } = await import('@huggingface/transformers');
  env.cacheDir = CACHE_DIR;
  env.allowLocalModels = true;

  detectedHardware = await detectHardwareBackend();
  const threads = Math.min(8, Math.max(2, os.cpus().length));

  const sessionOptions = {
    intraOpNumThreads: threads,
    interOpNumThreads: 1,
    enableCpuMemArena: false,
  };

  const modelOpts = {
    dtype: MODEL_DTYPE,
    session_options: sessionOptions,
    ...(detectedHardware !== 'cpu' ? { device: detectedHardware } : {}),
  };

  let model;
  try {
    model = await AutoModel.from_pretrained(MODEL_ID, modelOpts);
  } catch (err) {
    if (detectedHardware !== 'cpu') {
      detectedHardware = 'cpu';
      model = await AutoModel.from_pretrained(MODEL_ID, {
        dtype: MODEL_DTYPE,
        session_options: sessionOptions,
      });
    } else {
      throw err;
    }
  }

  const processor = await AutoProcessor.from_pretrained(MODEL_ID);
  loadedEngine = { model, processor, RawImage, threads };
  return loadedEngine;
}

function tensorToProbFloat32(tensor) {
  const data = tensor.data;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const needsSigmoid = minV < -0.05 || maxV > 1.05;
  const probs = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) {
    let v = data[i];
    if (needsSigmoid) v = 1 / (1 + Math.exp(-v));
    if (v < 0) v = 0;
    if (v > 1) v = 1;
    probs[i] = v;
  }
  return probs;
}

async function runSingleNeuralPass(engine, rgbData, width, height) {
  const { model, processor, RawImage } = engine;
  const rawImg = new RawImage(new Uint8ClampedArray(rgbData), width, height, 3);
  const inputs = await processor(rawImg);

  const inputName =
    model.sessions?.model?.inputNames?.[0] || Object.keys(inputs)[0] || 'pixel_values';
  const tensorIn = inputs.pixel_values || inputs[Object.keys(inputs)[0]];
  const outputs = await model({ [inputName]: tensorIn });

  const outKeys = Object.keys(outputs);
  const outTensor =
    outputs.alphas ||
    outputs.output_image ||
    outputs.output ||
    outputs[outKeys[outKeys.length - 1]];

  if (!outTensor) {
    throw new Error('Neural model did not produce an alpha mask tensor.');
  }

  const dims = outTensor.dims;
  const mh = dims[dims.length - 2];
  const mw = dims[dims.length - 1];
  const probs = tensorToProbFloat32(outTensor);

  const u8 = new Uint8ClampedArray(probs.length);
  for (let i = 0; i < probs.length; i++) {
    u8[i] = Math.round(probs[i] * 255);
  }

  const resized = await new RawImage(u8, mw, mh, 1).resize(width, height);
  return resized.data;
}

function findForegroundBoundingBox(alpha, width, height) {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  const step = Math.max(1, Math.floor(Math.max(width, height) / 600));
  for (let y = 0; y < height; y += step) {
    const row = y * width;
    for (let x = 0; x < width; x += step) {
      if (alpha[row + x] >= 96) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return null;
  return { minX, minY, maxX, maxY };
}

async function encodeGrayscaleMaskPng(alpha, width, height) {
  const rgb = Buffer.allocUnsafe(width * height * 3);
  for (let i = 0; i < alpha.length; i++) {
    const v = alpha[i];
    rgb[i * 3] = v;
    rgb[i * 3 + 1] = v;
    rgb[i * 3 + 2] = v;
  }
  return sharp(rgb, { raw: { width, height, channels: 3 } }).png({ compressionLevel: 6 }).toBuffer();
}

/**
 * Complete Three-Layer Background Removal Pipeline:
 * 1. Image Validation & EXIF Normalization (preserves original dimensions up to 4096px)
 * 2. Layer 1 — AI Segmentation (BiRefNet_lite ONNX + adaptive low-contrast fusion + high-res crop pass)
 * 3. Mask Quality Check & Adaptive Edge Complexity Classifier
 * 4. Layer 2 — Adaptive Edge Refinement OR Optional 3-Channel RGB Trimap Alpha Matting + Anti-Halo Decontamination
 * 5. Transparent PNG Export & Final Validation (Layer 3 Manual Mask Correction available in Studio Editor)
 */
async function processImagePipeline(inputBuffer, options = {}, onProgress = () => {}) {
  const startedAt = Date.now();
  const requestedMattingMode = String(options.mattingMode || 'auto').toLowerCase(); // 'auto' | 'hard-edge' | 'alpha-matting'
  const returnDebugMasks = Boolean(options.returnDebugMasks);

  onProgress('validating', 8, 'Validating image and normalizing EXIF orientation');

  const meta = await sharp(inputBuffer).metadata();
  if (!meta.width || !meta.height) {
    throw new Error('Unable to read image dimensions. File may be corrupted.');
  }

  const normalized = await sharp(inputBuffer)
    .rotate()
    .resize({ width: 4096, height: 4096, fit: 'inside', withoutEnlargement: true })
    .removeAlpha()
    .toColorspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { data: rgbData, info } = normalized;
  const { width, height } = info;
  const contrast = analyzeImageContrast(rgbData, width, height);

  onProgress('loading-model', 16, 'Preparing local BiRefNet AI model session');
  const engine = await getEngine();

  // ==================== LAYER 1: AI SEGMENTATION ====================
  onProgress('layer1-segmentation', 26, 'Layer 1: Running local BiRefNet semantic segmentation');
  const layer1Start = Date.now();
  let rawAlpha = await runSingleNeuralPass(engine, rgbData, width, height);
  let usedContrastFusion = false;

  if (contrast.isWhiteOnWhite || contrast.isDarkOnDark) {
    onProgress(
      'layer1-contrast-fusion',
      46,
      `Layer 1: Detected ${contrast.isWhiteOnWhite ? 'white-on-white' : 'dark-on-dark'} scene — running adaptive contrast fusion`
    );
    try {
      const enhancedRgb = await sharp(rgbData, { raw: { width, height, channels: 3 } })
        .normalize({ lower: 2, upper: 98 })
        .sharpen({ sigma: 0.9 })
        .raw()
        .toBuffer();
      const alphaEnhanced = await runSingleNeuralPass(engine, enhancedRgb, width, height);
      const fused = new Uint8ClampedArray(rawAlpha.length);
      for (let i = 0; i < rawAlpha.length; i++) {
        fused[i] = Math.round(rawAlpha[i] * 0.65 + alphaEnhanced[i] * 0.35);
      }
      rawAlpha = fused;
      usedContrastFusion = true;
    } catch {
      // Fall back cleanly to primary semantic mask
    }
  }

  let usedHighResRefine = false;
  if (Math.max(width, height) > 1800) {
    const bbox = findForegroundBoundingBox(rawAlpha, width, height);
    if (bbox) {
      const bw = bbox.maxX - bbox.minX;
      const bh = bbox.maxY - bbox.minY;
      const areaFrac = (bw * bh) / (width * height);
      if (areaFrac > 0.05 && areaFrac < 0.72 && bw > 200 && bh > 200) {
        onProgress('layer1-highres', 58, 'Layer 1: High-resolution focused subject crop refinement');
        const padX = Math.round(bw * 0.1);
        const padY = Math.round(bh * 0.1);
        const left = Math.max(0, bbox.minX - padX);
        const top = Math.max(0, bbox.minY - padY);
        const cropW = Math.min(width - left, bw + padX * 2);
        const cropH = Math.min(height - top, bh + padY * 2);

        const cropRgb = await sharp(rgbData, { raw: { width, height, channels: 3 } })
          .extract({ left, top, width: cropW, height: cropH })
          .raw()
          .toBuffer();
        const cropAlpha = await runSingleNeuralPass(engine, cropRgb, cropW, cropH);

        const feather = Math.max(12, Math.round(Math.min(cropW, cropH) * 0.04));
        const merged = new Uint8ClampedArray(rawAlpha);
        for (let cy = 0; cy < cropH; cy++) {
          const gy = top + cy;
          const wy = Math.min(1, Math.min(cy, cropH - 1 - cy) / feather);
          for (let cx = 0; cx < cropW; cx++) {
            const gx = left + cx;
            const wx = Math.min(1, Math.min(cx, cropW - 1 - cx) / feather);
            const w = wx * wy * 0.75;
            const gIdx = gy * width + gx;
            const cVal = cropAlpha[cy * cropW + cx];
            merged[gIdx] = Math.round(merged[gIdx] * (1 - w) + cVal * w);
          }
        }
        rawAlpha = merged;
        usedHighResRefine = true;
      }
    }
  }
  const layer1Ms = Date.now() - layer1Start;

  // ==================== MASK QUALITY CHECK ====================
  onProgress('mask-quality-check', 68, 'Analyzing mask quality and edge complexity');
  const preQuality = assessMaskQualityAndMattingNeed(rawAlpha, width, height, { contrast });

  // ==================== LAYER 2: ADAPTIVE EDGE REFINEMENT / ALPHA MATTING ====================
  const layer2Start = Date.now();
  const cleanedAlpha = removeSmallFragments(rawAlpha, width, height);

  let selectedLayer2Mode = preQuality.recommendedMode;
  let routingReason = preQuality.routingReason;
  if (requestedMattingMode === 'hard-edge') {
    selectedLayer2Mode = 'hard-edge-refinement';
    routingReason = 'Manual override: hard-edge segmentation refinement workflow.';
  } else if (requestedMattingMode === 'alpha-matting') {
    selectedLayer2Mode = 'alpha-matting';
    routingReason = 'Manual override: 3-channel RGB trimap alpha matting workflow.';
  }

  let refinedAlpha;
  let unknownBandRatio = 0;
  let alphaMattingApplied = false;

  if (selectedLayer2Mode === 'alpha-matting') {
    onProgress('layer2-alpha-matting', 78, 'Layer 2: Applying 3-channel RGB trimap alpha matting');
    const matteRadius = Math.max(4, Math.min(9, Math.round(Math.max(width, height) / 260)));
    const matteRes = trimapColorAlphaMatting(rgbData, cleanedAlpha, width, height, {
      radius: matteRadius,
      eps: contrast.isLowContrast ? 0.0035 : 0.0018,
    });
    refinedAlpha = matteRes.alpha;
    unknownBandRatio = matteRes.unknownBandRatio;
    alphaMattingApplied = true;
  } else {
    onProgress('layer2-edge-refinement', 78, 'Layer 2: Applying crisp hard-edge vehicle boundary refinement');
    const edgeRadius = Math.max(2, Math.min(4, Math.round(Math.max(width, height) / 550)));
    const edgeRes = refineHardEdgeMask(rgbData, cleanedAlpha, width, height, {
      radius: edgeRadius,
      eps: 0.0015,
    });
    refinedAlpha = edgeRes.alpha;
    unknownBandRatio = edgeRes.unknownBandRatio;
    alphaMattingApplied = false;
  }

  onProgress('layer2-decontamination', 88, 'Layer 2: Removing edge halos and background color spill');
  const rgba = decontaminateEdges(rgbData, refinedAlpha, width, height, alphaMattingApplied ? 6 : 4);
  const layer2Ms = Date.now() - layer2Start;

  // ==================== TRANSPARENT PNG EXPORT & VALIDATION ====================
  onProgress('encoding-png', 94, 'Encoding full-resolution transparent PNG');
  const pngBuffer = await sharp(rgba, {
    raw: { width, height, channels: 4 },
  })
    .png({ compressionLevel: 6, adaptiveFiltering: true })
    .toBuffer();

  const validation = validateForegroundMask(refinedAlpha, width, height);
  const processingMs = Date.now() - startedAt;

  let rawMaskPngBuffer = null;
  let refinedMaskPngBuffer = null;
  if (returnDebugMasks) {
    rawMaskPngBuffer = await encodeGrayscaleMaskPng(rawAlpha, width, height);
    refinedMaskPngBuffer = await encodeGrayscaleMaskPng(refinedAlpha, width, height);
  }

  onProgress('complete', 100, 'Background removal complete');

  return {
    pngBuffer,
    rawMaskPngBuffer,
    refinedMaskPngBuffer,
    width,
    height,
    processingMs,
    modelId: MODEL_ID,
    dtype: MODEL_DTYPE,
    hardwareBackend: detectedHardware,
    contrastProfile: contrast,
    usedContrastFusion,
    usedHighResRefine,
    layer1: {
      modelId: MODEL_ID,
      dtype: MODEL_DTYPE,
      durationMs: layer1Ms,
      usedContrastFusion,
      usedHighResRefine,
    },
    layer2: {
      mode: selectedLayer2Mode,
      alphaMattingApplied,
      routingReason,
      unknownBandRatio,
      antiHaloApplied: true,
      durationMs: layer2Ms,
    },
    maskQuality: {
      confidenceScore: validation.confidenceScore,
      foregroundRatio: validation.foregroundRatio,
      transparentRatio: validation.transparentRatio,
      edgeSoftRatio: validation.edgeSoftRatio,
      interiorTranslucencyRatio: validation.interiorTranslucencyRatio,
      perimeterComplexity: validation.perimeterComplexity,
      lowConfidence: validation.lowConfidence,
      warning: validation.warning,
    },
    ...validation,
  };
}

if (parentPort) {
  parentPort.on('message', async (msg) => {
    const { id, type, buffer, options } = msg || {};
    if (type === 'warmup') {
      try {
        await getEngine();
        parentPort.postMessage({ id, ok: true, hardwareBackend: detectedHardware });
      } catch (err) {
        parentPort.postMessage({ id, ok: false, error: err.message });
      }
      return;
    }

    if (type === 'remove-bg') {
      try {
        const inputBuf = Buffer.from(buffer);
        const result = await processImagePipeline(inputBuf, options || {}, (stage, percent, detail) => {
          parentPort.postMessage({
            id,
            type: 'progress',
            stage,
            percent,
            detail,
          });
        });

        const transfers = [];
        const toAb = (buf) => {
          if (!buf) return null;
          const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
          transfers.push(ab);
          return ab;
        };

        const pngAb = toAb(result.pngBuffer);
        const rawMaskAb = toAb(result.rawMaskPngBuffer);
        const refinedMaskAb = toAb(result.refinedMaskPngBuffer);

        parentPort.postMessage(
          {
            id,
            type: 'result',
            ok: true,
            result: {
              ...result,
              pngBuffer: pngAb,
              rawMaskPngBuffer: rawMaskAb,
              refinedMaskPngBuffer: refinedMaskAb,
            },
          },
          transfers
        );
      } catch (err) {
        parentPort.postMessage({
          id,
          type: 'result',
          ok: false,
          error: err.message || 'AI inference failed.',
        });
      }
    }
  });
}

export { processImagePipeline };
