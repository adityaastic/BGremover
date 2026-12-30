import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

const CACHE_DIR = path.resolve(
  process.cwd(),
  process.env.AUTOCUT_MODEL_CACHE_DIR || '.models-cache',
  'car-glass-seg'
);
const DEFAULT_ONNX_PATH = path.join(CACHE_DIR, 'mitbersh_parts.onnx');
const FALLBACK_ONNX_PATH = path.join(CACHE_DIR, 'shanexf_yolo11s.onnx');

// 33 side-aware automotive part classes from mitbersh/car-parts-segmentation (YOLO26s-seg)
const MITBERSH_NAMES = {
  0: 'back-bumper',
  1: 'back-windshield',
  2: 'front-bumper',
  3: 'grille',
  4: 'hood',
  5: 'left_back-door',
  6: 'left_back-wheel',
  7: 'left_back-window',
  8: 'left_fender',
  9: 'left_front-door',
  10: 'left_front-wheel',
  11: 'left_front-window',
  12: 'left_headlight',
  13: 'left_mirror',
  14: 'left_quarter-panel',
  15: 'left_rocker-panel',
  16: 'left_tail-light',
  17: 'license-plate',
  18: 'right_back-door',
  19: 'right_back-wheel',
  20: 'right_back-window',
  21: 'right_fender',
  22: 'right_front-door',
  23: 'right_front-wheel',
  24: 'right_front-window',
  25: 'right_headlight',
  26: 'right_mirror',
  27: 'right_quarter-panel',
  28: 'right_rocker-panel',
  29: 'right_tail-light',
  30: 'roof',
  31: 'trunk',
  32: 'windshield',
};

let cachedSession = null;
let cachedNames = MITBERSH_NAMES;
let downloadPromise = null;

const S3_MODEL_KEY = process.env.CAR_GLASS_MODEL_S3_KEY || 'models/car-glass-seg/mitbersh_parts.onnx';

async function ensureGlassModelOnDisk() {
  if (fs.existsSync(DEFAULT_ONNX_PATH)) return DEFAULT_ONNX_PATH;
  if (fs.existsSync(FALLBACK_ONNX_PATH)) return FALLBACK_ONNX_PATH;

  if (!downloadPromise) {
    downloadPromise = (async () => {
      await fs.promises.mkdir(CACHE_DIR, { recursive: true });
      const tmpPath = `${DEFAULT_ONNX_PATH}.tmp_${Date.now()}`;

      try {
        // 1. Auto-download from configured S3 / Cloudflare R2 bucket (works automatically on deployed servers!)
        if (process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY) {
          const { S3Client, GetObjectCommand } = await import('@aws-sdk/client-s3');
          const client = new S3Client({
            region: process.env.S3_REGION || 'auto',
            endpoint: process.env.S3_ENDPOINT || undefined,
            forcePathStyle: Boolean(process.env.S3_ENDPOINT),
            credentials: {
              accessKeyId: process.env.S3_ACCESS_KEY_ID,
              secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
            },
          });
          const resp = await client.send(
            new GetObjectCommand({
              Bucket: process.env.S3_BUCKET,
              Key: S3_MODEL_KEY,
            })
          );
          const chunks = [];
          for await (const chunk of resp.Body) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const buf = Buffer.concat(chunks);
          if (buf.length > 1000000) {
            await fs.promises.writeFile(tmpPath, buf);
            await fs.promises.rename(tmpPath, DEFAULT_ONNX_PATH);
            return DEFAULT_ONNX_PATH;
          }
        }

        // 2. Optional direct HTTPS URL fallback (CAR_GLASS_MODEL_URL)
        const directUrl =
          process.env.CAR_GLASS_MODEL_URL ||
          (process.env.S3_PUBLIC_BASE_URL
            ? `${process.env.S3_PUBLIC_BASE_URL.replace(/\/$/, '')}/${S3_MODEL_KEY}`
            : '');
        if (directUrl && /^https?:\/\//i.test(directUrl)) {
          const res = await fetch(directUrl);
          if (res.ok) {
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length > 1000000) {
              await fs.promises.writeFile(tmpPath, buf);
              await fs.promises.rename(tmpPath, DEFAULT_ONNX_PATH);
              return DEFAULT_ONNX_PATH;
            }
          }
        }
      } catch (err) {
        await fs.promises.unlink(tmpPath).catch(() => {});
        throw err;
      }

      throw new Error(
        `Car glass segmentation ONNX model not found locally or in S3 (${S3_MODEL_KEY}).`
      );
    })().finally(() => {
      downloadPromise = null;
    });
  }

  return downloadPromise;
}

