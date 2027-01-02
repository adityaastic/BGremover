import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { getBuiltinBackgroundById } from './backgrounds.js';
import { getSolidBackgroundById } from './studio-presets.js';
import {
  analyzeVehicleGroundGeometry,
  extractVehicleLowerPaintProfile,
} from './vehicle-ground-geometry.js';
import { compositeSeeThroughGlassInPlace } from './vehicle-glass-compositor.js';
import { detectShowroomLights } from './showroom-lighting.js';

const FREE_MAX_DOWNLOAD_BYTES = 500 * 1024; // 500 KB free-tier export cap

// Lightweight LRU cache for built-in showroom backgrounds (2x-3x faster exports & bulk batches)
const STATIC_ASSET_CACHE = new Map();
const MAX_STATIC_CACHE = 24;

function getCachedStaticAsset(key) {
  if (!STATIC_ASSET_CACHE.has(key)) return null;
  const val = STATIC_ASSET_CACHE.get(key);
  STATIC_ASSET_CACHE.delete(key);
  STATIC_ASSET_CACHE.set(key, val);
  return val;
}

function setCachedStaticAsset(key, val) {
  if (STATIC_ASSET_CACHE.size >= MAX_STATIC_CACHE) {
    const oldest = STATIC_ASSET_CACHE.keys().next().value;
    STATIC_ASSET_CACHE.delete(oldest);
  }
  STATIC_ASSET_CACHE.set(key, val);
}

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
    const cached = getCachedStaticAsset(url);
    if (cached) return cached;
    const safePath = path.resolve(process.cwd(), 'public', url.replace(/^\/+/, ''));
    const publicRoot = path.resolve(process.cwd(), 'public');
    if (!safePath.startsWith(publicRoot + path.sep)) {
      throw new Error('Invalid local asset path.');
    }
    const buf = await fs.readFile(safePath);
    setCachedStaticAsset(url, buf);
    return buf;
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

  return analyzeVehicleGroundGeometry(data, info.width, info.height, 64);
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

