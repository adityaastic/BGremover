/**
 * Shared Zero-Dependency Automotive See-Through Glass Compositor
 * Runs IDENTICALLY in Node.js (sharp RGBA buffers) and Browser (HTML5 Canvas ImageData)
 * so Live Editor Preview, Download Export, and Bulk Mode produce matching glass results.
 *
 * How it works:
 *  - Reads the separate 2-zone glass mask aligned 1:1 with the vehicle cutout:
 *      R channel = Front glass (windshield + front side windows) -> lighter smoke tint
 *      G channel = Rear glass (rear side windows + quarter glass + rear window) -> darker privacy tint
 *      (Legacy pure-white manual masks with R=G=B=255 are treated as Front glass by default.)
 *  - Inside the glass mask, separates:
 *      1. Solid dark cabin interior occluders (seats, headrests, dashboard, steering wheel,
 *         interior mirror, wipers, black window frames, pillars) -> kept 100% opaque.
 *      2. See-through glass openings (where the old garage walls, forklift, curtains, lights,
 *         or other cars were visible) -> 100% REPLACED by the exact aligned pixels of the NEW
 *         background with neutral dark automotive smoke tint + preserved natural specular glare.
 *  - Outside the glass mask (paint, badges, grille, mirrors, wheels, tyres): 100% UNTOUCHED.
 */

function smoothstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Fast O(N) separable box blur on Float32Array (works identically in Node.js and Browser)
function boxBlurFloat32(src, w, h, radius) {
  if (radius <= 0) return src;
  const n = w * h;
  const tmp = new Float32Array(n);
  const dst = new Float32Array(n);
  const diam = 2 * radius + 1;

  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let dx = -radius; dx <= radius; dx++) {
      sum += src[row + Math.max(0, Math.min(w - 1, dx))];
    }
    tmp[row] = sum / diam;
    for (let x = 1; x < w; x++) {
      const addX = x + radius < w ? x + radius : w - 1;
      const subX = x - radius - 1 >= 0 ? x - radius - 1 : 0;
      sum += src[row + addX] - src[row + subX];
      tmp[row + x] = sum / diam;
    }
  }

  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      sum += tmp[Math.max(0, Math.min(h - 1, dy)) * w + x];
    }
    dst[x] = sum / diam;
    for (let y = 1; y < h; y++) {
      const addY = y + radius < h ? y + radius : h - 1;
      const subY = y - radius - 1 >= 0 ? y - radius - 1 : 0;
      sum += tmp[addY * w + x] - tmp[subY * w + x];
      dst[y * w + x] = sum / diam;
    }
  }

  return dst;
}

/**
 * Mutates `carRgba` in-place (preserving exact vehicle alpha & non-glass pixels untouched)
 * by compositing the aligned new background through detected car glass regions.
 */