async function getGlassSession() {
  if (cachedSession) return { session: cachedSession, names: cachedNames };

  const ort = require('onnxruntime-node');
  const modelPath = await ensureGlassModelOnDisk();

  const namesFile = modelPath.replace(/\.onnx$/i, '_names.json');
  if (fs.existsSync(namesFile)) {
    try {
      cachedNames = JSON.parse(fs.readFileSync(namesFile, 'utf8'));
    } catch {
      cachedNames = MITBERSH_NAMES;
    }
  }

  cachedSession = await ort.InferenceSession.create(modelPath, {
    executionProviders: ['cpu'],
  });
  return { session: cachedSession, names: cachedNames };
}

function nmsByClass(dets, iouThresh = 0.45) {
  dets.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const d of dets) {
    let suppress = false;
    for (const k of kept) {
      if (k.cls !== d.cls) continue;
      const ix1 = Math.max(d.x1, k.x1);
      const iy1 = Math.max(d.y1, k.y1);
      const ix2 = Math.min(d.x2, k.x2);
      const iy2 = Math.min(d.y2, k.y2);
      const inter = Math.max(0, ix2 - ix1) * Math.max(0, iy2 - iy1);
      const areaD = Math.max(1, (d.x2 - d.x1) * (d.y2 - d.y1));
      const areaK = Math.max(1, (k.x2 - k.x1) * (k.y2 - k.y1));
      const union = areaD + areaK - inter;
      if (union > 0 && inter / union > iouThresh) {
        suppress = true;
        break;
      }
    }
    if (!suppress) kept.push(d);
  }
  return kept;
}

function dilateBinary(src, w, h, radius) {
  if (radius <= 0) return src;
  const tmp = new Uint8Array(w * h);
  const dst = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let mx = 0;
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      for (let xx = x0; xx <= x1; xx++) {
        if (src[row + xx] > mx) mx = src[row + xx];
      }
      tmp[row + x] = mx;
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      let mx = 0;
      for (let yy = y0; yy <= y1; yy++) {
        if (tmp[yy * w + x] > mx) mx = tmp[yy * w + x];
      }
      dst[y * w + x] = mx;
    }
  }
  return dst;
}

function erodeMask(src, w, h, radius) {
  if (radius <= 0) return src;
  const tmp = new Uint8Array(w * h);
  const dst = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let mn = 255;
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      for (let xx = x0; xx <= x1; xx++) {
        if (src[row + xx] < mn) mn = src[row + xx];
      }
      tmp[row + x] = mn;
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      let mn = 255;
      for (let yy = y0; yy <= y1; yy++) {
        if (tmp[yy * w + x] < mn) mn = tmp[yy * w + x];
      }
      dst[y * w + x] = mn;
    }
  }
  return dst;
}

/**
 * Generates an independent multi-zone automotive glass mask PNG aligned 1:1 with the vehicle cutout.
 *
 * Mask PNG channel convention (RGBA):
 *  - R channel (0..255): Front glass zone (windshield + front side windows -> lighter smoke tint)
 *  - G channel (0..255): Rear glass zone (rear side windows + quarter glass + rear windshield -> darker privacy tint)
 *  - B channel (0..255): Reserved (0)
 *  - A channel (0..255): Combined glass opacity = max(R, G)
 *
 * Explicitly excludes:
 *  - Side mirror housings (left_mirror / right_mirror, dilated for crisp housing protection)
 *  - Non-glass car body panels (hood, doors, fenders, roof, trunk, wheels, bumpers, lights)
 *  - Pixels outside the BiRefNet vehicle cutout alpha
 */
