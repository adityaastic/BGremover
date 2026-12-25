import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { getBuiltinBackgroundById } from './backgrounds';
import { FREE_MAX_DOWNLOAD_BYTES } from './customer-auth';

async function loadImageBufferFromUrl(url) {
  if (!url) return null;

  if (url.startsWith('/backgrounds/') || url.startsWith('/images/')) {
    const safePath = path.resolve(process.cwd(), 'public', url.replace(/^\/+/, ''));
    const publicRoot = path.resolve(process.cwd(), 'public');
    if (!safePath.startsWith(publicRoot + path.sep)) {
      throw new Error('Invalid local asset path.');
    }
    return fs.readFile(safePath);
  }

  if (url.startsWith('/api/uploads/')) {
    const cleanRel = decodeURIComponent(url.replace(/^\/api\/uploads\//, '').split('?')[0]);
    const uploadRoot = path.resolve(process.cwd(), process.env.LOCAL_UPLOAD_DIR || 'uploads');
    const filePath = path.resolve(uploadRoot, cleanRel);
    if (!filePath.startsWith(uploadRoot + path.sep)) {
      throw new Error('Invalid upload asset path.');
    }
    return fs.readFile(filePath);
  }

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
 * Finds the tight visible foreground bounding box & exact tire/ground contact span
 * from an RGBA PNG buffer so ground shadows and floor reflections align accurately to the wheels.
 */
async function analyzeVehicleFootprint(pngBuffer) {
  const { data, info } = await sharp(pngBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (data[(row + x) * 4 + 3] >= 48) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { minX: 0, maxX: width - 1, minY: 0, maxY: height - 1, width, height, contactMinX: 0, contactMaxX: width - 1 };
  }

  // Measure horizontal wheel contact span in the lowest 14% of the vehicle silhouette
  const vehH = maxY - minY + 1;
  const footStartY = Math.max(minY, maxY - Math.round(vehH * 0.14));
  let contactMinX = maxX;
  let contactMaxX = minX;

  for (let y = footStartY; y <= maxY; y++) {
    const row = y * width;
    for (let x = minX; x <= maxX; x++) {
      if (data[(row + x) * 4 + 3] >= 64) {
        if (x < contactMinX) contactMinX = x;
        if (x > contactMaxX) contactMaxX = x;
      }
    }
  }

  if (contactMaxX <= contactMinX) {
    contactMinX = minX;
    contactMaxX = maxX;
  }

  return { minX, maxX, minY, maxY, width, height, contactMinX, contactMaxX };
}

/**
 * Generates realistic multi-layer automotive showroom ground shadow:
 * 1) Wide soft under-chassis ambient shadow
 * 2) Tight dark contact shadow directly under the tires & lower bumper
 */
async function buildGroundShadowOverlay(canvasW, canvasH, vehRect, footprint) {
  const footCenterX =
    vehRect.left + ((footprint.contactMinX + footprint.contactMaxX) / 2);
  const footSpanW = Math.max(40, footprint.contactMaxX - footprint.contactMinX);
  const vehSpanW = Math.max(40, footprint.maxX - footprint.minX);
  const vehH = Math.max(30, footprint.maxY - footprint.minY);
  const groundY = vehRect.top + footprint.maxY;

  const ambientRx = Math.round(Math.max(vehSpanW * 0.51, footSpanW * 0.55));
  const ambientRy = Math.max(12, Math.round(vehH * 0.105));
  const contactRx = Math.round(footSpanW * 0.48);
  const contactRy = Math.max(6, Math.round(vehH * 0.048));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
    <defs>
      <radialGradient id="ambientShadow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#05070B" stop-opacity="0.54"/>
        <stop offset="55%" stop-color="#070A10" stop-opacity="0.30"/>
        <stop offset="85%" stop-color="#0A0E15" stop-opacity="0.09"/>
        <stop offset="100%" stop-color="#0A0E15" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="contactShadow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#020305" stop-opacity="0.72"/>
        <stop offset="68%" stop-color="#04060A" stop-opacity="0.46"/>
        <stop offset="100%" stop-color="#04060A" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="${Math.round(footCenterX)}" cy="${Math.round(groundY - ambientRy * 0.18)}" rx="${ambientRx}" ry="${ambientRy}" fill="url(#ambientShadow)"/>
    <ellipse cx="${Math.round(footCenterX)}" cy="${Math.round(groundY - contactRy * 0.25)}" rx="${contactRx}" ry="${contactRy}" fill="url(#contactShadow)"/>
  </svg>`;

  return sharp(Buffer.from(svg))
    .blur(Math.max(4, Math.min(18, Math.round(canvasW / 120))))
    .png()
    .toBuffer();
}

/**
 * Generates a subtle glossy showroom floor reflection directly underneath the vehicle tires/bumper
 * (vertically flipped lower silhouette, softly blurred, faded smoothly from 24% -> 0% alpha).
 */
async function buildShowroomReflectionOverlay(resizedVehicle, vehRect, footprint, canvasW, canvasH) {
  const vehW = footprint.maxX - footprint.minX + 1;
  const vehH = footprint.maxY - footprint.minY + 1;
  const stripH = Math.max(16, Math.round(vehH * 0.26));
  const extractTop = Math.max(0, footprint.maxY - stripH + 1);
  const actualStripH = Math.min(footprint.height - extractTop, stripH);
  if (actualStripH < 10 || vehW < 20) return null;

  const reflH = Math.max(12, Math.round(actualStripH * 0.65));
  const flipped = await sharp(resizedVehicle)
    .extract({ left: footprint.minX, top: extractTop, width: vehW, height: actualStripH })
    .flip()
    .resize(vehW, reflH, { fit: 'fill' })
    .blur(Math.max(2, Math.round(canvasW / 480)))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { data, info } = flipped;
  const rw = info.width;
  const rh = info.height;
  // Apply smooth vertical fade-out (max 24% opacity right under tires -> 0% down the floor)
  for (let y = 0; y < rh; y++) {
    const t = 1 - y / Math.max(1, rh - 1);
    const fade = 0.24 * Math.pow(t, 1.75);
    const rowOff = y * rw * 4;
    for (let x = 0; x < rw; x++) {
      data[rowOff + x * 4 + 3] = Math.round(data[rowOff + x * 4 + 3] * fade);
    }
  }

  const reflPng = await sharp(data, { raw: { width: rw, height: rh, channels: 4 } }).png().toBuffer();

  const left = vehRect.left + footprint.minX;
  const top = vehRect.top + footprint.maxY - Math.round(reflH * 0.14);

  const cropLeft = Math.max(0, -left);
  const cropTop = Math.max(0, -top);
  const pasteLeft = Math.max(0, left);
  const pasteTop = Math.max(0, top);
  const visW = Math.min(rw - cropLeft, canvasW - pasteLeft);
  const visH = Math.min(rh - cropTop, canvasH - pasteTop);

  if (visW <= 0 || visH <= 0) return null;

  let clipped = reflPng;
  if (cropLeft > 0 || cropTop > 0 || visW < rw || visH < rh) {
    clipped = await sharp(reflPng)
      .extract({ left: cropLeft, top: cropTop, width: visW, height: visH })
      .png()
      .toBuffer();
  }

  return { input: clipped, left: pasteLeft, top: pasteTop };
}

/**
 * Composites transparent vehicle PNG onto either transparent canvas, built-in studio/dealership
 * background, or custom uploaded background — with automatic realistic ground shadow and subtle
 * glossy showroom floor reflection when a background is active.
 */
export async function compositeVehicleImage({
  cutoutUrl,
  backgroundType = 'transparent',
  backgroundId = '',
  customBackgroundUrl = '',
  transform = { x: 0, y: 0, scale: 0.85 },
  quality = 'hd', // '500kb' | 'hd'
  format = 'png', // 'png' | 'jpeg'
  addShadow = true,
  addReflection = true,
}) {
  const cutoutBuf = await loadImageBufferFromUrl(cutoutUrl);
  if (!cutoutBuf) {
    throw new Error('Cutout image not found.');
  }

  const cutoutMeta = await sharp(cutoutBuf).metadata();
  const srcW = cutoutMeta.width || 1200;
  const srcH = cutoutMeta.height || 800;

  let canvasW = Math.max(1200, Math.min(1920, srcW));
  let canvasH = Math.round((canvasW * 9) / 16);
  let bgBuf = null;
  let presetMeta = null;

  if (backgroundType === 'transparent') {
    canvasW = srcW;
    canvasH = srcH;
  } else if (backgroundType === 'preset') {
    presetMeta = getBuiltinBackgroundById(backgroundId);
    if (presetMeta) {
      bgBuf = await loadImageBufferFromUrl(presetMeta.url);
    }
  } else if (backgroundType === 'custom' && customBackgroundUrl) {
    bgBuf = await loadImageBufferFromUrl(customBackgroundUrl);
  }

  if (bgBuf) {
    const bgMeta = await sharp(bgBuf).metadata();
    const maxW = quality === 'hd' ? 3840 : 1920;
    const maxH = quality === 'hd' ? 2400 : 1440;
    canvasW = Math.min(
      maxW,
      Math.max(1200, bgMeta.width || 1600, quality === 'hd' ? Math.min(srcW, maxW) : 0)
    );
    canvasH = Math.min(
      maxH,
      Math.max(720, Math.round((canvasW * (bgMeta.height || 900)) / (bgMeta.width || 1600)))
    );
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

  // Trim excess transparent margins when compositing onto a showroom so vehicle scale & ground shadow align tightly
  let workingCutout = cutoutBuf;
  let workW = srcW;
  let workH = srcH;
  if (bgBuf && backgroundType !== 'transparent') {
    const rawFoot = await analyzeVehicleFootprint(cutoutBuf);
    const trimW = rawFoot.maxX - rawFoot.minX + 1;
    const trimH = rawFoot.maxY - rawFoot.minY + 1;
    if (trimW > 40 && trimH > 40 && (trimW < srcW * 0.96 || trimH < srcH * 0.96)) {
      const pad = 6;
      const exLeft = Math.max(0, rawFoot.minX - pad);
      const exTop = Math.max(0, rawFoot.minY - pad);
      const exW = Math.min(srcW - exLeft, trimW + pad * 2);
      const exH = Math.min(srcH - exTop, trimH + pad * 2);
      workingCutout = await sharp(cutoutBuf)
        .extract({ left: exLeft, top: exTop, width: exW, height: exH })
        .png()
        .toBuffer();
      workW = exW;
      workH = exH;
    }
  }

  // Fit vehicle nicely inside showroom floor bounds (preserving exact aspect ratio)
  const effectiveScale = bgBuf ? scale * 0.86 : scale;
  const fitRatio = Math.min((canvasW * 0.9) / workW, (canvasH * 0.72) / workH) * effectiveScale;
  const targetW = Math.max(32, Math.round(workW * fitRatio));
  const targetH = Math.max(32, Math.round(workH * fitRatio));

  const resizedVehicle = await sharp(workingCutout)
    .resize({ width: targetW, height: targetH, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  // Seat vehicle naturally on showroom floor (slightly above bottom dealership logo bar for Dealership presets)
  const isDealershipBanner = presetMeta?.category === 'Dealership';
  const defaultFloorOffsetY = bgBuf ? (isDealershipBanner ? 0.04 : 0.09) : 0;
  const left = Math.round((canvasW - targetW) / 2 + offsetX * canvasW);
  const top = Math.round((canvasH - targetH) / 2 + (offsetY + defaultFloorOffsetY) * canvasH);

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
  const layers = [];

  if (bgBuf && backgroundType !== 'transparent') {
    basePipeline = sharp(bgBuf).rotate().resize(canvasW, canvasH, { fit: 'cover', position: 'center' });

    if (overlayBuf && (addShadow || addReflection)) {
      const footprint = await analyzeVehicleFootprint(resizedVehicle);
      const vehRect = { left, top };

      // 1. Subtle glossy showroom floor reflection (underneath the ground shadow)
      const isGlossyFloor =
        !presetMeta || ['Dealership', 'Studio', 'Architectural'].includes(presetMeta.category);
      if (addReflection && isGlossyFloor) {
        const reflLayer = await buildShowroomReflectionOverlay(
          resizedVehicle,
          vehRect,
          footprint,
          canvasW,
          canvasH
        );
        if (reflLayer) layers.push(reflLayer);
      }

      // 2. Realistic multi-layer tire contact + underbody ground shadow
      if (addShadow) {
        const shadowBuf = await buildGroundShadowOverlay(canvasW, canvasH, vehRect, footprint);
        layers.push({ input: shadowBuf, left: 0, top: 0 });
      }
    }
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
    layers.push({ input: overlayBuf, left: pasteLeft, top: pasteTop });
  }

  if (layers.length > 0) {
    basePipeline = basePipeline.composite(layers);
  }

  const rawCompositePng = await basePipeline.png().toBuffer();

  const wantsTransparent = backgroundType === 'transparent';
  const outFormat = wantsTransparent ? 'png' : format === 'png' ? 'png' : 'jpeg';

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

  const maxBytes = FREE_MAX_DOWNLOAD_BYTES;
  if (wantsTransparent) {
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