export function compositeSeeThroughGlassInPlace({
  carRgba,
  carW,
  carH,
  glassMaskRgba,
  bgRgba = null,
  bgW = 0,
  bgH = 0,
  bgChannels = 4,
  pasteLeft = 0,
  pasteTop = 0,
  solidBgRgb = null,
  options = {},
}) {
  if (!carRgba || !glassMaskRgba || carW <= 0 || carH <= 0) return;

  const frontTint = Math.max(0, Math.min(0.92, Number(options.frontTint ?? 38) / 100));
  const rearTint = Math.max(0, Math.min(0.95, Number(options.rearTint ?? 68) / 100));
  const glareKeep = Math.max(0, Math.min(1, Number(options.glarePreserve ?? 48) / 100));
  const interiorMid = Math.max(0.07, Math.min(0.24, Number(options.interiorThreshold ?? 12.5) / 100));

  const hasBgBuffer = Boolean(bgRgba && bgW > 0 && bgH > 0);
  const fallbackR = solidBgRgb ? solidBgRgb[0] : 225;
  const fallbackG = solidBgRgb ? solidBgRgb[1] : 228;
  const fallbackB = solidBgRgb ? solidBgRgb[2] : 232;

  // Neutral automotive smoke tint base (cool charcoal glass — zero green/brown cast)
  const tintBaseR = 12;
  const tintBaseG = 15;
  const tintBaseB = 18;

  const lowCut = Math.max(0.045, interiorMid - 0.055);
  const highCut = Math.min(0.28, interiorMid + 0.075);

  const n = carW * carH;
  const rawSeeThrough = new Float32Array(n);
  const maskWeightArr = new Float32Array(n);
  const rearRatioArr = new Float32Array(n);

  // Track vertical span of glass pixels for subtle natural top-of-window sun-strip darkening
  let minGlassY = carH;
  let maxGlassY = 0;
  let activeGlassPixels = 0;

  // Pass 1: Decode 2-zone glass mask & compute raw per-pixel interior vs see-through probability
  for (let y = 0; y < carH; y++) {
    const row = y * carW;
    for (let x = 0; x < carW; x++) {
      const pIdx = row + x;
      const idx = pIdx * 4;
      if (carRgba[idx + 3] < 24) continue;

      const mA = glassMaskRgba[idx + 3];
      if (mA < 10) continue;

      const mR = glassMaskRgba[idx] / 255;
      const mG = glassMaskRgba[idx + 1] / 255;
      const mB = glassMaskRgba[idx + 2] / 255;
      const maskAlpha = mA / 255;

      let frontW = mR;
      let rearW = mG;
      if (mB > 0.5 && Math.abs(mR - mG) < 0.15) {
        frontW = maskAlpha;
        rearW = 0;
      }

      const gWeight = Math.min(1, Math.max(frontW, rearW, maskAlpha * 0.95));
      if (gWeight < 0.04) continue;

      const zoneSum = frontW + rearW;
      const rearRatio = zoneSum > 0.01 ? rearW / zoneSum : 0;

      maskWeightArr[pIdx] = gWeight;
      rearRatioArr[pIdx] = rearRatio;
      if (y < minGlassY) minGlassY = y;
      if (y > maxGlassY) maxGlassY = y;
      activeGlassPixels++;

      const r0 = carRgba[idx];
      const g0 = carRgba[idx + 1];
      const b0 = carRgba[idx + 2];
      const maxC = Math.max(r0, g0, b0);
      const minC = Math.min(r0, g0, b0);
      const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;
      const sat = maxC > 4 ? (maxC - minC) / maxC : 0;

      // Colored garage leaks (yellow forklift, red lift, beige curtains, warm wood) always count as see-through
      const colorLeakBoost = sat > 0.15 && lum > 0.07 ? Math.min(0.16, (sat - 0.15) * 0.38) : 0;
      const effLum = lum + colorLeakBoost;

      const zoneShift = rearRatio * 0.022;
      rawSeeThrough[pIdx] = smoothstep(
        Math.max(0.035, lowCut - zoneShift),
        Math.max(0.10, highCut - zoneShift),
        effLum
      );
    }
  }

  if (activeGlassPixels === 0) return;

  // Pass 2: Two-pass spatial smoothing on the interior/see-through matte eliminates pixelated JPEG noise
  // and produces soft, photographic anti-aliased silhouettes around seats, headrests, mirror & wipers!
  const blurRad = Math.max(2, Math.min(5, Math.round(Math.max(carW, carH) / 360)));
  const smoothSeeThrough = boxBlurFloat32(
    boxBlurFloat32(rawSeeThrough, carW, carH, blurRad),
    carW,
    carH,
    Math.max(1, blurRad - 1)
  );

  const glassSpanH = Math.max(1, maxGlassY - minGlassY);

  // Pass 3: Replace old garage pixels 100% with aligned tinted NEW background + subtle glass glare
  for (let y = minGlassY; y <= maxGlassY; y++) {
    const bgY = hasBgBuffer ? Math.max(0, Math.min(bgH - 1, Math.round(pasteTop + y))) : 0;
    const carRow = y * carW;
    const bgRow = bgY * bgW;
    const glassRelY = (y - minGlassY) / glassSpanH;
    // Natural automotive top-of-glass shade band (subtle 10% extra darkening near roofline)
    const sunStripTint = glassRelY < 0.28 ? (1 - glassRelY / 0.28) * 0.11 : 0;

    for (let x = 0; x < carW; x++) {
      const pIdx = carRow + x;
      const gWeight = maskWeightArr[pIdx];
      if (gWeight < 0.04) continue;

      const seeThrough = smoothSeeThrough[pIdx];
      const replaceW = gWeight * seeThrough;
      if (replaceW < 0.015) continue;

      const idx = pIdx * 4;
      const r0 = carRgba[idx];
      const g0 = carRgba[idx + 1];
      const b0 = carRgba[idx + 2];
      const maxC = Math.max(r0, g0, b0);
      const minC = Math.min(r0, g0, b0);
      const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;
      const sat = maxC > 4 ? (maxC - minC) / maxC : 0;

      const rearRatio = rearRatioArr[pIdx];
      const baseTint = frontTint * (1 - rearRatio) + rearTint * rearRatio;
      const tint = Math.min(0.94, baseTint + sunStripTint * (1 - rearRatio * 0.5));

      let bgR = fallbackR;
      let bgG = fallbackG;
      let bgB = fallbackB;
      if (hasBgBuffer) {
        const bgX = Math.max(0, Math.min(bgW - 1, Math.round(pasteLeft + x)));
        const bIdx = (bgRow + bgX) * bgChannels;
        bgR = bgRgba[bIdx];
        bgG = bgRgba[bIdx + 1];
        bgB = bgRgba[bIdx + 2];
      }

      const trans = 1 - tint;
      const bgGray = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
      const cleanBgR = bgR * 0.88 + bgGray * 0.12;
      const cleanBgG = bgG * 0.88 + bgGray * 0.12;
      const cleanBgB = bgB * 0.90 + bgGray * 0.10;

      let glassR = cleanBgR * trans + tintBaseR * tint;
      let glassG = cleanBgG * trans + tintBaseG * tint;
      let glassB = cleanBgB * trans + tintBaseB * tint;

      // Preserve crisp natural specular white glare streaks on curved exterior glass (lum > 0.86, low sat)
      if (glareKeep > 0.02 && lum > 0.85 && sat < 0.13) {
        const glareStrength =
          smoothstep(0.85, 0.97, lum) * (1 - sat / 0.13) * 0.58 * glareKeep;
        if (glareStrength > 0.005) {
          glassR = 255 - (255 - glassR) * (1 - glareStrength);
          glassG = 255 - (255 - glassG) * (1 - glareStrength);
          glassB = 255 - (255 - glassB) * (1 - glareStrength);
        }
      }

      carRgba[idx] = Math.max(0, Math.min(255, Math.round(r0 * (1 - replaceW) + glassR * replaceW)));
      carRgba[idx + 1] = Math.max(0, Math.min(255, Math.round(g0 * (1 - replaceW) + glassG * replaceW)));
      carRgba[idx + 2] = Math.max(0, Math.min(255, Math.round(b0 * (1 - replaceW) + glassB * replaceW)));
    }
  }
}
