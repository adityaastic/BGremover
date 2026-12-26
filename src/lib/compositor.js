import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { getBuiltinBackgroundById } from './backgrounds';
import { FREE_MAX_DOWNLOAD_BYTES } from './customer-auth';

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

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
 * Analyzes exact visible bounding box AND individual ground-contact wheel spans
 * so shadows and reflections hug the actual tires and undercarriage realistically.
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
    return {
      minX: 0,
      maxX: width - 1,
      minY: 0,
      maxY: height - 1,
      width,
      height,
      contactMinX: 0,
      contactMaxX: width - 1,
      wheelClusters: [],
    };
  }

  const vehH = maxY - minY + 1;
  const footStartY = Math.max(minY, maxY - Math.round(vehH * 0.14));
  let contactMinX = maxX;
  let contactMaxX = minX;

  // Per-column lowest visible pixel inside the bottom 12% to locate wheel touchpoints
  const wheelZoneY = Math.max(minY, maxY - Math.round(vehH * 0.09));
  const touchedCols = new Uint8Array(width);

  for (let y = footStartY; y <= maxY; y++) {
    const row = y * width;
    for (let x = minX; x <= maxX; x++) {
      if (data[(row + x) * 4 + 3] >= 64) {
        if (x < contactMinX) contactMinX = x;
        if (x > contactMaxX) contactMaxX = x;
        if (y >= wheelZoneY) touchedCols[x] = 1;
      }
    }
  }

  if (contactMaxX <= contactMinX) {
    contactMinX = minX;
    contactMaxX = maxX;
  }

  // Group horizontal wheel-contact columns into distinct tire contact clusters
  const wheelClusters = [];
  let inRun = false;
  let runStart = 0;
  for (let x = minX; x <= maxX; x++) {
    if (touchedCols[x] && !inRun) {
      inRun = true;
      runStart = x;
    } else if (!touchedCols[x] && inRun) {
      inRun = false;
      if (x - runStart >= 6) {
        wheelClusters.push({ startX: runStart, endX: x - 1, cx: Math.round((runStart + x - 1) / 2), w: x - runStart });
      }
    }
  }
  if (inRun && maxX - runStart >= 6) {
    wheelClusters.push({ startX: runStart, endX: maxX, cx: Math.round((runStart + maxX) / 2), w: maxX - runStart });
  }

  return { minX, maxX, minY, maxY, width, height, contactMinX, contactMaxX, wheelClusters };
}

/**
 * Subtle ambient lighting & exposure harmonization so a vehicle photographed outdoors
 * integrates naturally into darker or brighter studio showrooms without altering paint hue.
 */
async function harmonizeVehicleLighting(vehiclePng, bgBuf) {
  try {
    const [bgStats, vehStats] = await Promise.all([
      sharp(bgBuf).resize(64, 64, { fit: 'cover' }).removeAlpha().stats(),
      sharp(vehiclePng).resize(64, 64, { fit: 'inside' }).removeAlpha().stats(),
    ]);

    const bgLum =
      (0.299 * bgStats.channels[0].mean +
        0.587 * bgStats.channels[1].mean +
        0.114 * bgStats.channels[2].mean) /
      255;
    const vehLum =
      (0.299 * vehStats.channels[0].mean +
        0.587 * vehStats.channels[1].mean +
        0.114 * vehStats.channels[2].mean) /
      255;

    // Gentle exposure nudge (capped strictly to +/- 7% so white/black vehicles never shift artificially)
    const diff = bgLum - vehLum;
    const brightness = Math.max(0.93, Math.min(1.06, 1 + diff * 0.14));
    const saturation = bgLum < 0.25 ? 0.96 : 1.01;

    if (Math.abs(brightness - 1) < 0.015 && Math.abs(saturation - 1) < 0.015) {
      return vehiclePng;
    }

    return sharp(vehiclePng).modulate({ brightness, saturation }).png().toBuffer();
  } catch {
    return vehiclePng;
  }
}

/**
 * Generates realistic multi-layer automotive showroom ground shadow:
 * 1) Wide soft under-chassis ambient shadow
 * 2) Tight dark contact shadow under chassis
 * 3) Focused ambient-occlusion patches directly beneath each detected tire touchpoint
 */