export async function segmentCarGlassMask(originalBuffer, cutoutBuffer = null) {
  const startedAt = Date.now();
  const ort = require('onnxruntime-node');
  const { session, names } = await getGlassSession();

  // Determine exact target dimensions matching the cutout (or EXIF-normalized original)
  const targetMeta = cutoutBuffer
    ? await sharp(cutoutBuffer).metadata()
    : await sharp(originalBuffer).rotate().metadata();
  const outW = targetMeta.width || 1200;
  const outH = targetMeta.height || 800;

  // Prepare 640x640 letterboxed RGB input for YOLO-seg
  const imgSize = 640;
  const scale = Math.min(imgSize / outW, imgSize / outH);
  const nw = Math.max(32, Math.round(outW * scale));
  const nh = Math.max(32, Math.round(outH * scale));
  const padX = Math.floor((imgSize - nw) / 2);
  const padY = Math.floor((imgSize - nh) / 2);

  // Feed the original photo (with EXIF rotation) into the car-parts segmenter so natural context is intact
  const letterboxRgb = await sharp(originalBuffer)
    .rotate()
    .resize(nw, nh)
    .extend({
      top: padY,
      bottom: imgSize - nh - padY,
      left: padX,
      right: imgSize - nw - padX,
      background: { r: 114, g: 114, b: 114 },
    })
    .removeAlpha()
    .toColorspace('srgb')
    .raw()
    .toBuffer();

  const plane = imgSize * imgSize;
  const f32 = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    f32[i] = letterboxRgb[i * 3] / 255;
    f32[plane + i] = letterboxRgb[i * 3 + 1] / 255;
    f32[2 * plane + i] = letterboxRgb[i * 3 + 2] / 255;
  }

  const out = await session.run({
    [session.inputNames[0]]: new ort.Tensor('float32', f32, [1, 3, imgSize, imgSize]),
  });

  const out0 = out[session.outputNames[0]]; // [1, 4 + nc + 32, N]
  const out1 = out[session.outputNames[1]]; // [1, 32, mh, mw]
  const [, ch, N] = out0.dims;
  const [, nm, mh, mw] = out1.dims;
  const nc = ch - 4 - nm;

  const isFrontGlass = (c) => c === 'windshield' || c.includes('front-window') || c === 'front_glass';
  const isRearGlass = (c) => c === 'back-windshield' || c.includes('back-window') || c === 'back_glass';
  const isMirror = (c) => c.includes('mirror');
  const isSolidBody = (c) =>
    c === 'hood' ||
    c === 'roof' ||
    c === 'trunk' ||
    c.includes('bumper') ||
    c.includes('fender') ||
    c.includes('door') ||
    c.includes('quarter-panel') ||
    c.includes('rocker-panel') ||
    c.includes('wheel') ||
    c.includes('headlight') ||
    c.includes('tail-light') ||
    c === 'grille';

  const dets = [];
  for (let i = 0; i < N; i++) {
    let bestC = -1;
    let bestS = 0.25;
    for (let c = 0; c < nc; c++) {
      const s = out0.data[(4 + c) * N + i];
      if (s > bestS) {
        bestS = s;
        bestC = c;
      }
    }
    if (bestC < 0) continue;
    const cls = names[String(bestC)] || String(bestC);

    // Require slightly higher confidence on angled edge windshields to reject thin A-pillar/spoiler false positives
    const minScore =
      cls === 'windshield' || cls === 'back-windshield'
        ? 0.48
        : isFrontGlass(cls) || isRearGlass(cls)
          ? 0.34
          : isMirror(cls)
            ? 0.28
            : 0.42;
    if (bestS < minScore) continue;

    const cx = out0.data[0 * N + i];
    const cy = out0.data[1 * N + i];
    const bw = out0.data[2 * N + i];
    const bh = out0.data[3 * N + i];

    // Reject ultra-thin slivers on side profiles (e.g., 12px wide windshield sliver on pure side view)
    if ((cls === 'windshield' || cls === 'back-windshield') && bw < imgSize * 0.08 && bestS < 0.85) {
      continue;
    }

    const coeff = new Float32Array(nm);
    for (let k = 0; k < nm; k++) coeff[k] = out0.data[(4 + nc + k) * N + i];
    dets.push({
      cls,
      score: bestS,
      x1: cx - bw / 2,
      y1: cy - bh / 2,
      x2: cx + bw / 2,
      y2: cy + bh / 2,
      coeff,
    });
  }

  const kept = nmsByClass(dets, 0.45);
  const proto = out1.data;

  const frontMask = new Float32Array(mh * mw);
  const rearMask = new Float32Array(mh * mw);
  const mirrorMask = new Float32Array(mh * mw);
  const solidMask = new Float32Array(mh * mw);

  const detectedParts = [];

  for (const d of kept) {
    let target = null;
    if (isFrontGlass(d.cls)) {
      target = frontMask;
      detectedParts.push({ part: d.cls, zone: 'front', score: Number(d.score.toFixed(3)) });
    } else if (isRearGlass(d.cls)) {
      target = rearMask;
      detectedParts.push({ part: d.cls, zone: 'rear', score: Number(d.score.toFixed(3)) });
    } else if (isMirror(d.cls)) {
      target = mirrorMask;
      detectedParts.push({ part: d.cls, zone: 'mirror', score: Number(d.score.toFixed(3)) });
    } else if (isSolidBody(d.cls)) {
      target = solidMask;
    }
    if (!target) continue;

    const mx1 = Math.max(0, Math.floor((d.x1 / imgSize) * mw));
    const my1 = Math.max(0, Math.floor((d.y1 / imgSize) * mh));
    const mx2 = Math.min(mw - 1, Math.ceil((d.x2 / imgSize) * mw));
    const my2 = Math.min(mh - 1, Math.ceil((d.y2 / imgSize) * mh));

    for (let y = my1; y <= my2; y++) {
      for (let x = mx1; x <= mx2; x++) {
        let sum = 0;
        const pix = y * mw + x;
        for (let k = 0; k < nm; k++) {
          sum += d.coeff[k] * proto[k * mh * mw + pix];
        }
        const prob = 1 / (1 + Math.exp(-sum));
        // Weight slightly by detection score for body vs glass competition
        const weighted = target === solidMask ? prob * Math.min(1, d.score * 1.05) : prob;
        if (weighted > target[pix]) target[pix] = weighted;
      }
    }
  }

  // Protect the exact side-mirror housing (no wide proto dilation so glass right behind the mirror shows the new BG!)
  const mirrorBin = new Uint8Array(mh * mw);
  for (let i = 0; i < mh * mw; i++) {
    mirrorBin[i] = mirrorMask[i] >= 0.44 ? 255 : 0;
  }

  // Clean front & rear glass channels at prototype resolution
  const protoRgb = Buffer.alloc(mh * mw * 3);
  for (let i = 0; i < mh * mw; i++) {
    if (mirrorBin[i] > 0) continue;

    let f = frontMask[i];
    let r = rearMask[i];
    const s = solidMask[i];

    // If a strong solid body panel (hood/door/spoiler/fender) strongly dominates a weak glass bleed, suppress it
    if (s > 0.68 && f < 0.72) f *= Math.max(0, 1 - (s - 0.5) * 2);
    if (s > 0.68 && r < 0.72) r *= Math.max(0, 1 - (s - 0.5) * 2);

    // Resolve front vs rear overlap cleanly so each pane gets one consistent tint
    if (f >= r && f >= 0.44) {
      protoRgb[i * 3] = Math.min(255, Math.round(Math.min(1, (f - 0.40) / 0.30) * 255));
    } else if (r > f && r >= 0.44) {
      protoRgb[i * 3 + 1] = Math.min(255, Math.round(Math.min(1, (r - 0.40) / 0.30) * 255));
    }
  }

  // Upscale 3-channel mask cleanly back to exact original/cutout dimensions
  // (Must use two separate sharp instances: chaining .resize().extract().resize() in one pipeline overrides the first resize!)
  const letterboxMaskRgb = await sharp(protoRgb, { raw: { width: mw, height: mh, channels: 3 } })
    .resize(imgSize, imgSize, { kernel: 'cubic' })
    .raw()
    .toBuffer();

  const fullMaskRgb = await sharp(letterboxMaskRgb, {
    raw: { width: imgSize, height: imgSize, channels: 3 },
  })
    .extract({ left: padX, top: padY, width: nw, height: nh })
    .resize(outW, outH, { kernel: 'cubic', fit: 'fill' })
    .raw()
    .toBuffer();

  // Clip strictly inside the cutout silhouette (eroded slightly at outer edge so window roof trim stays solid)
  let cutAlpha = null;
  if (cutoutBuffer) {
    const cutRaw = await sharp(cutoutBuffer)
      .resize(outW, outH, { fit: 'fill' })
      .ensureAlpha()
      .raw()
      .toBuffer();
    const binCut = new Uint8Array(outW * outH);
    for (let i = 0; i < outW * outH; i++) {
      binCut[i] = cutRaw[i * 4 + 3] >= 160 ? 255 : 0;
    }
    const trimPx = Math.max(2, Math.round(Math.max(outW, outH) / 480));
    cutAlpha = erodeMask(binCut, outW, outH, trimPx);
  }

  // Also sample original image to protect bright exterior metallic paint / chrome roof rails right at mask edges
  const origRgb = await sharp(originalBuffer)
    .rotate()
    .resize(outW, outH, { fit: 'fill' })
    .removeAlpha()
    .toColorspace('srgb')
    .raw()
    .toBuffer();

  const outRgba = Buffer.alloc(outW * outH * 4);
  let glassPixelCount = 0;
  let frontPixelCount = 0;
  let rearPixelCount = 0;

  // Estimate exterior car body paint color from lower-middle cutout pixels (for gentle edge-leak guard)
  for (let i = 0; i < outW * outH; i++) {
    if (cutAlpha && cutAlpha[i] === 0) continue;

    let fVal = fullMaskRgb[i * 3];
    let rVal = fullMaskRgb[i * 3 + 1];
    if (fVal < 28 && rVal < 28) continue;

    // Preserve crisp black frit / rubber seals right at the weak outer fringe of the mask
    const r0 = origRgb[i * 3];
    const g0 = origRgb[i * 3 + 1];
    const b0 = origRgb[i * 3 + 2];
    const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;

    // Keep very soft boundary values sharp (suppress hazy < 55 fringes over dark trim)
    if (fVal < 55 && lum < 0.22) fVal = 0;
    if (rVal < 55 && lum < 0.22) rVal = 0;

    const aVal = Math.max(fVal, rVal);
    if (aVal < 24) continue;

    outRgba[i * 4] = fVal;
    outRgba[i * 4 + 1] = rVal;
    outRgba[i * 4 + 2] = 0;
    outRgba[i * 4 + 3] = aVal;

    glassPixelCount++;
    if (fVal >= rVal) frontPixelCount++;
    else rearPixelCount++;
  }

  // Slight 1.2px smooth feather so glass transitions seamlessly into window seals/pillars
  const maskPngBuffer = await sharp(outRgba, {
    raw: { width: outW, height: outH, channels: 4 },
  })
    .blur(1.1)
    .png({ compressionLevel: 6 })
    .toBuffer();

  return {
    maskPngBuffer,
    width: outW,
    height: outH,
    processingMs: Date.now() - startedAt,
    glassCoveragePct: Number(((glassPixelCount / Math.max(1, outW * outH)) * 100).toFixed(2)),
    frontCoveragePct: Number(((frontPixelCount / Math.max(1, outW * outH)) * 100).toFixed(2)),
    rearCoveragePct: Number(((rearPixelCount / Math.max(1, outW * outH)) * 100).toFixed(2)),
    detectedParts,
  };
}
