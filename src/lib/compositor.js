import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { getBuiltinBackgroundById } from './backgrounds';
import { FREE_MAX_DOWNLOAD_BYTES } from './customer-auth';

async function loadImageBufferFromUrl(url) {
  if (!url) return null;

  // Local public path (e.g. /backgrounds/obsidian-showroom.png)
  if (url.startsWith('/backgrounds/') || url.startsWith('/images/')) {
    const safePath = path.resolve(process.cwd(), 'public', url.replace(/^\/+/, ''));
    const publicRoot = path.resolve(process.cwd(), 'public');
    if (!safePath.startsWith(publicRoot + path.sep)) {
      throw new Error('Invalid local asset path.');
    }
    return fs.readFile(safePath);
  }

  // Local signed upload URL (/api/uploads/<folder>/<file>?...)
  if (url.startsWith('/api/uploads/')) {
    const cleanRel = decodeURIComponent(url.replace(/^\/api\/uploads\//, '').split('?')[0]);
    const uploadRoot = path.resolve(process.cwd(), process.env.LOCAL_UPLOAD_DIR || 'uploads');
    const filePath = path.resolve(uploadRoot, cleanRel);
    if (!filePath.startsWith(uploadRoot + path.sep)) {
      throw new Error('Invalid upload asset path.');
    }
    return fs.readFile(filePath);
  }

  // Remote HTTPS asset (Cloudflare R2 / S3 / public URL)
  if (/^https?:\/\//i.test(url)) {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch remote image (${res.status}).`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  throw new Error('Unsupported image URL format.');
}

/**
 * Composites transparent vehicle PNG onto either transparent canvas, built-in studio background,
 * or custom uploaded background, preserving exact vehicle aspect ratio (no distortion).
 *
 * transform: { x: -0.5..0.5 (fraction of canvas width), y: -0.5..0.5, scale: 0.25..1.5 }
 */
export async function compositeVehicleImage({
  cutoutUrl,
  backgroundType = 'transparent',
  backgroundId = '',
  customBackgroundUrl = '',
  transform = { x: 0, y: 0, scale: 0.85 },
  quality = 'hd', // '500kb' | 'hd'
  format = 'png', // 'png' | 'jpeg'
}) {
  const cutoutBuf = await loadImageBufferFromUrl(cutoutUrl);
  if (!cutoutBuf) {
    throw new Error('Cutout image not found.');
  }

  const cutoutMeta = await sharp(cutoutBuf).metadata();
  const srcW = cutoutMeta.width || 1200;
  const srcH = cutoutMeta.height || 800;

  // Determine canvas size
  let canvasW = Math.max(1200, Math.min(1920, srcW));
  let canvasH = Math.round((canvasW * 9) / 16);
  let bgBuf = null;

  if (backgroundType === 'transparent') {
    canvasW = srcW;
    canvasH = srcH;
  } else if (backgroundType === 'preset') {
    const preset = getBuiltinBackgroundById(backgroundId);
    if (preset) {
      bgBuf = await loadImageBufferFromUrl(preset.url);
    }
  } else if (backgroundType === 'custom' && customBackgroundUrl) {
    bgBuf = await loadImageBufferFromUrl(customBackgroundUrl);
  }

  if (bgBuf) {
    const bgMeta = await sharp(bgBuf).metadata();
    const maxW = quality === 'hd' ? 3840 : 1920;
    const maxH = quality === 'hd' ? 2400 : 1440;
    canvasW = Math.min(maxW, Math.max(1200, bgMeta.width || 1600, quality === 'hd' ? Math.min(srcW, maxW) : 0));
    canvasH = Math.min(maxH, Math.max(720, Math.round((canvasW * (bgMeta.height || 900)) / (bgMeta.width || 1600))));
  }

  const scale = Math.max(0.25, Math.min(1.6, Number(transform?.scale ?? 0.85)));
  const offsetX = Math.max(-0.5, Math.min(0.5, Number(transform?.x ?? 0)));
  const offsetY = Math.max(-0.5, Math.min(0.5, Number(transform?.y ?? 0)));

  // Fast path: untouched transparent HD export preserves 100% exact original full-resolution cutout pixels
  if (
    backgroundType === 'transparent' &&
    quality === 'hd' &&
    Math.abs(offsetX) < 0.001 &&
    Math.abs(offsetY) < 0.001 &&
    Math.abs(scale - 0.85) < 0.01
  ) {
    return {
      buffer: cutoutBuf,
      mimeType: 'image/png',
      ext: 'png',
      width: srcW,
      height: srcH,
    };
  }

  // Preserve vehicle aspect ratio strictly (fit inside scaled bounding box)
  const fitRatio = Math.min(canvasW / srcW, canvasH / srcH) * scale;
  const targetW = Math.max(32, Math.round(srcW * fitRatio));
  const targetH = Math.max(32, Math.round(srcH * fitRatio));

  const resizedVehicle = await sharp(cutoutBuf)
    .resize({ width: targetW, height: targetH, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  const left = Math.round((canvasW - targetW) / 2 + offsetX * canvasW);
  const top = Math.round((canvasH - targetH) / 2 + offsetY * canvasH);

  // Crop vehicle overlay if it extends beyond canvas bounds so sharp.composite never errors
  const cropLeft = Math.max(0, -left);
  const cropTop = Math.max(0, -top);
  const pasteLeft = Math.max(0, left);
  const pasteTop = Math.max(0, top);
  const visW = Math.min(targetW - cropLeft, canvasW - pasteLeft);
  const visH = Math.min(targetH - cropTop, canvasH - pasteTop);

  let overlayBuf = resizedVehicle;
  if (visW <= 0 || visH <= 0) {
    overlayBuf = null;
  } else if (cropLeft > 0 || cropTop > 0 || visW < targetW || visH < targetH) {
    overlayBuf = await sharp(resizedVehicle)
      .extract({ left: cropLeft, top: cropTop, width: visW, height: visH })
      .png()
      .toBuffer();
  }

  let basePipeline;
  if (bgBuf && backgroundType !== 'transparent') {
    basePipeline = sharp(bgBuf).rotate().resize(canvasW, canvasH, { fit: 'cover', position: 'center' });
  } else {
    basePipeline = sharp({
      create: {
        width: canvasW,
        height: canvasH,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    });
  }

  if (overlayBuf) {
    basePipeline = basePipeline.composite([{ input: overlayBuf, left: pasteLeft, top: pasteTop }]);
  }

  const rawCompositePng = await basePipeline.png().toBuffer();

  const wantsTransparent = backgroundType === 'transparent';
  const outFormat = wantsTransparent ? 'png' : format === 'png' ? 'png' : 'jpeg';

  // HD export
  if (quality === 'hd') {
    if (outFormat === 'png') {
      return {
        buffer: rawCompositePng,
        mimeType: 'image/png',
        ext: 'png',
        width: canvasW,
        height: canvasH,
      };
    }
    const jpgBuf = await sharp(rawCompositePng)
      .flatten({ background: '#0B0E14' })
      .jpeg({ quality: 93, mozjpeg: true })
      .toBuffer();
    return {
      buffer: jpgBuf,
      mimeType: 'image/jpeg',
      ext: 'jpg',
      width: canvasW,
      height: canvasH,
    };
  }

  // Strictly enforce <= 500 KB (512,000 bytes) for Free tier downloads
  const maxBytes = FREE_MAX_DOWNLOAD_BYTES;
  if (wantsTransparent) {
    // Palette-quantized PNG + progressive scaling to keep genuine transparency <= 500 KB
    let scaleStep = 1.0;
    for (let attempt = 0; attempt < 8; attempt++) {
      const w = Math.max(360, Math.round(canvasW * scaleStep));
      const candidate = await sharp(rawCompositePng)
        .resize({ width: w, withoutEnlargement: true })
        .png({ palette: true, quality: Math.max(55, 92 - attempt * 6), compressionLevel: 9 })
        .toBuffer();
      if (candidate.length <= maxBytes) {
        const meta = await sharp(candidate).metadata();
        return {
          buffer: candidate,
          mimeType: 'image/png',
          ext: 'png',
          width: meta.width || w,
          height: meta.height || canvasH,
        };
      }
      scaleStep *= 0.82;
    }
    const fallback = await sharp(rawCompositePng)
      .resize({ width: 540, withoutEnlargement: true })
      .png({ palette: true, quality: 60, compressionLevel: 9 })
      .toBuffer();
    return {
      buffer: fallback,
      mimeType: 'image/png',
      ext: 'png',
      width: 540,
      height: Math.round((540 * canvasH) / canvasW),
    };
  }

  // Opaque composite: optimize JPEG quality and dimensions until <= 500 KB
  const qualities = [86, 78, 70, 62, 54];
  let scaleStep = 1.0;
  for (let s = 0; s < 5; s++) {
    const w = Math.max(640, Math.round(canvasW * scaleStep));
    for (const q of qualities) {
      const candidate = await sharp(rawCompositePng)
        .resize({ width: w, withoutEnlargement: true })
        .flatten({ background: '#0B0E14' })
        .jpeg({ quality: q, mozjpeg: true })
        .toBuffer();
      if (candidate.length <= maxBytes) {
        const meta = await sharp(candidate).metadata();
        return {
          buffer: candidate,
          mimeType: 'image/jpeg',
          ext: 'jpg',
          width: meta.width || w,
          height: meta.height || canvasH,
        };
      }
    }
    scaleStep *= 0.8;
  }

  const finalSmall = await sharp(rawCompositePng)
    .resize({ width: 720, withoutEnlargement: true })
    .flatten({ background: '#0B0E14' })
    .jpeg({ quality: 55, mozjpeg: true })
    .toBuffer();
  return {
    buffer: finalSmall,
    mimeType: 'image/jpeg',
    ext: 'jpg',
    width: 720,
    height: Math.round((720 * canvasH) / canvasW),
  };
}
