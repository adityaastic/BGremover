import path from 'path';
import fs from 'fs';
import sharp from 'sharp';

export const AI_MODEL_ID = process.env.AUTOCUT_MODEL_ID || 'onnx-community/ormbg-ONNX';
export const AI_MODEL_CACHE_DIR = path.resolve(
  process.cwd(),
  process.env.AUTOCUT_MODEL_CACHE_DIR || '.models-cache'
);

async function getEngine() {
  if (global._autoCutBgEngine) {
    return global._autoCutBgEngine;
  }

  if (!global._autoCutBgEnginePromise) {
    global._autoCutBgEnginePromise = (async () => {
      const { AutoModel, AutoProcessor, RawImage, env } = await import('@huggingface/transformers');
      env.cacheDir = AI_MODEL_CACHE_DIR;
      env.allowLocalModels = true;

      const [model, processor] = await Promise.all([
        AutoModel.from_pretrained(AI_MODEL_ID, { dtype: 'fp32' }),
        AutoProcessor.from_pretrained(AI_MODEL_ID),
      ]);

      const engine = { model, processor, RawImage };
      global._autoCutBgEngine = engine;
      return engine;
    })().catch((err) => {
      global._autoCutBgEnginePromise = null;
      throw err;
    });
  }

  return global._autoCutBgEnginePromise;
}

export function getAiModelStatus() {
  const cachedDir = path.join(AI_MODEL_CACHE_DIR, ...AI_MODEL_ID.split('/'));
  const cached = fs.existsSync(cachedDir);
  return {
    modelId: AI_MODEL_ID,
    engine: 'local-onnx-cpu',
    loaded: Boolean(global._autoCutBgEngine),
    cached,
  };
}

/**
 * Runs genuine local neural network background removal (ORMBG ONNX) on CPU.
 * Returns a transparent RGBA PNG buffer matching the oriented source dimensions.
 */
export async function removeBackgroundLocal(inputBuffer) {
  const startedAt = Date.now();

  // Normalize EXIF orientation and cap ultra-huge inputs at 2400px longest side for responsive server memory
  const normalized = await sharp(inputBuffer)
    .rotate()
    .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
    .removeAlpha()
    .toColorspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { data: rgbData, info } = normalized;
  const { width, height, channels } = info;

  const { model, processor, RawImage } = await getEngine();

  // Construct RawImage directly from normalized sRGB pixels
  const rawImg = new RawImage(new Uint8ClampedArray(rgbData), width, height, channels);

  const { pixel_values } = await processor(rawImg);
  const outputs = await model({ pixel_values });
  const alphaTensor = outputs.alphas || outputs.output || outputs[Object.keys(outputs)[0]];

  if (!alphaTensor) {
    throw new Error('Local AI model did not return an alpha matte tensor.');
  }

  const maskImg = await RawImage.fromTensor(alphaTensor[0].mul(255).to('uint8')).resize(
    width,
    height
  );

  // Merge original sRGB pixels with predicted alpha matte into crisp RGBA PNG
  const pixelCount = width * height;
  const rgba = Buffer.allocUnsafe(pixelCount * 4);
  let transparentPixels = 0;

  for (let i = 0; i < pixelCount; i++) {
    const srcIdx = i * channels;
    const dstIdx = i * 4;
    const alpha = maskImg.data[i];
    rgba[dstIdx] = rgbData[srcIdx];
    rgba[dstIdx + 1] = rgbData[srcIdx + 1];
    rgba[dstIdx + 2] = rgbData[srcIdx + 2];
    rgba[dstIdx + 3] = alpha;
    if (alpha < 25) transparentPixels++;
  }

  const pngBuffer = await sharp(rgba, {
    raw: { width, height, channels: 4 },
  })
    .png({ compressionLevel: 7, adaptiveFiltering: true })
    .toBuffer();

  const processingMs = Date.now() - startedAt;
  const transparentRatio = Math.round((transparentPixels / Math.max(1, pixelCount)) * 1000) / 10;

  return {
    pngBuffer,
    width,
    height,
    processingMs,
    modelId: AI_MODEL_ID,
    transparentRatio,
  };
}
