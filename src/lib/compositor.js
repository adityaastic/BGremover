import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { getBuiltinBackgroundById } from './backgrounds';
import { getSolidBackgroundById } from './studio-presets';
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
 * Edge refinement + non-destructive Glass (Transparent) & Chrome (Reflective) compositing.
 *
 * - Edge Feather / Mask Shift / Halo Removal: cleans alpha borders cleanly without external AI.
 * - Glass / Transparent mode: modulates alpha on neutral/low-saturation translucent areas (or user's
 *   painted mask) so the newly selected background shows through naturally while keeping bright specular
 *   highlights and dark structural rims solid!
 * - Chrome / Reflective mode: NEVER turns solid metal transparent! Preserves 100% of original metallic
 *   highlights & shadows and softly blends a softly blurred sample of the new background strictly into
 *   bright/reflective metal regions (or user's manual reflection mask).
 */
async function applyMaterialAndEdgeProcessing(
  productPng,
  bgCanvasPng,
  pasteLeft,
  pasteTop,
  canvasW,
  canvasH,
  material = null
) {
  if (!material) return productPng;
  const mode = material.mode || 'opaque';
  const edgeFeather = Math.max(0, Math.min(6, Number(material.edgeFeather || 0)));
  const maskShift = Math.max(-3, Math.min(3, Number(material.maskShift || 0)));
  const haloRemoval = Math.max(0, Math.min(100, Number(material.haloRemoval || 0)));

  const needsMaterial = mode === 'glass' || mode === 'chrome';
  const needsEdgeOps = edgeFeather > 0 || maskShift !== 0 || haloRemoval > 0;
  if (!needsMaterial && !needsEdgeOps) return productPng;

  const { data: prodRgba, info } = await sharp(productPng)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const n = width * height;

  // 1. Optional Mask Shift (Expand / Contract alpha) & Edge Feathering
  if (maskShift !== 0 || edgeFeather > 0) {
    const alpha = new Uint8Array(n);
    for (let i = 0; i < n; i++) alpha[i] = prodRgba[i * 4 + 3];

    let worked = alpha;
    if (maskShift !== 0) {
      const r = Math.abs(Math.round(maskShift));
      const erode = maskShift < 0;
      const out = new Uint8Array(n);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let best = erode ? 255 : 0;
          const y0 = Math.max(0, y - r);
          const y1 = Math.min(height - 1, y + r);
          const x0 = Math.max(0, x - r);
          const x1 = Math.min(width - 1, x + r);
          for (let yy = y0; yy <= y1; yy++) {
            const row = yy * width;
            for (let xx = x0; xx <= x1; xx++) {
              const v = worked[row + xx];
              if (erode ? v < best : v > best) best = v;
            }
          }
          out[y * width + x] = best;
        }
      }
      worked = out;
    }

    if (edgeFeather > 0) {
      const feathered = await sharp(Buffer.from(worked), {
        raw: { width, height, channels: 1 },
      })
        .blur(Math.max(0.5, edgeFeather * 0.7))
        .raw()
        .toBuffer();
      // Only feather transition band so solid interiors remain opaque
      for (let i = 0; i < n; i++) {
        const orig = worked[i];
        const f = feathered[i];
        if (orig > 12 && orig < 245) {
          worked[i] = f;
        } else if (orig >= 245 && f < 245) {
          worked[i] = Math.round(orig * 0.4 + f * 0.6);
        }
      }
    }

    for (let i = 0; i < n; i++) prodRgba[i * 4 + 3] = worked[i];
  }

  // 2. Halo Removal (suppresses stray white/dark fringe pixels at semi-transparent edges)
  if (haloRemoval > 0) {
    const hFactor = haloRemoval / 100;
    const minAlphaCut = Math.round(18 * hFactor);
    for (let i = 0; i < n; i++) {
      const a = prodRgba[i * 4 + 3];
      if (a > 0 && a <= minAlphaCut) {
        prodRgba[i * 4 + 3] = 0;
      } else if (a > minAlphaCut && a < 210) {
        // Gently tighten weak outer fringe alpha
        const tightened = Math.round(a * (1 - 0.18 * hFactor * (1 - a / 210)));
        prodRgba[i * 4 + 3] = Math.max(0, tightened);
      }
    }
  }

  // Optional user-painted non-destructive material mask (white = apply transparency/reflection)
  let customMask = null;
  if (material.materialMaskUrl) {
    try {
      const maskBuf = await loadImageBufferFromUrl(material.materialMaskUrl);
      if (maskBuf) {
        const mRaw = await sharp(maskBuf)
          .resize(width, height, { fit: 'fill' })
          .ensureAlpha()
          .raw()
          .toBuffer();
        customMask = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          // Use mask alpha or luminance
          customMask[i] = (mRaw[i * 4 + 3] / 255) * ((mRaw[i * 4] + mRaw[i * 4 + 1] + mRaw[i * 4 + 2]) / (3 * 255));
        }
      }
    } catch {
      customMask = null;
    }
  }

  // 3. Mode A: Glass / Transparent Object Compositing
  if (mode === 'glass') {
    const transStrength = Math.max(0, Math.min(0.85, Number(material.transparencyStrength ?? 35) / 100));
    const bgVis = Math.max(0, Math.min(0.9, Number(material.backgroundVisibility ?? 45) / 100));
    const combinedTrans = Math.min(0.86, transStrength * 0.65 + bgVis * 0.45);

    if (combinedTrans > 0.01) {
      for (let i = 0; i < n; i++) {
        const a = prodRgba[i * 4 + 3];
        if (a < 12) continue;

        const r = prodRgba[i * 4] / 255;
        const g = prodRgba[i * 4 + 1] / 255;
        const b = prodRgba[i * 4 + 2] / 255;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;

        // If user painted a manual glass mask, use it directly; otherwise target clear mid-tone glass
        // while keeping bright white specular highlights (lum > 0.90) & dark rims/labels (lum < 0.16) crisp!
        let glassWeight = 0;
        if (customMask) {
          glassWeight = customMask[i];
        } else {
          const midToneWeight = lum > 0.16 && lum < 0.9 ? 1 - Math.abs(lum - 0.56) * 1.45 : 0.08;
          const clarityWeight = 1 - sat * 0.55;
          glassWeight = Math.max(0, Math.min(1, midToneWeight * clarityWeight));
        }

        const newAlpha = Math.round(a * (1 - combinedTrans * glassWeight));
        prodRgba[i * 4 + 3] = Math.max(18, Math.min(a, newAlpha));
      }
    }
  }

  // 4. Mode B: Chrome / Reflective Metal Compositing (NEVER destroys opacity; blends soft environment reflections)
  if (mode === 'chrome' && bgCanvasPng) {
    const reflStrength = Math.max(0, Math.min(1, Number(material.reflectionStrength ?? 40) / 100));
    const bgBlend = Math.max(0, Math.min(0.7, Number(material.backgroundBlending ?? 25) / 100));
    const preserveOrig = material.preserveOriginalReflections !== false;
    const blendFactor = Math.min(0.45, reflStrength * 0.28 + bgBlend * 0.35);

    if (blendFactor > 0.01) {
      // Create a softly blurred reflection map sampled from the new background behind the product
      const bgBlurred = await sharp(bgCanvasPng)
        .blur(Math.max(4, Math.round(canvasW / 160)))
        .removeAlpha()
        .raw()
        .toBuffer();

      for (let y = 0; y < height; y++) {
        const gy = Math.max(0, Math.min(canvasH - 1, pasteTop + y));
        for (let x = 0; x < width; x++) {
          const i = y * width + x;
          const a = prodRgba[i * 4 + 3];
          if (a < 24) continue;

          const r = prodRgba[i * 4];
          const g = prodRgba[i * 4 + 1];
          const b = prodRgba[i * 4 + 2];
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const sat = maxC > 1 ? (maxC - minC) / maxC : 0;
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

          let chromeWeight = 0;
          if (customMask) {
            chromeWeight = customMask[i];
          } else {
            // Target neutral metallic/gloss surfaces (low saturation, mid-to-high luminance) while preserving deep blacks & pure white specular highlights
            const neutralMetal = Math.max(0, 1 - sat * 2.2);
            const metallicBand = lum > 0.18 && lum < 0.92 ? 1 - Math.abs(lum - 0.6) * 1.5 : 0.1;
            chromeWeight = Math.max(0, Math.min(1, neutralMetal * metallicBand));
          }

          const w = blendFactor * chromeWeight * (preserveOrig ? 0.65 : 1.0);
          if (w <= 0.005) continue;

          const gx = Math.max(0, Math.min(canvasW - 1, pasteLeft + x));
          const bgIdx = (gy * canvasW + gx) * 3;
          // Soft-light / environment reflection mix preserves metallic contrast
          prodRgba[i * 4] = Math.round(r * (1 - w) + bgBlurred[bgIdx] * w);
          prodRgba[i * 4 + 1] = Math.round(g * (1 - w) + bgBlurred[bgIdx + 1] * w);
          prodRgba[i * 4 + 2] = Math.round(b * (1 - w) + bgBlurred[bgIdx + 2] * w);
        }
      }
    }
  }

  return sharp(prodRgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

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

async function buildGroundShadowOverlay(canvasW, canvasH, vehRect, footprint, realism = {}, clipBottomY = canvasH) {
  const intensity = Math.max(0, Math.min(100, Number(realism?.shadowIntensity ?? 75)));
  const factor = intensity / 100;
  if (factor <= 0.02) return null;

  const sizeScale = Math.max(0.6, Math.min(1.5, Number(realism?.shadowSize ?? 100) / 100));
  const distPx = Math.round((Number(realism?.shadowDistance ?? 2) / 100) * (footprint.maxY - footprint.minY));
  const dirShiftPx = Math.round((Number(realism?.shadowDirection ?? 0) / 100) * (footprint.maxX - footprint.minX) * 0.35);
  const customBlur = Number(realism?.shadowBlur ?? 12);

  const footCenterX = vehRect.left + (footprint.contactMinX + footprint.contactMaxX) / 2 + dirShiftPx;
  const footSpanW = Math.max(40, footprint.contactMaxX - footprint.contactMinX);
  const vehSpanW = Math.max(40, footprint.maxX - footprint.minX);
  const vehH = Math.max(30, footprint.maxY - footprint.minY);
  const groundY = vehRect.top + footprint.maxY + distPx;

  const ambientRx = Math.round(Math.max(vehSpanW * 0.52, footSpanW * 0.56) * sizeScale);
  const ambientRy = Math.max(12, Math.round(vehH * 0.11 * sizeScale));
  const contactRx = Math.round(footSpanW * 0.48 * sizeScale);
  const contactRy = Math.max(6, Math.round(vehH * 0.048 * sizeScale));

  const wheelEllipses = (footprint.wheelClusters || [])
    .slice(0, 4)
    .map((wc) => {
      const rx = Math.max(14, Math.round(wc.w * 0.62 * sizeScale));
      const ry = Math.max(5, Math.round(vehH * 0.032 * sizeScale));
      const cx = Math.round(vehRect.left + wc.cx + dirShiftPx * 0.4);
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

  const sigma = Math.max(2, Math.min(28, Math.round((customBlur / 12) * Math.max(4, canvasW / 130))));
  return sharp(Buffer.from(svg)).blur(sigma).png().toBuffer();
}

async function buildShowroomReflectionOverlay(
  resizedVehicle,
  vehRect,
  footprint,
  canvasW,
  canvasH,
  realism = {},
  clipBottomY = canvasH
) {
  const reflectionIntensity = Math.max(0, Math.min(100, Number(realism?.reflectionIntensity ?? 30)));
  const maxOpacity = Math.max(0, Math.min(0.48, (reflectionIntensity / 100) * 0.48));
  if (maxOpacity <= 0.015) return null;

  const reflBlur = Math.max(1, Math.min(12, Number(realism?.reflectionBlur ?? 3)));
  const fadeExp = Math.max(0.8, Math.min(3.0, Number(realism?.reflectionFade ?? 72) / 40));
  const offsetY = Math.round((Number(realism?.reflectionOffset ?? 0) / 100) * (footprint.maxY - footprint.minY));

  const vehW = footprint.maxX - footprint.minX + 1;
  const vehH = footprint.maxY - footprint.minY + 1;
  const stripH = Math.max(16, Math.round(vehH * 0.28));
  const extractTop = Math.max(0, footprint.maxY - stripH + 1);
  const actualStripH = Math.min(footprint.height - extractTop, stripH);
  if (actualStripH < 10 || vehW < 20) return null;

  const reflH = Math.max(12, Math.round(actualStripH * 0.65));
  const flipped = await sharp(resizedVehicle)
    .extract({ left: footprint.minX, top: extractTop, width: vehW, height: actualStripH })
    .flip()
    .resize(vehW, reflH, { fit: 'fill' })
    .blur(Math.max(1.2, reflBlur))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { data, info } = flipped;
  const rw = info.width;
  const rh = info.height;
  for (let y = 0; y < rh; y++) {
    const t = 1 - y / Math.max(1, rh - 1);
    const fade = maxOpacity * Math.pow(t, fadeExp);
    const rowOff = y * rw * 4;
    for (let x = 0; x < rw; x++) {
      data[rowOff + x * 4 + 3] = Math.round(data[rowOff + x * 4 + 3] * fade);
    }
  }

  const reflPng = await sharp(data, { raw: { width: rw, height: rh, channels: 4 } }).png().toBuffer();
  const left = vehRect.left + footprint.minX;
  const top = vehRect.top + footprint.maxY - Math.round(reflH * 0.14) + offsetY;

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

  // 2. Custom Logo Overlay (supports top-left, top-right, bottom-left, bottom-right, center)
  if (logoBuf) {
    const scalePct = Math.max(8, Math.min(35, Number(branding.logoScale ?? 18))) / 100;
    const opacity = Math.max(0.25, Math.min(1, Number(branding.logoOpacity ?? 95) / 100));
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
    } else if (pos === 'center') {
      left = Math.max(0, Math.round((canvasW - info.width) / 2));
      top = Math.max(0, Math.round((canvasH - bannerH - info.height) / 2));
    }

    layers.push({ input: logoPng, left, top });
  }

  // 3. Optional Standalone Text Watermark / Tagline (when customText is set)
  if (branding.customText && branding.customText.trim()) {
    const safeText = escapeXml(branding.customText.trim().slice(0, 80));
    const fontSize = Math.max(16, Math.round(canvasW * 0.022));
    const opacity = Math.max(0.3, Math.min(1, Number(branding.logoOpacity ?? 90) / 100)).toFixed(2);
    const textPos = branding.logoPosition === 'top-right' ? 'start' : 'end';
    const textX = textPos === 'start' ? Math.round(canvasW * 0.035) : Math.round(canvasW * 0.965);
    const textY = Math.round(canvasH * 0.065);

    const textSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
      <text x="${textX}" y="${textY}" text-anchor="${textPos}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700" fill="#FFFFFF" fill-opacity="${opacity}" stroke="#0B0D12" stroke-width="${Math.max(1, Math.round(fontSize * 0.06))}" paint-order="stroke">${safeText}</text>
    </svg>`;
    const textPng = await sharp(Buffer.from(textSvg)).png().toBuffer();
    layers.push({ input: textPng, left: 0, top: 0 });
  }

  return layers;
}

/**
 * 5-Layer Non-Destructive Product & Vehicle Compositing Engine:
 * Layer 1: Background (solid color, studio/dealership template, or custom image with pan/zoom)
 * Layer 2: Natural Ground Shadow (preset or advanced opacity/blur/size/distance/direction)
 * Layer 3: Product Image with Alpha Channel (rotate, flip, edge feather/shift, halo removal, Glass/Chrome compositing)
 * Layer 4: Optional Floor Reflection (preset or advanced strength/blur/fade/offset)
 * Layer 5: Custom Branding (Logo + Text + Optional Dealership Footer Banner)
 */
export async function compositeVehicleImage({
  cutoutUrl,
  backgroundType = 'transparent', // 'transparent' | 'preset' | 'solid' | 'custom'
  backgroundId = '',
  customBackgroundUrl = '',
  bgColor = '#FFFFFF',
  bgTransform = { x: 0, y: 0, scale: 1 },
  transform = { x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 },
  realism = { shadowIntensity: 75, reflectionIntensity: 30, matchLighting: true },
  material = null,
  branding = null,
  quality = 'hd', // '500kb' | 'hd'
  format = 'png', // 'png' | 'jpeg' | 'webp'
  outputWidth = 0,
  outputHeight = 0,
  qualityPct = 92,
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
  let solidColor = null;

  if (backgroundType === 'transparent') {
    canvasW = srcW;
    canvasH = srcH;
  } else if (backgroundType === 'solid') {
    const solidPreset = getSolidBackgroundById(backgroundId);
    solidColor = solidPreset?.color || (/^#[0-9a-fA-F]{6}$/.test(bgColor) ? bgColor : '#FFFFFF');
    canvasW = Math.max(1200, Math.min(2048, srcW));
    canvasH = Math.max(900, Math.min(2048, Math.round((canvasW * 3) / 4)));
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

  // Honor explicit custom export dimensions (e.g. 900x900, 1200x1200, 1500x1500, or Custom)
  if (outputWidth >= 200 && outputHeight >= 200) {
    canvasW = Math.min(4096, Math.round(outputWidth));
    canvasH = Math.min(4096, Math.round(outputHeight));
  }

  const scale = Math.max(0.25, Math.min(1.6, Number(transform?.scale ?? 0.85)));
  const offsetX = Math.max(-0.5, Math.min(0.5, Number(transform?.x ?? 0)));
  const offsetY = Math.max(-0.5, Math.min(0.5, Number(transform?.y ?? 0)));
  const flipX = Boolean(transform?.flipX);
  const rotateDeg = Math.max(-180, Math.min(180, Number(transform?.rotate ?? 0)));

  const hasBackground = backgroundType !== 'transparent' && (Boolean(bgBuf) || Boolean(solidColor));
  const hasBranding = Boolean(
    branding?.enabled && (branding.logoUrl || branding.bannerEnabled || branding.customText?.trim())
  );
  const hasMaterialEdits = Boolean(
    material &&
      (material.mode === 'glass' ||
        material.mode === 'chrome' ||
        Number(material.edgeFeather || 0) > 0 ||
        Number(material.maskShift || 0) !== 0 ||
        Number(material.haloRemoval || 0) > 0)
  );

  // Fast path for untouched transparent HD PNG
  if (
    !hasBackground &&
    quality === 'hd' &&
    format === 'png' &&
    !outputWidth &&
    !flipX &&
    Math.abs(rotateDeg) < 0.5 &&
    !hasBranding &&
    !hasMaterialEdits &&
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

  // Layer 1: Render Background Canvas first (needed for lighting match & Chrome reflection sampling)
  let bgCanvasPng = null;
  if (hasBackground) {
    if (solidColor) {
      bgCanvasPng = await sharp({
        create: { width: canvasW, height: canvasH, channels: 4, background: solidColor },
      })
        .png()
        .toBuffer();
    } else if (bgBuf) {
      const bgScale = Math.max(1, Math.min(2, Number(bgTransform?.scale ?? 1)));
      const bgPanX = Math.max(-0.35, Math.min(0.35, Number(bgTransform?.x ?? 0)));
      const bgPanY = Math.max(-0.35, Math.min(0.35, Number(bgTransform?.y ?? 0)));
      if (bgScale > 1.01 || Math.abs(bgPanX) > 0.005 || Math.abs(bgPanY) > 0.005) {
        const scaledW = Math.round(canvasW * bgScale);
        const scaledH = Math.round(canvasH * bgScale);
        const bigBg = await sharp(bgBuf)
          .rotate()
          .resize(scaledW, scaledH, { fit: 'cover', position: 'center' })
          .png()
          .toBuffer();
        const maxShiftX = Math.max(0, scaledW - canvasW);
        const maxShiftY = Math.max(0, scaledH - canvasH);
        const exL = Math.max(0, Math.min(maxShiftX, Math.round(maxShiftX / 2 - bgPanX * canvasW)));
        const exT = Math.max(0, Math.min(maxShiftY, Math.round(maxShiftY / 2 - bgPanY * canvasH)));
        bgCanvasPng = await sharp(bigBg)
          .extract({ left: exL, top: exT, width: canvasW, height: canvasH })
          .png()
          .toBuffer();
      } else {
        bgCanvasPng = await sharp(bgBuf)
          .rotate()
          .resize(canvasW, canvasH, { fit: 'cover', position: 'center' })
          .png()
          .toBuffer();
      }
    }
  }

  // Consistently trim excess transparent borders so bulk images frame identically
  let workingCutout = cutoutBuf;
  let workW = srcW;
  let workH = srcH;
  if (hasBackground) {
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
  if (Math.abs(rotateDeg) >= 0.5) {
    workingCutout = await sharp(workingCutout)
      .rotate(rotateDeg, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    const rotMeta = await sharp(workingCutout).metadata();
    workW = rotMeta.width || workW;
    workH = rotMeta.height || workH;
  }

  // Fit product preserving exact original proportions (zero distortion!)
  const effectiveScale = hasBackground ? scale * 0.86 : scale;
  const fitRatio = Math.min((canvasW * 0.88) / workW, (canvasH * 0.68) / workH) * effectiveScale;
  const targetW = Math.max(32, Math.round(workW * fitRatio));
  const targetH = Math.max(32, Math.round(workH * fitRatio));

  let resizedVehicle = await sharp(workingCutout)
    .resize({ width: targetW, height: targetH, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  if (hasBackground && bgCanvasPng && realism?.matchLighting !== false) {
    resizedVehicle = await harmonizeVehicleLighting(resizedVehicle, bgCanvasPng);
  }

  const hasBottomBanner =
    presetMeta?.category === 'Dealership' || Boolean(branding?.enabled && branding?.bannerEnabled);
  const clipBottomY = hasBottomBanner ? Math.round(canvasH * 0.88) : canvasH;
  const defaultFloorOffsetY = hasBackground ? (hasBottomBanner ? 0.035 : 0.08) : 0;

  const left = Math.round((canvasW - targetW) / 2 + offsetX * canvasW);
  const top = Math.round((canvasH - targetH) / 2 + (offsetY + defaultFloorOffsetY) * canvasH);

  // Apply non-destructive Edge Refinement + Glass/Chrome Material Compositing on Layer 3
  if (hasMaterialEdits) {
    resizedVehicle = await applyMaterialAndEdgeProcessing(
      resizedVehicle,
      bgCanvasPng,
      left,
      top,
      canvasW,
      canvasH,
      material
    );
  }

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

  // Assemble exact 5-Layer Rendering Order:
  // Layer 1 (Base): Background Canvas
  // Layer 2: Background Shadow (underneath product)
  // Layer 3: Product Image with Alpha Channel
  // Layer 4: Optional Floor Reflection (grounded beneath product base)
  // Layer 5: Logo & Text Branding
  let basePipeline = bgCanvasPng
    ? sharp(bgCanvasPng)
    : sharp({
        create: {
          width: canvasW,
          height: canvasH,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      });

  const layers = [];
  let reflectionLayer = null;

  if (hasBackground && overlayBuf) {
    const shadowIntensity = Math.max(0, Math.min(100, Number(realism?.shadowIntensity ?? 75)));
    const reflectionIntensity = Math.max(0, Math.min(100, Number(realism?.reflectionIntensity ?? 30)));
    if (shadowIntensity > 0 || reflectionIntensity > 0) {
      const footprint = await analyzeVehicleFootprint(resizedVehicle);
      const vehRect = { left, top };

      if (reflectionIntensity > 0) {
        reflectionLayer = await buildShowroomReflectionOverlay(
          resizedVehicle,
          vehRect,
          footprint,
          canvasW,
          canvasH,
          realism,
          clipBottomY
        );
      }

      if (shadowIntensity > 0) {
        const shadowBuf = await buildGroundShadowOverlay(
          canvasW,
          canvasH,
          vehRect,
          footprint,
          realism,
          clipBottomY
        );
        if (shadowBuf) layers.push({ input: shadowBuf, left: 0, top: 0 });
      }
    }
  }

  if (reflectionLayer) {
    layers.unshift(reflectionLayer);
  }
  if (overlayBuf) {
    layers.push({ input: overlayBuf, left: pasteLeft, top: pasteTop });
  }
  if (hasBranding) {
    const brandLayers = await buildCustomBrandingLayers(canvasW, canvasH, branding);
    layers.push(...brandLayers);
  }

  if (layers.length > 0) {
    basePipeline = basePipeline.composite(layers);
  }

  const rawCompositePng = await basePipeline.png().toBuffer();

  const wantsTransparent = backgroundType === 'transparent';
  const outFormat = wantsTransparent
    ? format === 'webp'
      ? 'webp'
      : 'png'
    : ['png', 'webp', 'jpeg'].includes(format)
      ? format
      : 'jpeg';
  const clampedQ = Math.max(50, Math.min(100, Number(qualityPct || 92)));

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
    if (outFormat === 'webp') {
      const webpBuf = await sharp(rawCompositePng).webp({ quality: clampedQ }).toBuffer();
      return {
        buffer: webpBuf,
        mimeType: 'image/webp',
        ext: 'webp',
        width: canvasW,
        height: canvasH,
      };
    }
    const jpgBuf = await sharp(rawCompositePng)
      .flatten({ background: '#0B0E14' })
      .jpeg({ quality: clampedQ, mozjpeg: true })
      .toBuffer();
    return {
      buffer: jpgBuf,
      mimeType: 'image/jpeg',
      ext: 'jpg',
      width: canvasW,
      height: canvasH,
    };
  }

  // Strictly enforce <= 500 KB for free-tier downloads
  const maxBytes = FREE_MAX_DOWNLOAD_BYTES;
  if (wantsTransparent) {
    let scaleStep = 1.0;
    for (let attempt = 0; attempt < 8; attempt++) {
      const w = Math.max(360, Math.round(canvasW * scaleStep));
      const candidate =
        outFormat === 'webp'
          ? await sharp(rawCompositePng)
              .resize({ width: w, withoutEnlargement: true })
              .webp({ quality: Math.max(55, 88 - attempt * 6) })
              .toBuffer()
          : await sharp(rawCompositePng)
              .resize({ width: w, withoutEnlargement: true })
              .png({ palette: true, quality: Math.max(55, 92 - attempt * 6), compressionLevel: 9 })
              .toBuffer();
      if (candidate.length <= maxBytes) {
        const meta = await sharp(candidate).metadata();
        return {
          buffer: candidate,
          mimeType: outFormat === 'webp' ? 'image/webp' : 'image/png',
          ext: outFormat === 'webp' ? 'webp' : 'png',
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
      const candidate =
        outFormat === 'webp'
          ? await sharp(rawCompositePng)
              .resize({ width: w, withoutEnlargement: true })
              .webp({ quality: q })
              .toBuffer()
          : await sharp(rawCompositePng)
              .resize({ width: w, withoutEnlargement: true })
              .flatten({ background: '#0B0E14' })
              .jpeg({ quality: q, mozjpeg: true })
              .toBuffer();
      if (candidate.length <= maxBytes) {
        const meta = await sharp(candidate).metadata();
        return {
          buffer: candidate,
          mimeType: outFormat === 'webp' ? 'image/webp' : 'image/jpeg',
          ext: outFormat === 'webp' ? 'webp' : 'jpg',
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