async function analyzeBackgroundLighting(bgCanvasPng) {
  if (!bgCanvasPng) return null;
  try {
    const { data, info } = await sharp(bgCanvasPng)
      .resize(320, 240, { fit: 'fill' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return detectShowroomLights(data, info.width, info.height);
  } catch {
    return null;
  }
}

/**
 * Projects realistic vertical specular LED light reflections from detected showroom wall LED strips
 * and overhead ceiling cove down onto the polished concrete floor (matching Lallier Vimont reference).
 */
async function buildFloorLightReflectionOverlay(
  canvasW,
  canvasH,
  bgLights,
  realism = {},
  clipBottomY = canvasH
) {
  const lightIntensity = Math.max(0, Math.min(100, Number(realism?.lightReflectionIntensity ?? 65)));
  const factor = lightIntensity / 100;
  if (factor <= 0.02 || !bgLights) return null;

  const bars = bgLights.lightBars || [];
  if (bars.length === 0 && bgLights.ceilingBrightness < 0.62) return null;

  const coreShapes = [];
  const haloShapes = [];
  const defs = [];

  bars.forEach((bar, idx) => {
    const cx = Math.round(bar.cxNorm * canvasW);
    const barPxW = Math.max(4, Math.round(bar.widthNorm * canvasW));
    const startY = Math.max(0, Math.round(bar.baseYNorm * canvasH) - 4);
    const floorH = Math.max(40, Math.round(clipBottomY) - startY);
    const coreW = Math.max(6, Math.round(barPxW * 1.15));
    const haloW = Math.max(26, Math.round(barPxW * 4.2));
    // Side-wall LED strips closer to foreground reflect brighter & wider than far back-wall corners
    const isSideWall = bar.cxNorm < 0.20 || bar.cxNorm > 0.80 || bar.baseYNorm > 0.55;
    const depthBoost = isSideWall ? 1.28 : 0.72;
    const coreBotW = Math.round(coreW * 1.9);
    const haloBotW = Math.round(haloW * 1.75);

    const col = `rgb(${Math.min(255, bar.r + 10)},${Math.min(255, bar.g + 10)},${Math.min(255, bar.b + 12)})`;
    const coreTopOp = Math.min(0.88, 0.68 * factor * depthBoost).toFixed(3);
    const coreMidOp = Math.min(0.58, 0.38 * factor * depthBoost).toFixed(3);
    const coreBotOp = Math.min(0.24, 0.13 * factor * depthBoost).toFixed(3);
    const haloTopOp = Math.min(0.45, 0.32 * factor * depthBoost).toFixed(3);
    const haloMidOp = Math.min(0.24, 0.16 * factor * depthBoost).toFixed(3);

    defs.push(`
      <linearGradient id="ledCore_${idx}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${col}" stop-opacity="${coreTopOp}"/>
        <stop offset="48%" stop-color="${col}" stop-opacity="${coreMidOp}"/>
        <stop offset="100%" stop-color="${col}" stop-opacity="${coreBotOp}"/>
      </linearGradient>
      <linearGradient id="ledHalo_${idx}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#F8FAFF" stop-opacity="${haloTopOp}"/>
        <stop offset="55%" stop-color="#F1F5FD" stop-opacity="${haloMidOp}"/>
        <stop offset="100%" stop-color="#F1F5FD" stop-opacity="0"/>
      </linearGradient>
    `);

    const endY = startY + floorH;
    coreShapes.push(
      `<polygon points="${cx - coreW / 2},${startY} ${cx + coreW / 2},${startY} ${cx + coreBotW / 2},${endY} ${cx - coreBotW / 2},${endY}" fill="url(#ledCore_${idx})"/>`
    );
    haloShapes.push(
      `<polygon points="${cx - haloW / 2},${startY} ${cx + haloW / 2},${startY} ${cx + haloBotW / 2},${endY} ${cx - haloBotW / 2},${endY}" fill="url(#ledHalo_${idx})"/>`
    );
  });

  // Subtle warm/cool overhead ceiling softbox sheen across center concrete floor
  let ceilPool = '';
  if (bgLights.ceilingBrightness >= 0.58) {
    const ceilOp = (0.14 * factor * Math.min(1, bgLights.ceilingBrightness)).toFixed(3);
    const [cr, cg, cb] = bgLights.ceilingTint || [255, 252, 246];
    defs.push(`
      <radialGradient id="ceilFloorGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="rgb(${cr},${cg},${cb})" stop-opacity="${ceilOp}"/>
        <stop offset="65%" stop-color="rgb(${cr},${cg},${cb})" stop-opacity="${(Number(ceilOp) * 0.4).toFixed(3)}"/>
        <stop offset="100%" stop-color="rgb(${cr},${cg},${cb})" stop-opacity="0"/>
      </radialGradient>
    `);
    ceilPool = `<ellipse cx="${Math.round(canvasW * 0.5)}" cy="${Math.round(clipBottomY * 0.80)}" rx="${Math.round(canvasW * 0.34)}" ry="${Math.round(canvasH * 0.14)}" fill="url(#ceilFloorGlow)"/>`;
  }

  const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
    <defs>
      <clipPath id="floorLightClip"><rect x="0" y="0" width="${canvasW}" height="${Math.round(clipBottomY)}"/></clipPath>
      ${defs.join('\n')}
    </defs>
    <g clip-path="url(#floorLightClip)">
      ${inner}
    </g>
  </svg>`;

  const [haloPng, corePng] = await Promise.all([
    sharp(Buffer.from(wrap(`${ceilPool}\n${haloShapes.join('\n')}`)))
      .blur(Math.max(10, Math.round(canvasW * 0.015)))
      .png()
      .toBuffer(),
    bars.length
      ? sharp(Buffer.from(wrap(coreShapes.join('\n'))))
          .blur(Math.max(2.4, Math.round(canvasW * 0.003)))
          .png()
          .toBuffer()
      : null,
  ]);

  if (!corePng) return haloPng;
  return sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: haloPng, left: 0, top: 0 },
      { input: corePng, left: 0, top: 0 },
    ])
    .png()
    .toBuffer();
}

/**
 * Applies realistic showroom studio LED & softbox specular light reflections onto the car:
 *  1. Crisp angled white studio LED bar reflections across dark tinted windows (side/rear glass)
 *  2. Subtle overhead ceiling softbox sheen along upper roofline/hood/shoulder curves
 *  3. Strictly excludes lower bumpers, matte trim, and tires so blacks stay deep & crisp.
 */
async function applyShowroomLightReflectionsOnVehicle(vehiclePng, bgLights, realism = {}, hasGlassMask = false) {
  const lightIntensity = Math.max(0, Math.min(100, Number(realism?.lightReflectionIntensity ?? 65)));
  const factor = lightIntensity / 100;
  if (factor <= 0.02 || !bgLights) return vehiclePng;

  // Scale effect gently with actual room brightness so dark night scenes don't get bright studio stripes
  const roomScale = Math.max(0.25, Math.min(1.0, (bgLights.roomBrightness - 0.15) * 1.45));
  const eff = factor * roomScale;
  if (eff <= 0.03) return vehiclePng;

  const { data: rgba, info } = await sharp(vehiclePng)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const geom = analyzeVehicleGroundGeometry(rgba, width, height, 64);
  if (geom.vehW < 40 || geom.vehH < 30) return vehiclePng;

  const minX = geom.minX;
  const minY = geom.minY;
  const vehW = geom.vehW;
  const vehH = geom.vehH;

  // Build clean angled LED light-tube reflection pattern mapped over the upper vehicle glass zone
  const tubeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="tubeFade" x1="0" y1="0" x2="1" y2="0.4">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
        <stop offset="22%" stop-color="#FFFFFF" stop-opacity="0.95"/>
        <stop offset="78%" stop-color="#F6FAFF" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <g transform="translate(${minX}, ${minY})">
      <!-- Angled showroom wall/ceiling LED strip reflections across upper cabin glass -->
      <path d="M ${(vehW * 0.14).toFixed(1)},${(vehH * 0.31).toFixed(1)} Q ${(vehW * 0.34).toFixed(1)},${(vehH * 0.19).toFixed(1)} ${(vehW * 0.56).toFixed(1)},${(vehH * 0.24).toFixed(1)}" fill="none" stroke="url(#tubeFade)" stroke-width="${Math.max(3, vehH * 0.014).toFixed(1)}" stroke-linecap="round"/>
      <path d="M ${(vehW * 0.44).toFixed(1)},${(vehH * 0.18).toFixed(1)} Q ${(vehW * 0.65).toFixed(1)},${(vehH * 0.23).toFixed(1)} ${(vehW * 0.84).toFixed(1)},${(vehH * 0.34).toFixed(1)}" fill="none" stroke="url(#tubeFade)" stroke-width="${Math.max(2.5, vehH * 0.012).toFixed(1)}" stroke-linecap="round"/>
      <path d="M ${(vehW * 0.26).toFixed(1)},${(vehH * 0.37).toFixed(1)} Q ${(vehW * 0.52).toFixed(1)},${(vehH * 0.29).toFixed(1)} ${(vehW * 0.78).toFixed(1)},${(vehH * 0.39).toFixed(1)}" fill="none" stroke="url(#tubeFade)" stroke-width="${Math.max(2, vehH * 0.009).toFixed(1)}" stroke-linecap="round" opacity="0.65"/>
      <!-- Soft overhead ceiling softbox glare band across upper glass -->
      <ellipse cx="${(vehW * 0.52).toFixed(1)}" cy="${(vehH * 0.21).toFixed(1)}" rx="${(vehW * 0.32).toFixed(1)}" ry="${(vehH * 0.09).toFixed(1)}" fill="#FFFFFF" fill-opacity="0.32"/>
    </g>
  </svg>`;

  const tubeMask = await sharp(Buffer.from(tubeSvg))
    .blur(Math.max(2.2, vehH * 0.009))
    .ensureAlpha()
    .raw()
    .toBuffer();

  const [cr, cg, cb] = bgLights.ceilingTint || [252, 253, 255];
  const glassMaxBlend = 0.50 * eff;
  const bodyMaxBlend = 0.12 * eff;

  const yGlassStart = Math.max(0, Math.round(minY + vehH * 0.07));
  const yGlassEnd = Math.min(height - 1, Math.round(minY + vehH * 0.50));
  const xInsetL = minX + vehW * 0.08;
  const xInsetR = minX + vehW * 0.92;
  const glassBoost = Math.min(0.76, glassMaxBlend * 1.38);

  for (let y = minY; y <= yGlassEnd; y++) {
    const relY = (y - minY) / vehH;
    const rowOff = y * width;

    for (let x = minX; x <= geom.maxX; x++) {
      const idx = (rowOff + x) * 4;
      const a = rgba[idx + 3];
      if (a < 180) continue;

      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const sat = maxC > 1 ? (maxC - minC) / maxC : 0;

      let screenAmt = 0;

      // 1. Legacy LED tube reflection heuristic ONLY when no dedicated see-through glass mask is active
      // (avoids stamping speckled white garage-truss ghosts onto clean composited windows!)
      if (!hasGlassMask && y >= yGlassStart && x >= xInsetL && x <= xInsetR && lum < 0.40 && sat < 0.30) {
        const tubeAlpha = tubeMask[idx + 3] / 255;
        if (tubeAlpha > 0.02) {
          const glassWeight = lum < 0.25 ? 1 : Math.max(0, (0.40 - lum) / 0.15);
          const vertFade = relY > 0.40 ? Math.max(0, (0.50 - relY) / 0.10) : 1;
          screenAmt = Math.max(screenAmt, tubeAlpha * glassWeight * vertFade * glassBoost);
        }
      }

      // 2. Crisp overhead ceiling softbox sheen on upper glossy bodywork (roof / upper hood / C-pillar)
      if (relY < 0.36 && lum > 0.14 && lum < 0.92) {
        const topFalloff = Math.pow(1 - relY / 0.36, 1.75);
        const paintGloss = Math.min(1, (lum - 0.12) / 0.42);
        screenAmt = Math.max(screenAmt, topFalloff * paintGloss * (bodyMaxBlend * 1.25));
      }

      if (screenAmt > 0.004) {
        // Photorealistic Screen blend: 1 - (1 - base) * (1 - light * amt)
        const lr = (cr / 255) * screenAmt;
        const lg = (cg / 255) * screenAmt;
        const lb = (cb / 255) * screenAmt;
        rgba[idx] = Math.min(255, Math.round((1 - (1 - r / 255) * (1 - lr)) * 255));
        rgba[idx + 1] = Math.min(255, Math.round((1 - (1 - g / 255) * (1 - lg)) * 255));
        rgba[idx + 2] = Math.min(255, Math.round((1 - (1 - b / 255) * (1 - lb)) * 255));
      }
    }
  }

  return sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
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
    const brightness = Math.max(0.95, Math.min(1.05, 1 + diff * 0.10));
    const saturation = bgLum < 0.25 ? 0.98 : 1.05;

    // Subtle showroom micro-contrast (deepens rubber/grille blacks slightly, keeps paint glossy)
    return sharp(vehiclePng)
      .linear(1.06, -6)
      .modulate({ brightness, saturation })
      .png()
      .toBuffer();
  } catch {
    return vehiclePng;
  }
}

/**
 * 3-Layer Perspective-Tracked Dealership Ground Shadow (Target-Matched):
 * Built directly from detected tyre contact points across side, front, rear, 3/4, and close-up views:
 *  - Layer 3 (Ambient): Wider, faint ambient floor shadow that fades smoothly with no hard edges
 *  - Layer 2 (Chassis Umbra): Dark, soft under-chassis shadow filling the entire gap between the wheels
 *  - Layer 1 (Tyre Contact): Very dark, tight contact shadow strictly where each visible tyre touches the floor
 * Returns { ambientBuf, contactBuf } so optional floor reflection presets still layer physically.
 */
async function buildGroundShadowOverlay(canvasW, canvasH, vehRect, footprint, realism = {}, clipBottomY = canvasH) {
  const intensity = Math.max(0, Math.min(100, Number(realism?.shadowIntensity ?? 88)));
  const factor = intensity / 100;
  if (factor <= 0.02) return null;

  const sizeScale = Math.max(0.65, Math.min(1.45, Number(realism?.shadowSize ?? 100) / 100));
  const vehW = Math.max(40, footprint.vehW || footprint.maxX - footprint.minX + 1);
  const vehH = Math.max(30, footprint.vehH || footprint.maxY - footprint.minY + 1);
  const distPx = Math.round(((Number(realism?.shadowDistance ?? 1) - 1) / 100) * vehH * 0.35);
  const dirShiftPx = Math.round((Number(realism?.shadowDirection ?? 0) / 100) * vehW * 0.22);
  // shadowBlur acts as Shadow Softness (default 14 -> blurScale ~1.0; range 4..36 -> 0.35..2.5)
  const blurScale = Math.max(0.35, Math.min(2.5, Number(realism?.shadowBlur ?? 14) / 14));

  const groundY = footprint.shadowGroundY || footprint.groundY;
  const bottomY = footprint.bottomY;
  const minX = footprint.minX;
  const maxX = footprint.maxX;
  const cMinX = footprint.contactMinX ?? minX;
  const cMaxX = footprint.contactMaxX ?? maxX;

  // Detect cropped/close-up edges (e.g. wheel close-up touching canvas border) so shadow flows cleanly off-frame
  const leftClipped = minX <= 4 && vehRect.left <= 4;
  const rightClipped = maxX >= footprint.width - 5 && vehRect.left + footprint.width >= canvasW - 4;

  // Use shared 3D view geometry from vehicle-ground-geometry.js (fixes 3/4 car classification!)
  const isPerspective34 = Boolean(footprint.isPerspective34);
  const isSideProfile = Boolean(footprint.isSideProfile);
  const isFrontRear = Boolean(footprint.isFrontRear);

  const buildFootprintQuadPath = (expandX, expandY, shiftX = 0) => {
    const q = footprint.footprintQuad;
    if (!q || q.length !== 4) return '';
    const cx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4;
    const cy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
    const pts = q.map((p) => ({
      x: vehRect.left + cx + (p.x - cx) * expandX + shiftX,
      y: vehRect.top + cy + (p.y - cy) * expandY + distPx,
    }));
    let d = '';
    for (let i = 0; i < 4; i++) {
      const prev = pts[(i + 3) % 4];
      const curr = pts[i];
      const next = pts[(i + 1) % 4];
      const mx1 = (prev.x + curr.x) * 0.5;
      const my1 = (prev.y + curr.y) * 0.5;
      const mx2 = (curr.x + next.x) * 0.5;
      const my2 = (curr.y + next.y) * 0.5;
      if (i === 0) d += `M ${mx1.toFixed(1)},${my1.toFixed(1)} `;
      d += `Q ${curr.x.toFixed(1)},${curr.y.toFixed(1)} ${mx2.toFixed(1)},${my2.toFixed(1)} `;
    }
    return `${d}Z`;
  };

  // Keep shadow strictly tucked inside the true tyre/chassis footprint — ZERO protruding blobs past front/rear tires!
  const footprintL = leftClipped
    ? minX
    : isFrontRear
      ? Math.max(minX + Math.round(vehW * 0.07), cMinX + Math.round(vehW * 0.012))
      : isSideProfile
        ? Math.max(minX + Math.round(vehW * 0.05), cMinX - Math.round(vehW * 0.015))
        : Math.max(minX + Math.round(vehW * 0.045), cMinX + Math.round(vehW * 0.008));
  const footprintR = rightClipped
    ? maxX
    : isFrontRear
      ? Math.min(maxX - Math.round(vehW * 0.07), cMaxX - Math.round(vehW * 0.012))
      : isSideProfile
        ? Math.min(maxX - Math.round(vehW * 0.05), cMaxX + Math.round(vehW * 0.015))
        : Math.min(maxX - Math.round(vehW * 0.05), cMaxX - Math.round(vehW * 0.018));

  const buildRibbonPath = (xStart, xEnd, topFn, botFn, shiftX = 0, taperPow = 0.65) => {
    const leftBound = Math.max(minX, Math.round(xStart));
    const rightBound = Math.min(maxX, Math.round(xEnd));
    const span = Math.max(1, rightBound - leftBound);
    const samples = 64;
    const upper = [];
    const lower = [];

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const rawLx = Math.round(leftBound + span * t);
      const lx = Math.max(0, Math.min(footprint.width - 1, rawLx));
      const gy = vehRect.top + (groundY ? groundY[lx] : footprint.maxY) + distPx;
      const by =
        bottomY && bottomY[lx] !== -1
          ? vehRect.top + bottomY[lx] + distPx
          : gy;

      // Smooth rounded end taper (preserved at 1.0 if car is cropped by viewport border)
      let taper;
      if (leftClipped && t < 0.5) {
        taper = 1;
      } else if (rightClipped && t > 0.5) {
        taper = 1;
      } else {
        taper = Math.pow(Math.max(0, Math.sin(Math.PI * t)), taperPow);
      }

      const cx = vehRect.left + rawLx + shiftX;
      const yTop = Math.min(gy - 1, topFn(gy, by, taper, t));
      const yBot = Math.max(gy + 0.5, botFn(gy, by, taper, t));
      upper.push(`${cx.toFixed(1)},${yTop.toFixed(1)}`);
      lower.push(`${cx.toFixed(1)},${yBot.toFixed(1)}`);
    }

    return `M ${upper.join(' L ')} L ${lower.reverse().join(' L ')} Z`;
  };

  // Layer 3 (Tucked Ambient): Soft shadow strictly inside wheel footprint — ZERO muddy blobs sticking out past tires
  const ambBottomRatio = isSideProfile ? 0.048 : isFrontRear ? 0.028 : 0.024;
  const penumbraQuadD = buildFootprintQuadPath(0.93 * sizeScale, 0.88 * sizeScale, dirShiftPx * 0.35);
  const penumbraD = buildRibbonPath(
    footprintL,
    footprintR,
    (gy, by, taper) => Math.min(gy - vehH * 0.12 * sizeScale * taper, by - vehH * 0.015 * taper),
    (gy, by, taper) => {
      const atTire = Math.abs(by - gy) < vehH * 0.035;
      const drop = atTire ? vehH * 0.006 : vehH * ambBottomRatio;
      return gy + drop * sizeScale * taper;
    },
    dirShiftPx * 0.35,
    0.85
  );

  // Layer 2 (Chassis Umbra): Deep tucked shadow under the chassis & front bumper (flush at tire treads!)
  const umbraInset = Math.round((footprintR - footprintL) * 0.045);
  const umbraStartX = leftClipped ? footprintL : Math.max(footprintL, cMinX + Math.round(umbraInset * 0.4));
  const umbraEndX = rightClipped ? footprintR : Math.min(footprintR, cMaxX - Math.round(umbraInset * 0.6));
  const umbraBottomRatio = isSideProfile ? 0.036 : isFrontRear ? 0.02 : 0.016;
  const umbraQuadD = buildFootprintQuadPath(0.90 * sizeScale, 0.84 * sizeScale, dirShiftPx * 0.15);
  const umbraD = buildRibbonPath(
    umbraStartX,
    umbraEndX,
    (gy, by, taper) => Math.min(gy - vehH * (isSideProfile ? 0.135 : 0.115) * taper, by - vehH * 0.012 * taper),
    (gy, by, taper) => {
      const atTire = Math.abs(by - gy) < vehH * 0.035;
      const drop = atTire ? vehH * 0.003 : vehH * umbraBottomRatio;
      return gy + drop * sizeScale * taper;
    },
    dirShiftPx * 0.15,
    0.82
  );

  // Layer 1B (Tight Under-Chassis Core): Deep dark floor cavity strictly between the tyres
  const coreInset = Math.round(Math.max(0, (cMaxX - cMinX) * 0.045));
  const chassisAoD = buildRibbonPath(
    cMinX + coreInset,
    cMaxX - coreInset,
    (gy, by, taper) => Math.min(gy - vehH * (isSideProfile ? 0.105 : 0.072) * taper, by),
    (gy, by, taper) => {
      const atTire = Math.abs(by - gy) < vehH * 0.035;
      const drop = atTire ? vehH * 0.002 : vehH * (isSideProfile ? 0.022 : 0.012);
      return gy + drop * sizeScale * taper;
    },
    dirShiftPx * 0.05,
    0.75
  );

  // Layer 1A (Razor-Tight Tyre Contact Lines): Tucked strictly underneath rubber treads (zero blobs sticking out!)
  const tireShapes = (footprint.tireContacts || [])
    .slice(0, 4)
    .map((tc) => {
      const rxOuter = Math.max(10, Math.round(Math.min(tc.w * 0.42, vehW * 0.058) * sizeScale));
      const ryOuter = Math.max(3, Math.round(vehH * (isSideProfile ? 0.011 : 0.008) * sizeScale));
      const rxCore = Math.max(6, Math.round(rxOuter * 0.72));
      const ryCore = Math.max(1.8, Math.round(ryOuter * 0.52));
      const cx = Math.round(vehRect.left + tc.cx + dirShiftPx * 0.02);
      const cy = Math.round(vehRect.top + tc.contactY + distPx - ryOuter * 0.45);
      const lx0 = Math.max(0, tc.startX);
      const lx1 = Math.min(footprint.width - 1, tc.endX);
      const dy = groundY ? groundY[lx1] - groundY[lx0] : 0;
      const dx = Math.max(1, lx1 - lx0);
      const angleDeg = Math.max(-8, Math.min(8, (Math.atan2(dy, dx) * 180) / Math.PI));
      return `
        <ellipse cx="${cx}" cy="${cy}" rx="${rxOuter}" ry="${ryOuter}" transform="rotate(${angleDeg.toFixed(1)} ${cx} ${cy})" fill="#020305" fill-opacity="${(0.90 * factor).toFixed(3)}"/>
        <ellipse cx="${cx}" cy="${cy - 1}" rx="${rxCore}" ry="${ryCore}" transform="rotate(${angleDeg.toFixed(1)} ${cx} ${cy - 1})" fill="#000000" fill-opacity="${Math.min(1, 0.96 * factor).toFixed(3)}"/>
      `;
    })
    .join('\n      ');

  const wrapSvg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
    <defs>
      <clipPath id="floorClip"><rect x="0" y="0" width="${canvasW}" height="${Math.round(clipBottomY)}"/></clipPath>
    </defs>
    <g clip-path="url(#floorClip)">
      ${inner}
    </g>
  </svg>`;

  const sigmaPenumbra = Math.max(12, Math.min(36, Math.round(canvasW * 0.021 * blurScale)));
  const sigmaUmbra = Math.max(9, Math.min(26, Math.round(canvasW * 0.014 * blurScale)));
  const sigmaCore = Math.max(5.0, Math.min(16, Number((canvasW * 0.008 * blurScale).toFixed(1))));
  const sigmaContact = Math.max(1.5, Math.min(4.5, Number((canvasW * 0.0022 * Math.min(1.25, blurScale)).toFixed(1))));

  const [penumbraPng, umbraPng, corePng, contactPng] = await Promise.all([
    sharp(
      Buffer.from(
        wrapSvg(
          `${penumbraQuadD ? `<path d="${penumbraQuadD}" fill="#080B10" fill-opacity="${(0.16 * factor).toFixed(3)}"/>` : ''}
           <path d="${penumbraD}" fill="#080B10" fill-opacity="${(0.16 * factor).toFixed(3)}"/>`
        )
      )
    )
      .blur(sigmaPenumbra)
      .png()
      .toBuffer(),
    sharp(
      Buffer.from(
        wrapSvg(
          `${umbraQuadD ? `<path d="${umbraQuadD}" fill="#030508" fill-opacity="${(0.76 * factor).toFixed(3)}"/>` : ''}
           <path d="${umbraD}" fill="#030508" fill-opacity="${(0.76 * factor).toFixed(3)}"/>`
        )
      )
    )
      .blur(sigmaUmbra)
      .png()
      .toBuffer(),
    sharp(
      Buffer.from(
        wrapSvg(`<path d="${chassisAoD}" fill="#010204" fill-opacity="${(0.72 * factor).toFixed(3)}"/>`)
      )
    )
      .blur(sigmaCore)
      .png()
      .toBuffer(),
    sharp(
      Buffer.from(wrapSvg(`${tireShapes}`))
    )
      .blur(sigmaContact)
      .png()
      .toBuffer(),
  ]);

  const ambientBuf = await sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: penumbraPng, left: 0, top: 0 },
      { input: umbraPng, left: 0, top: 0 },
    ])
    .png()
    .toBuffer();

  const mergedContactBuf = await sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: corePng, left: 0, top: 0 },
      { input: contactPng, left: 0, top: 0 },
    ])
    .png()
    .toBuffer();

  return { ambientBuf, contactBuf: mergedContactBuf };
}

/**
 * Dual-Sharpness Perspective-Grounded Glossy Epoxy Concrete Reflection (Lallier Vimont v5):
 * Physically simulates glossy polished concrete with progressive depth roughness:
 *  - Near Pass (0..52% depth): Razor-crisp mirror blur (~0.8px) preserving wheel spokes, tire tread, bumper & headlights
 *  - Far Pass (20..100% depth): Smooth concrete roughness blur (~3.8px) fading seamlessly into the marble floor
 */
async function buildShowroomReflectionOverlay(
  resizedVehicle,
  vehRect,
  footprint,
  canvasW,
  canvasH,
  realism = {},
  clipBottomY = canvasH
) {
  const reflectionIntensity = Math.max(0, Math.min(100, Number(realism?.reflectionIntensity ?? 48)));
  const maxOpacity = Math.max(0, Math.min(0.68, (reflectionIntensity / 100) * 0.84));
  if (maxOpacity <= 0.015) return null;

  const reflBlur = Math.max(0.8, Math.min(10, Number(realism?.reflectionBlur ?? 2.0)));
  const fadeExp = Math.max(0.95, Math.min(2.6, Number(realism?.reflectionFade ?? 60) / 44));
  const offsetY = Math.round((Number(realism?.reflectionOffset ?? 0) / 100) * footprint.vehH);

  const { data: srcRgba, info } = await sharp(resizedVehicle)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const sw = info.width;
  const sh = info.height;
  const vehW = footprint.maxX - footprint.minX + 1;
  const vehH = footprint.vehH || footprint.maxY - footprint.minY + 1;
  const reflDepth = Math.max(32, Math.round(vehH * 0.50));
  if (vehW < 20 || reflDepth < 16) return null;

  const rGround = footprint.reflGroundY || footprint.groundY;
  let minGroundY = sh;
  let maxGroundY = 0;
  for (let x = footprint.minX; x <= footprint.maxX; x++) {
    const gy = rGround ? rGround[x] : footprint.maxY;
    if (gy < minGroundY) minGroundY = gy;
    if (gy > maxGroundY) maxGroundY = gy;
  }

  const outLeft = vehRect.left + footprint.minX;
  const outTop = Math.floor(vehRect.top + minGroundY) - 4 + offsetY;
  const outW = vehW;
  const outH = Math.ceil(maxGroundY - minGroundY) + reflDepth + 10;
  if (outW <= 4 || outH <= 4) return null;

  const nearBuf = Buffer.alloc(outW * outH * 4);
  const farBuf = Buffer.alloc(outW * outH * 4);

  for (let lx = footprint.minX; lx <= footprint.maxX; lx++) {
    const ox = lx - footprint.minX;
    const gy = rGround ? rGround[lx] : footprint.maxY;
    const hNorm = ox / Math.max(1, vehW - 1);
    const hFade = hNorm < 0.025 ? hNorm / 0.025 : hNorm > 0.975 ? (1 - hNorm) / 0.025 : 1;

    for (let dy = 0; dy < reflDepth; dy++) {
      // Flat-across-tire perspective vertical mirror so tires & bumper reflections stay 100% round & unbent!
      const sy = Math.round(gy - dy * 1.02);
      if (sy < 0 || sy >= sh) continue;

      const srcIdx = (sy * sw + lx) * 4;
      const srcA = srcRgba[srcIdx + 3];
      if (srcA < 16) continue;

      const oy = Math.round(vehRect.top + gy + dy + offsetY) - outTop;
      if (oy < 0 || oy >= outH) continue;

      const p = dy / Math.max(1, reflDepth - 1); // 0 at contact -> 1 at far tail
      const t = 1 - p;

      // Fresnel boost: bright paint/chrome/lights gleam stronger on polished concrete
      const r0 = srcRgba[srcIdx];
      const g0 = srcRgba[srcIdx + 1];
      const b0 = srcRgba[srcIdx + 2];
      const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;
      const fresnelLift = 0.94 + lum * 0.24;

      const totalFade = Math.min(0.82, maxOpacity * fresnelLift) * hFade * Math.pow(t, fadeExp);
      const baseA = srcA * totalFade;
      if (baseA <= 1.5) continue;

      // Preserve exact true vehicle paint color & glossy chroma in reflection (scaled by colorReflectionIntensity)
      const colorFactor = Math.max(0, Math.min(100, Number(realism?.colorReflectionIntensity ?? 75))) / 100;
      const gray = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
      // 0% colorReflection -> classic subtle concrete desat (0.78); 75..100% -> 100%+ exact true paint chroma!
      const satGain = 0.78 + colorFactor * 0.42;
      const lumGain = 1.02 + colorFactor * 0.04;
      const rr = Math.max(0, Math.min(255, Math.round((gray + (r0 - gray) * satGain) * lumGain)));
      const rg = Math.max(0, Math.min(255, Math.round((gray + (g0 - gray) * satGain) * lumGain)));
      const rb = Math.max(0, Math.min(255, Math.round((gray + (b0 - gray) * satGain) * lumGain)));

      // Smooth depth crossfade between crisp near pass (0..52%) and soft far pass (20..100%)
      const farRatio = p <= 0.18 ? 0 : p >= 0.54 ? 1 : (p - 0.18) / 0.36;
      const nearRatio = 1 - farRatio;

      const dstIdx = (oy * outW + ox) * 4;
      if (nearRatio > 0.01) {
        nearBuf[dstIdx] = rr;
        nearBuf[dstIdx + 1] = rg;
        nearBuf[dstIdx + 2] = rb;
        nearBuf[dstIdx + 3] = Math.min(255, Math.round(baseA * nearRatio));
      }
      if (farRatio > 0.01) {
        farBuf[dstIdx] = rr;
        farBuf[dstIdx + 1] = rg;
        farBuf[dstIdx + 2] = rb;
        farBuf[dstIdx + 3] = Math.min(255, Math.round(baseA * farRatio));
      }
    }
  }

  const nearSigma = Math.max(0.6, Math.min(3.0, Number((reflBlur * 0.42).toFixed(2))));
  const farSigma = Math.max(2.2, Math.min(12.0, Number((reflBlur * 1.95).toFixed(2))));

  const [nearPng, farPng] = await Promise.all([
    sharp(nearBuf, { raw: { width: outW, height: outH, channels: 4 } })
      .blur(nearSigma)
      .png()
      .toBuffer(),
    sharp(farBuf, { raw: { width: outW, height: outH, channels: 4 } })
      .blur(farSigma)
      .png()
      .toBuffer(),
  ]);

  const reflPng = await sharp({
    create: { width: outW, height: outH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: farPng, left: 0, top: 0 },
      { input: nearPng, left: 0, top: 0 },
    ])
    .png()
    .toBuffer();

  const cropLeft = Math.max(0, -outLeft);
  const cropTop = Math.max(0, -outTop);
  const pasteLeft = Math.max(0, outLeft);
  const pasteTop = Math.max(0, outTop);
  const visW = Math.min(outW - cropLeft, canvasW - pasteLeft);
  const visH = Math.min(outH - cropTop, Math.round(clipBottomY) - pasteTop);

  if (visW <= 4 || visH <= 4) return null;

  let clipped = reflPng;
  if (cropLeft > 0 || cropTop > 0 || visW < outW || visH < outH) {
    clipped = await sharp(reflPng)
      .extract({ left: cropLeft, top: cropTop, width: visW, height: visH })
      .png()
      .toBuffer();
  }

  return { input: clipped, left: pasteLeft, top: pasteTop };
}

/**
 * In-Shadow Exact Car Paint Color Reflection / GI Floor Bounce:
 * Projects the car's exact lower-body paint & headlight colors directly INTO the shadowed floor pool
 * beneath the bumpers, rocker panels, and doors so the shadow carries authentic color reflection
 * (e.g. crimson bounce under a red car, sapphire sheen under a blue car, pearl glow under a white car).
 */
async function buildInShadowColorReflectionOverlay(
  resizedVehicle,
  vehRect,
  footprint,
  canvasW,
  canvasH,
  realism = {},
  clipBottomY = canvasH
) {
  const colorIntensity = Math.max(0, Math.min(100, Number(realism?.colorReflectionIntensity ?? 75)));
  const shadowIntensity = Math.max(0, Math.min(100, Number(realism?.shadowIntensity ?? 84)));
  const factor = (colorIntensity / 100) * Math.max(0.35, shadowIntensity / 100);
  if (factor <= 0.03) return null;

  const { data: srcRgba, info } = await sharp(resizedVehicle)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const sw = info.width;
  const sh = info.height;
  const vehW = footprint.maxX - footprint.minX + 1;
  const vehH = footprint.vehH || footprint.maxY - footprint.minY + 1;
  if (vehW < 24 || vehH < 20) return null;

  const paint = extractVehicleLowerPaintProfile(srcRgba, sw, sh, footprint);
  const sizeScale = Math.max(0.65, Math.min(1.45, Number(realism?.shadowSize ?? 100) / 100));
  const distPx = Math.round(((Number(realism?.shadowDistance ?? 1) - 1) / 100) * vehH * 0.35);

  const upReach = Math.max(6, Math.round(vehH * 0.035));
  const downReach = Math.max(16, Math.round(vehH * 0.135 * sizeScale));

  const sGround = footprint.shadowGroundY || footprint.groundY;
  let minGroundY = sh;
  let maxGroundY = 0;
  for (let x = footprint.minX; x <= footprint.maxX; x++) {
    const gy = sGround ? sGround[x] : footprint.maxY;
    if (gy < minGroundY) minGroundY = gy;
    if (gy > maxGroundY) maxGroundY = gy;
  }

  const outLeft = vehRect.left + footprint.minX;
  const outTop = Math.floor(vehRect.top + minGroundY + distPx) - upReach - 4;
  const outW = vehW;
  const outH = Math.ceil(maxGroundY - minGroundY) + upReach + downReach + 12;
  if (outW <= 4 || outH <= 4) return null;

  const buf = Buffer.alloc(outW * outH * 4);

  for (let lx = footprint.minX; lx <= footprint.maxX; lx++) {
    const pw = paint.paintWeight[lx];
    if (pw <= 0.02) continue;

    const ox = lx - footprint.minX;
    const gy = (sGround ? sGround[lx] : footprint.maxY) + distPx;
    const hNorm = ox / Math.max(1, vehW - 1);
    const hTaper = Math.pow(Math.max(0, Math.sin(Math.PI * hNorm)), 0.45);

    // Enrich sampled paint color slightly so the bounce stays true-hue inside dark shadows
    const r0 = paint.paintR[lx];
    const g0 = paint.paintG[lx];
    const b0 = paint.paintB[lx];
    const gray = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
    const chroma = paint.paintChroma[lx];
    const boost = 1.24;
    const rr = Math.max(0, Math.min(255, Math.round(gray + (r0 - gray) * boost)));
    const rg = Math.max(0, Math.min(255, Math.round(gray + (g0 - gray) * boost)));
    const rb = Math.max(0, Math.min(255, Math.round(gray + (b0 - gray) * boost)));

    // Colorful cars cast stronger visible hue bounce inside the shadow; white/silver cars cast soft luminous sheen
    const chromaScale = 0.42 + Math.min(1, chroma * 2.4) * 0.58;
    const colPeakAlpha = Math.min(0.46, 0.34 * factor * pw * hTaper * chromaScale);
    if (colPeakAlpha <= 0.008) continue;

    for (let dy = -upReach; dy <= downReach; dy++) {
      const oy = Math.round(vehRect.top + gy + dy) - outTop;
      if (oy < 0 || oy >= outH) continue;

      let vFalloff;
      if (dy < 0) {
        vFalloff = Math.pow(1 + dy / Math.max(1, upReach), 1.4);
      } else {
        const t = 1 - dy / Math.max(1, downReach);
        vFalloff = Math.pow(Math.max(0, t), 1.55);
      }

      const outA = Math.round(255 * colPeakAlpha * vFalloff);
      if (outA <= 1) continue;

      const idx = (oy * outW + ox) * 4;
      buf[idx] = rr;
      buf[idx + 1] = rg;
      buf[idx + 2] = rb;
      buf[idx + 3] = outA;
    }
  }

  const bounceSigma = Math.max(6, Math.min(22, Number((canvasW * 0.0095).toFixed(1))));
  const bouncePng = await sharp(buf, { raw: { width: outW, height: outH, channels: 4 } })
    .blur(bounceSigma)
    .png()
    .toBuffer();

  const cropLeft = Math.max(0, -outLeft);
  const cropTop = Math.max(0, -outTop);
  const pasteLeft = Math.max(0, outLeft);
  const pasteTop = Math.max(0, outTop);
  const visW = Math.min(outW - cropLeft, canvasW - pasteLeft);
  const visH = Math.min(outH - cropTop, Math.round(clipBottomY) - pasteTop);

  if (visW <= 4 || visH <= 4) return null;

  let clipped = bouncePng;
  if (cropLeft > 0 || cropTop > 0 || visW < outW || visH < outH) {
    clipped = await sharp(bouncePng)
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
  cutoutBuffer = null,
  glassMaskBuffer = null,
  backgroundType = 'transparent', // 'transparent' | 'preset' | 'solid' | 'custom'
  backgroundId = '',
  customBackgroundUrl = '',
  bgColor = '#FFFFFF',
  bgTransform = { x: 0, y: 0, scale: 1 },
  transform = { x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 },
  realism = {
    shadowIntensity: 88,
    shadowBlur: 14,
    reflectionIntensity: 0,
    reflectionBlur: 2,
    reflectionFade: 60,
    colorReflectionIntensity: 0,
    lightReflectionIntensity: 0,
    matchLighting: false,
  },
  material = null,
  branding = null,
  quality = 'hd', // '500kb' | 'hd'
  format = 'png', // 'png' | 'jpeg' | 'webp'
  outputWidth = 0,
  outputHeight = 0,
  qualityPct = 92,
}) {
  const cutoutBuf = cutoutBuffer || (await loadImageBufferFromUrl(cutoutUrl));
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

  // Load dedicated see-through glass mask (if enabled & available) so it transforms 1:1 with the cutout
  const glassEnabled = material?.glassEnabled !== false;
  const resolvedGlassMaskUrl =
    glassEnabled && (material?.glassMaskUrl || (material?.mode === 'glass' && material?.materialMaskUrl))
      ? material.glassMaskUrl || material.materialMaskUrl
      : '';
  let workingGlassMask = null;
  if (hasBackground && glassEnabled && (glassMaskBuffer || resolvedGlassMaskUrl)) {
    try {
      const rawGlassBuf = glassMaskBuffer || (await loadImageBufferFromUrl(resolvedGlassMaskUrl));
      if (rawGlassBuf) {
        workingGlassMask = await sharp(rawGlassBuf)
          .resize(srcW, srcH, { fit: 'fill' })
          .ensureAlpha()
          .png()
          .toBuffer();
      }
    } catch {
      workingGlassMask = null;
    }
  }

  // Consistently trim excess transparent borders so bulk images frame identically (applying IDENTICAL crop to glassMask!)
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
      if (workingGlassMask) {
        workingGlassMask = await sharp(workingGlassMask)
          .extract({ left: exLeft, top: exTop, width: exW, height: exH })
          .png()
          .toBuffer();
      }
      workW = exW;
      workH = exH;
    }
  }

  if (flipX) {
    workingCutout = await sharp(workingCutout).flop().png().toBuffer();
    if (workingGlassMask) {
      workingGlassMask = await sharp(workingGlassMask).flop().png().toBuffer();
    }
  }
  if (Math.abs(rotateDeg) >= 0.5) {
    workingCutout = await sharp(workingCutout)
      .rotate(rotateDeg, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    if (workingGlassMask) {
      workingGlassMask = await sharp(workingGlassMask)
        .rotate(rotateDeg, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
    }
    const rotMeta = await sharp(workingCutout).metadata();
    workW = rotMeta.width || workW;
    workH = rotMeta.height || workH;
  }

  // Fit product preserving exact original proportions with heroic dealership showroom presence
  const effectiveScale = hasBackground ? scale * 0.94 : scale;
  const fitRatio = Math.min((canvasW * 0.92) / workW, (canvasH * 0.72) / workH) * effectiveScale;
  const targetW = Math.max(32, Math.round(workW * fitRatio));
  const targetH = Math.max(32, Math.round(workH * fitRatio));

  let resizedVehicle = await sharp(workingCutout)
    .resize({ width: targetW, height: targetH, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  let resizedGlassMask = null;
  if (workingGlassMask) {
    resizedGlassMask = await sharp(workingGlassMask)
      .resize({ width: targetW, height: targetH, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .ensureAlpha()
      .raw()
      .toBuffer();
  }

  const lightReflVal = Number(realism?.lightReflectionIntensity ?? 0);
  const bgLights =
    hasBackground && bgCanvasPng && lightReflVal > 0
      ? await analyzeBackgroundLighting(bgCanvasPng)
      : null;

  // Preserve exact original car paint colour, badges & wheels unless user explicitly enables matchLighting
  if (hasBackground && bgCanvasPng && realism?.matchLighting === true) {
    resizedVehicle = await harmonizeVehicleLighting(resizedVehicle, bgCanvasPng);
  }
  if (hasBackground && bgLights && lightReflVal > 0) {
    resizedVehicle = await applyShowroomLightReflectionsOnVehicle(
      resizedVehicle,
      bgLights,
      realism,
      Boolean(resizedGlassMask)
    );
  }

  const hasBottomBanner =
    presetMeta?.category === 'Dealership' || Boolean(branding?.enabled && branding?.bannerEnabled);
  const clipBottomY = hasBottomBanner ? Math.round(canvasH * 0.88) : canvasH;
  const defaultFloorOffsetY = hasBackground ? (hasBottomBanner ? 0.05 : 0.09) : 0;

  const left = Math.round((canvasW - targetW) / 2 + offsetX * canvasW);
  const top = Math.round((canvasH - targetH) / 2 + (offsetY + defaultFloorOffsetY) * canvasH);

  // TASK 1: Smooth Opacity-Based Automotive Glass (lowers window alpha cleanly so new BG shows through!)
  if (hasBackground && bgCanvasPng && resizedGlassMask) {
    const carRawObj = await sharp(resizedVehicle)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    compositeSeeThroughGlassInPlace({
      carRgba: carRawObj.data,
      carW: carRawObj.info.width,
      carH: carRawObj.info.height,
      glassMaskRgba: resizedGlassMask,
      options: {
        frontTint: material?.frontGlassTint ?? 42,
        rearTint: material?.rearGlassTint ?? 58,
        isChromaCutout: material?.glassSource === 'chroma-cutout',
      },
    });

    resizedVehicle = await sharp(carRawObj.data, {
      raw: { width: carRawObj.info.width, height: carRawObj.info.height, channels: 4 },
    })
      .png()
      .toBuffer();
  }

  // Apply non-destructive Edge Refinement + Legacy Glass / Chrome Material Compositing on Layer 3
  if (hasMaterialEdits) {
    resizedVehicle = await applyMaterialAndEdgeProcessing(
      resizedVehicle,
      bgCanvasPng,
      left,
      top,
      canvasW,
      canvasH,
      // Avoid double-applying legacy glass alpha fade if dedicated see-through glass already ran
      resizedGlassMask && material?.mode === 'glass' ? { ...material, mode: 'opaque' } : material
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
  let floorLightLayer = null;
  let reflectionLayer = null;

  if (hasBackground && overlayBuf) {
    const shadowIntensity = Math.max(0, Math.min(100, Number(realism?.shadowIntensity ?? 88)));
    const reflectionIntensity = Math.max(0, Math.min(100, Number(realism?.reflectionIntensity ?? 0)));
    const colorReflIntensity = Math.max(0, Math.min(100, Number(realism?.colorReflectionIntensity ?? 0)));
    const lightReflIntensity = Math.max(0, Math.min(100, Number(realism?.lightReflectionIntensity ?? 0)));

    const needsFootprint = shadowIntensity > 0 || reflectionIntensity > 0 || colorReflIntensity > 0;
    const [floorLightBuf, footprint] = await Promise.all([
      bgLights && lightReflIntensity > 0
        ? buildFloorLightReflectionOverlay(canvasW, canvasH, bgLights, realism, clipBottomY)
        : Promise.resolve(null),
      needsFootprint ? analyzeVehicleFootprint(resizedVehicle) : Promise.resolve(null),
    ]);

    if (floorLightBuf) {
      floorLightLayer = { input: floorLightBuf, left: 0, top: 0, blend: 'screen' };
    }

    if (footprint) {
      const vehRect = { left, top };

      // Parallelized rendering of shadow, in-shadow exact color bounce, and dual-sharpness floor reflection
      const [shadowParts, colorBounceLayer, reflLayer] = await Promise.all([
        shadowIntensity > 0
          ? buildGroundShadowOverlay(canvasW, canvasH, vehRect, footprint, realism, clipBottomY)
          : Promise.resolve(null),
        colorReflIntensity > 0 && (shadowIntensity > 0 || reflectionIntensity > 0)
          ? buildInShadowColorReflectionOverlay(
              resizedVehicle,
              vehRect,
              footprint,
              canvasW,
              canvasH,
              realism,
              clipBottomY
            )
          : Promise.resolve(null),
        reflectionIntensity > 0
          ? buildShowroomReflectionOverlay(
              resizedVehicle,
              vehRect,
              footprint,
              canvasW,
              canvasH,
              realism,
              clipBottomY
            )
          : Promise.resolve(null),
      ]);

      reflectionLayer = reflLayer;

      // Exact physical showroom layer stack:
      // 1. Ambient full-width drop shadow & undercarriage umbra (darkens floor)
      // 2. Exact car paint color reflection / GI bounce INSIDE the shadow pool
      // 3. Dual-sharpness true-color glossy floor reflection (gleams cleanly over shadow)
      // 4. Pitch-black tire contact occlusion & inner chassis crease (locks tires onto concrete)
      if (shadowParts?.ambientBuf) {
        layers.push({ input: shadowParts.ambientBuf, left: 0, top: 0 });
      }
      if (colorBounceLayer) {
        layers.push(colorBounceLayer);
      }
      if (reflectionLayer) {
        layers.push(reflectionLayer);
      }
      if (shadowParts?.contactBuf) {
        layers.push({ input: shadowParts.contactBuf, left: 0, top: 0 });
      }
    }
  }

  if (floorLightLayer) {
    layers.unshift(floorLightLayer);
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
