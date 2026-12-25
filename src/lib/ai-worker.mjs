import os from 'os';
import path from 'path';
import { parentPort, workerData } from 'worker_threads';
import sharp from 'sharp';
import {
  analyzeImageContrast,
  removeSmallFragments,
  guidedFilterEdgeMatting,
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
      // Automatically use NVIDIA CUDA on Linux GPU servers; default to lean CPU on desktop/VPS without discrete GPU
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
    // Prevents ONNX Runtime CPU arena from retaining multi-GB peak buffers between requests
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
    // Graceful CPU fallback if GPU provider initialization fails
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
  return resized.data; // 1-channel Uint8ClampedArray(width * height)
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

/**
 * Full 10-Stage Local AI Background Removal Pipeline:
 * 1. Validate & decode image
 * 2. Correct EXIF orientation
 * 3. Preserve original full resolution (up to 4096px)
 * 4. Analyze scene contrast (white-on-white / dark-on-dark detection)
 * 5. Global semantic neural segmentation (+ optional low-contrast normalized fusion pass)
 * 6. High-res focused subject crop refinement pass for large (>1800px) images
 * 7. Connected-component fragment cleanup (keeps mirrors/antennas/spokes intact)
 * 8. Full-resolution Fast Guided Filter edge matting
 * 9. Foreground color decontamination (removes white/black halos, keeps interior colors exact)
 * 10. Clean transparent PNG encoding & mask confidence validation
 */
async function processImagePipeline(inputBuffer) {
  const startedAt = Date.now();
  const engine = await getEngine();

  // Stages 1-3: Validate, EXIF rotate, preserve high resolution (up to 4096px)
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

  // Stage 4: Scene contrast profiling
  const contrast = analyzeImageContrast(rgbData, width, height);

  // Stage 5: Primary global semantic pass (preserves white-on-white / dark-on-dark whole subject)
  let alpha = await runSingleNeuralPass(engine, rgbData, width, height);
  let usedContrastFusion = false;

  // Adaptive dual-pass fusion ONLY for extreme low-contrast white-on-white or dark-on-dark scenes
  if (contrast.isWhiteOnWhite || contrast.isDarkOnDark) {
    try {
      const enhancedRgb = await sharp(rgbData, { raw: { width, height, channels: 3 } })
        .normalize({ lower: 2, upper: 98 })
        .sharpen({ sigma: 0.9 })
        .raw()
        .toBuffer();
      const alphaEnhanced = await runSingleNeuralPass(engine, enhancedRgb, width, height);
      const fused = new Uint8ClampedArray(alpha.length);
      for (let i = 0; i < alpha.length; i++) {
        // Conservative semantic fusion: favors higher recall on faint white-on-white edges while guarding against noise
        const primary = alpha[i];
        const boosted = alphaEnhanced[i];
        fused[i] = Math.round(primary * 0.65 + boosted * 0.35);
      }
      alpha = fused;
      usedContrastFusion = true;
    } catch {
      // Continue safely with primary mask
    }
  }

  // Stage 6: High-resolution focused crop refinement for large photos (> 1800px) where subject is < 72% of frame
  let usedHighResRefine = false;
  if (Math.max(width, height) > 1800) {
    const bbox = findForegroundBoundingBox(alpha, width, height);
    if (bbox) {
      const bw = bbox.maxX - bbox.minX;
      const bh = bbox.maxY - bbox.minY;
      const areaFrac = (bw * bh) / (width * height);
      if (areaFrac > 0.05 && areaFrac < 0.72 && bw > 200 && bh > 200) {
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

        // Feather-blend high-res focused crop mask into global mask inside the padded subject box
        const feather = Math.max(12, Math.round(Math.min(cropW, cropH) * 0.04));
        for (let cy = 0; cy < cropH; cy++) {
          const gy = top + cy;
          const wy = Math.min(1, Math.min(cy, cropH - 1 - cy) / feather);
          for (let cx = 0; cx < cropW; cx++) {
            const gx = left + cx;
            const wx = Math.min(1, Math.min(cx, cropW - 1 - cx) / feather);
            const w = wx * wy * 0.75;
            const gIdx = gy * width + gx;
            const cVal = cropAlpha[cy * cropW + cx];
            alpha[gIdx] = Math.round(alpha[gIdx] * (1 - w) + cVal * w);
          }
        }
        usedHighResRefine = true;
      }
    }
  }

  // Stage 7: Connected-component stray fragment cleanup
  alpha = removeSmallFragments(alpha, width, height);

  // Stage 8: Full-resolution edge-aware Fast Guided Filter matting
  const guideRadius = Math.max(4, Math.min(10, Math.round(Math.max(width, height) / 260)));
  alpha = guidedFilterEdgeMatting(rgbData, alpha, width, height, {
    radius: guideRadius,
    eps: contrast.isLowContrast ? 0.004 : 0.002,
  });

  // Stage 9: Foreground color decontamination (removes white/black background halos)
  const rgba = decontaminateEdges(rgbData, alpha, width, height, 5);

  // Stage 10: Clean transparent PNG encoding & output validation
  const pngBuffer = await sharp(rgba, {
    raw: { width, height, channels: 4 },
  })
    .png({ compressionLevel: 6, adaptiveFiltering: true })
    .toBuffer();

  const validation = validateForegroundMask(alpha, width, height);
  const processingMs = Date.now() - startedAt;

  return {
    pngBuffer,
    width,
    height,
    processingMs,
    modelId: MODEL_ID,
    dtype: MODEL_DTYPE,
    hardwareBackend: detectedHardware,
    contrastProfile: contrast,
    usedContrastFusion,
    usedHighResRefine,
    ...validation,
  };
}

if (parentPort) {
  parentPort.on('message', async (msg) => {
    const { id, type, buffer } = msg || {};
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
        const result = await processImagePipeline(inputBuf);
        const ab = result.pngBuffer.buffer.slice(
          result.pngBuffer.byteOffset,
          result.pngBuffer.byteOffset + result.pngBuffer.byteLength
        );
        parentPort.postMessage(
          {
            id,
            ok: true,
            result: {
              ...result,
              pngBuffer: ab,
            },
          },
          [ab]
        );
      } catch (err) {
        parentPort.postMessage({ id, ok: false, error: err.message || 'AI inference failed.' });
      }
    }
  });
}

export { processImagePipeline };