async function buildGroundShadowOverlay(canvasW, canvasH, vehRect, footprint, intensity = 75, clipBottomY = canvasH) {
  const factor = Math.max(0, Math.min(1, intensity / 100));
  if (factor <= 0.02) return null;

  const footCenterX = vehRect.left + (footprint.contactMinX + footprint.contactMaxX) / 2;
  const footSpanW = Math.max(40, footprint.contactMaxX - footprint.contactMinX);
  const vehSpanW = Math.max(40, footprint.maxX - footprint.minX);
  const vehH = Math.max(30, footprint.maxY - footprint.minY);
  const groundY = vehRect.top + footprint.maxY;

  const ambientRx = Math.round(Math.max(vehSpanW * 0.52, footSpanW * 0.56));
  const ambientRy = Math.max(12, Math.round(vehH * 0.11));
  const contactRx = Math.round(footSpanW * 0.48);
  const contactRy = Math.max(6, Math.round(vehH * 0.048));

  const wheelEllipses = (footprint.wheelClusters || [])
    .slice(0, 4)
    .map((wc) => {
      const rx = Math.max(14, Math.round(wc.w * 0.62));
      const ry = Math.max(5, Math.round(vehH * 0.032));
      const cx = Math.round(vehRect.left + wc.cx);
      const cy = Math.round(groundY - ry * 0.15);
      return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#tireShadow)"/>`;
    })
    .join('\n    ');

  const amb0 = (0.58 * factor).toFixed(3);
  const amb1 = (0.32 * factor).toFixed(3);
  const amb2 = (0.09 * factor).toFixed(3);
  const cnt0 = (0.76 * factor).toFixed(3);
  const cnt1 = (0.48 * factor).toFixed(3);
  const tire0 = (0.82 * factor).toFixed(3);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
    <defs>
      <clipPath id="floorClip"><rect x="0" y="0" width="${canvasW}" height="${Math.round(clipBottomY)}"/></clipPath>
      <radialGradient id="ambientShadow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#05070B" stop-opacity="${amb0}"/>
        <stop offset="55%" stop-color="#070A10" stop-opacity="${amb1}"/>
        <stop offset="85%" stop-color="#0A0E15" stop-opacity="${amb2}"/>
        <stop offset="100%" stop-color="#0A0E15" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="contactShadow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#020305" stop-opacity="${cnt0}"/>
        <stop offset="68%" stop-color="#04060A" stop-opacity="${cnt1}"/>
        <stop offset="100%" stop-color="#04060A" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="tireShadow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#000000" stop-opacity="${tire0}"/>
        <stop offset="70%" stop-color="#020305" stop-opacity="${(0.45 * factor).toFixed(3)}"/>
        <stop offset="100%" stop-color="#020305" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <g clip-path="url(#floorClip)">
      <ellipse cx="${Math.round(footCenterX)}" cy="${Math.round(groundY - ambientRy * 0.16)}" rx="${ambientRx}" ry="${ambientRy}" fill="url(#ambientShadow)"/>
      <ellipse cx="${Math.round(footCenterX)}" cy="${Math.round(groundY - contactRy * 0.22)}" rx="${contactRx}" ry="${contactRy}" fill="url(#contactShadow)"/>
      ${wheelEllipses}
    </g>
  </svg>`;

  return sharp(Buffer.from(svg))
    .blur(Math.max(4, Math.min(18, Math.round(canvasW / 125))))
    .png()
    .toBuffer();
}

/**
 * Generates a natural glossy showroom floor reflection directly beneath the tires & lower bumper.
 */
async function buildShowroomReflectionOverlay(
  resizedVehicle,
  vehRect,
  footprint,
  canvasW,
  canvasH,
  reflectionIntensity = 35,
  clipBottomY = canvasH
) {
  const maxOpacity = Math.max(0, Math.min(0.42, (reflectionIntensity / 100) * 0.42));
  if (maxOpacity <= 0.015) return null;

  const vehW = footprint.maxX - footprint.minX + 1;
  const vehH = footprint.maxY - footprint.minY + 1;
  const stripH = Math.max(16, Math.round(vehH * 0.27));
  const extractTop = Math.max(0, footprint.maxY - stripH + 1);
  const actualStripH = Math.min(footprint.height - extractTop, stripH);
  if (actualStripH < 10 || vehW < 20) return null;

  const reflH = Math.max(12, Math.round(actualStripH * 0.64));
  const flipped = await sharp(resizedVehicle)
    .extract({ left: footprint.minX, top: extractTop, width: vehW, height: actualStripH })
    .flip()
    .resize(vehW, reflH, { fit: 'fill' })
    .blur(Math.max(2, Math.round(canvasW / 460)))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { data, info } = flipped;
  const rw = info.width;
  const rh = info.height;
  for (let y = 0; y < rh; y++) {
    const t = 1 - y / Math.max(1, rh - 1);
    const fade = maxOpacity * Math.pow(t, 1.7);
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
  const visH = Math.min(rh - cropTop, Math.round(clipBottomY) - pasteTop);

  if (visW <= 4 || visH <= 4) return null;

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
 * Renders Custom Dealership Branding layers (optional crisp bottom footer banner + custom logo overlay).
 */
async function buildCustomBrandingLayers(canvasW, canvasH, branding) {
  if (!branding?.enabled) return [];
  const layers = [];
  const bannerH = branding.bannerEnabled ? Math.round(canvasH * 0.115) : 0;

  let logoBuf = null;
  if (branding.logoUrl) {
    try {
      logoBuf = await loadImageBufferFromUrl(branding.logoUrl);
    } catch {
      logoBuf = null;
    }
  }

  // 1. Optional Custom Dealership Footer Banner Strip
  if (branding.bannerEnabled && bannerH >= 40) {
    const accent = /^#[0-9a-fA-F]{6}$/.test(branding.accentColor || '')
      ? branding.accentColor
      : '#0F172A';
    const websiteText = escapeXml(branding.website || '');
    const phoneText = escapeXml(branding.phone || '');
    const nameText = escapeXml(branding.dealershipName || '');
    const stripW = Math.round(canvasW * 0.44);
    const barH = Math.round(bannerH * 0.46);
    const padX = Math.round(canvasW * 0.035);
    const fontSmall = Math.max(14, Math.round(bannerH * 0.25));
    const fontPhone = Math.max(15, Math.round(bannerH * 0.29));
    const fontBrand = Math.max(16, Math.round(bannerH * 0.34));

    const bannerSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${bannerH}" viewBox="0 0 ${canvasW} ${bannerH}">
      <rect x="0" y="0" width="${canvasW}" height="${bannerH}" fill="#FFFFFF"/>
      <line x1="0" y1="0" x2="${canvasW}" y2="0" stroke="#E2E8F0" stroke-width="2"/>
      ${
        websiteText
          ? `<polygon points="0,0 ${stripW},0 ${stripW - Math.round(barH * 0.7)},${barH} 0,${barH}" fill="${accent}"/>
             <text x="${padX}" y="${Math.round(barH * 0.68)}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSmall}" font-weight="600" fill="#FFFFFF" letter-spacing="0.5">${websiteText}</text>`
          : `<rect x="0" y="0" width="${canvasW}" height="4" fill="${accent}"/>`
      }
      ${
        phoneText
          ? `<text x="${padX}" y="${Math.round(bannerH * 0.83)}" font-family="Arial, Helvetica, sans-serif" font-size="${fontPhone}" font-weight="700" fill="#0F172A" letter-spacing="0.6">${phoneText}</text>`
          : ''
      }
      ${
        nameText
          ? `<text x="${canvasW - padX}" y="${Math.round(bannerH * 0.62)}" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="${fontBrand}" font-weight="800" fill="#0F172A" letter-spacing="0.8">${nameText}</text>`
          : ''
      }
    </svg>`;

    const bannerPng = await sharp(Buffer.from(bannerSvg)).png().toBuffer();
    layers.push({ input: bannerPng, left: 0, top: canvasH - bannerH });
  }

  // 2. Custom Dealership Logo Overlay
  if (logoBuf) {
    const scalePct = Math.max(8, Math.min(35, Number(branding.logoScale ?? 18))) / 100;
    const opacity = Math.max(0.3, Math.min(1, Number(branding.logoOpacity ?? 95) / 100));
    const maxLogoW = Math.max(64, Math.round(canvasW * scalePct));
    const maxLogoH = Math.max(36, Math.round(canvasH * 0.16));

    const { data, info } = await sharp(logoBuf)
      .rotate()
      .resize({ width: maxLogoW, height: maxLogoH, fit: 'inside', withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    if (opacity < 0.99) {
      for (let i = 3; i < data.length; i += 4) {
        data[i] = Math.round(data[i] * opacity);
      }
    }

    const logoPng = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png()
      .toBuffer();

    const marginX = Math.round(canvasW * 0.032);
    const marginY = Math.round(canvasH * 0.032);
    const pos = branding.logoPosition || 'top-left';

    let left = marginX;
    let top = marginY;
    if (pos === 'top-right') {
      left = Math.max(0, canvasW - info.width - marginX);
    } else if (pos === 'bottom-left') {
      top = Math.max(0, canvasH - bannerH - info.height - marginY);
    } else if (pos === 'bottom-right') {
      left = Math.max(0, canvasW - info.width - marginX);
      top = Math.max(0, canvasH - bannerH - info.height - marginY);
    }

    layers.push({ input: logoPng, left, top });
  }

  return layers;
}

/**
 * Composites transparent vehicle PNG onto transparent canvas, built-in studio/dealership showroom,
 * or custom uploaded background with:
 * - Consistent auto-trimmed framing across bulk images
 * - Ambient lighting harmonization
 * - Multi-layer tire-contact ground shadows & glossy showroom floor reflections
 * - Optional flip horizontal & custom dealership branding (logo + footer banner)
 */
export async function compositeVehicleImage({
  cutoutUrl,
  backgroundType = 'transparent',
  backgroundId = '',
  customBackgroundUrl = '',
  transform = { x: 0, y: 0, scale: 0.85, flipX: false },
  realism = { shadowIntensity: 75, reflectionIntensity: 35, matchLighting: true },
  branding = null,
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
  const flipX = Boolean(transform?.flipX);

  const shadowIntensity = Math.max(0, Math.min(100, Number(realism?.shadowIntensity ?? 75)));
  const reflectionIntensity = Math.max(0, Math.min(100, Number(realism?.reflectionIntensity ?? 35)));
  const matchLighting = realism?.matchLighting !== false;

  const hasBranding = Boolean(branding?.enabled && (branding.logoUrl || branding.bannerEnabled));

  // Fast path: untouched transparent HD export without flip or branding preserves exact cutout bytes
  if (
    backgroundType === 'transparent' &&
    quality === 'hd' &&
    !flipX &&
    !hasBranding &&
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

  // Consistently trim excess transparent borders so EVERY vehicle in a bulk batch scales identically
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

  if (flipX) {
    workingCutout = await sharp(workingCutout).flop().png().toBuffer();
  }

  // Fit vehicle consistently inside standardized showroom bounding box (preserving exact aspect ratio)
  const effectiveScale = bgBuf ? scale * 0.86 : scale;
  const fitRatio = Math.min((canvasW * 0.88) / workW, (canvasH * 0.68) / workH) * effectiveScale;
  const targetW = Math.max(32, Math.round(workW * fitRatio));
  const targetH = Math.max(32, Math.round(workH * fitRatio));

  let resizedVehicle = await sharp(workingCutout)
    .resize({ width: targetW, height: targetH, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  if (bgBuf && backgroundType !== 'transparent' && matchLighting) {
    resizedVehicle = await harmonizeVehicleLighting(resizedVehicle, bgBuf);
  }

  // Consistent showroom floor grounding (clears both built-in Dealership banner and custom branding banner)
  const hasBottomBanner =
    presetMeta?.category === 'Dealership' || Boolean(branding?.enabled && branding?.bannerEnabled);
  const clipBottomY = hasBottomBanner ? Math.round(canvasH * 0.88) : canvasH;
  const defaultFloorOffsetY = bgBuf ? (hasBottomBanner ? 0.035 : 0.085) : 0;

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

    if (overlayBuf && (shadowIntensity > 0 || reflectionIntensity > 0)) {
      const footprint = await analyzeVehicleFootprint(resizedVehicle);
      const vehRect = { left, top };

      // Natural floor reflection (auto-suppressed on rough outdoor dirt unless explicitly boosted > 45%)
      const isGlossyFloor =
        !presetMeta ||
        ['Dealership', 'Studio', 'Architectural'].includes(presetMeta.category) ||
        reflectionIntensity > 45;
      if (reflectionIntensity > 0 && isGlossyFloor) {
        const reflLayer = await buildShowroomReflectionOverlay(
          resizedVehicle,
          vehRect,
          footprint,
          canvasW,
          canvasH,
          reflectionIntensity,
          clipBottomY
        );
        if (reflLayer) layers.push(reflLayer);
      }

      if (shadowIntensity > 0) {
        const shadowBuf = await buildGroundShadowOverlay(
          canvasW,
          canvasH,
          vehRect,
          footprint,
          shadowIntensity,
          clipBottomY
        );
        if (shadowBuf) layers.push({ input: shadowBuf, left: 0, top: 0 });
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

  // Custom Dealership Branding overlays (Footer banner + Custom Logo)
  if (hasBranding) {
    const brandLayers = await buildCustomBrandingLayers(canvasW, canvasH, branding);
    layers.push(...brandLayers);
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
