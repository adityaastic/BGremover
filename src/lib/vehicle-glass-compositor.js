/**
 * Shared Zero-Dependency Automotive See-Through Glass Compositor (v2 — Guided Edge-Preserving)
 * Runs IDENTICALLY in Node.js (sharp RGBA buffers) and Browser (HTML5 Canvas ImageData)
 * so Live Editor Preview, Download Export, and Bulk Mode produce matching glass results.
 *
 * How it works:
 *  - Reads the separate 2-zone glass mask aligned 1:1 with the vehicle cutout:
 *      R channel = Front glass (windshield + front side windows) -> lighter cool automotive tint
 *      G channel = Rear glass (rear side windows + quarter glass + rear window) -> darker privacy tint
 *      (Legacy pure-white manual masks with R=G=B=255 are treated as Front glass by default.)
 *  - Inside the glass mask:
 *      1. Classifies pitch-black solid interior occluders (seats, headrests, steering wheel,
 *         dashboard, interior mirror, wipers, window frames, pillars) vs. see-through openings
 *         (old garage walls, forklift, curtains, lights, shelving, other cars).
 *      2. Bridges thin dark garage clutter (e.g. metal shelving bars surrounded by bright glass)
 *         while preserving thick black interior seats/headrests.
 *      3. Refines the interior matte using an O(N) edge-preserving Guided Filter guided by the
 *         car's own luminance so headrests/pillars stay razor-sharp while flat glass is silky-smooth.
 *      4. Replaces 100% of old garage pixels with exact aligned pixels of the NEW background +
 *         realistic automotive smoke tint (subtle green-charcoal front, deep charcoal rear) +
 *         crisp natural exterior glass glare.
 *  - Outside the glass mask (paint, badges, grille, mirrors, wheels, tyres): 100% UNTOUCHED.
 */

function smoothstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Fast O(N) separable box filter on Float32Array (works identically in Node.js and Browser)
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
 * O(N) Edge-Preserving Guided Filter (He et al.):
 * Keeps headrest, steering wheel, mirror & pillar silhouettes razor-sharp along luminance edges `guide`,
 * while eliminating JPEG speckle & posterization inside flat glass areas.
 */
function guidedFilterFloat32(guide, src, w, h, radius, eps) {
  const n = w * h;
  const meanI = boxBlurFloat32(guide, w, h, radius);
  const meanP = boxBlurFloat32(src, w, h, radius);

  const II = new Float32Array(n);
  const IP = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const g = guide[i];
    II[i] = g * g;
    IP[i] = g * src[i];
  }

  const corrI = boxBlurFloat32(II, w, h, radius);
  const corrIP = boxBlurFloat32(IP, w, h, radius);

  const a = new Float32Array(n);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const varI = Math.max(0, corrI[i] - meanI[i] * meanI[i]);
    const covIP = corrIP[i] - meanI[i] * meanP[i];
    const ai = covIP / (varI + eps);
    a[i] = ai;
    b[i] = meanP[i] - ai * meanI[i];
  }

  const meanA = boxBlurFloat32(a, w, h, radius);
  const meanB = boxBlurFloat32(b, w, h, radius);

  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = meanA[i] * guide[i] + meanB[i];
    out[i] = v < 0 ? 0 : v > 1 ? 1 : v;
  }
  return out;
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

  const frontTint = Math.max(0, Math.min(0.92, Number(options.frontTint ?? 30) / 100));
  const rearTint = Math.max(0, Math.min(0.95, Number(options.rearTint ?? 70) / 100));
  const glareKeep = Math.max(0, Math.min(1, Number(options.glarePreserve ?? 45) / 100));
  const interiorMid = Math.max(0.06, Math.min(0.22, Number(options.interiorThreshold ?? 11.0) / 100));

  const hasBgBuffer = Boolean(bgRgba && bgW > 0 && bgH > 0);
  const fallbackR = solidBgRgb ? solidBgRgb[0] : 225;
  const fallbackG = solidBgRgb ? solidBgRgb[1] : 228;
  const fallbackB = solidBgRgb ? solidBgRgb[2] : 232;

  // Front glass: subtle cool automotive tempered-glass green-charcoal; Rear: deep neutral charcoal privacy tint
  const frontBaseR = 14;
  const frontBaseG = 20;
  const frontBaseB = 19;
  const rearBaseR = 10;
  const rearBaseG = 12;
  const rearBaseB = 14;

  const lowCut = Math.max(0.04, interiorMid - 0.05);
  const highCut = Math.min(0.25, interiorMid + 0.065);

  const n = carW * carH;
  const guideLum = new Float32Array(n);
  const rawSeeThrough = new Float32Array(n);
  const maskWeightArr = new Float32Array(n);
  const rearRatioArr = new Float32Array(n);

  let minGlassY = carH;
  let maxGlassY = 0;
  let activeGlassPixels = 0;

  // Pass 1: Decode 2-zone glass mask & compute raw per-pixel interior vs see-through probability
  for (let y = 0; y < carH; y++) {
    const row = y * carW;
    for (let x = 0; x < carW; x++) {
      const pIdx = row + x;
      const idx = pIdx * 4;
      const r0 = carRgba[idx];
      const g0 = carRgba[idx + 1];
      const b0 = carRgba[idx + 2];
      const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;
      guideLum[pIdx] = lum;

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

      const maxC = Math.max(r0, g0, b0);
      const minC = Math.min(r0, g0, b0);
      const sat = maxC > 4 ? (maxC - minC) / maxC : 0;

      // Colored/warm garage leaks (yellow forklift, red lift, beige curtains, brown metal racks)
      // always classify as see-through rather than neutral black car seats
      const colorLeakBoost = sat > 0.13 && lum > 0.055 ? Math.min(0.18, (sat - 0.13) * 0.44) : 0;
      const warmRackBoost = r0 > b0 + 5 && lum > 0.055 ? Math.min(0.09, ((r0 - b0 - 5) / 255) * 0.75) : 0;
      const effLum = lum + colorLeakBoost + warmRackBoost;

      const zoneShift = rearRatio * 0.018;
      rawSeeThrough[pIdx] = smoothstep(
        Math.max(0.032, lowCut - zoneShift),
        Math.max(0.095, highCut - zoneShift),
        effLum
      );
    }
  }

  if (activeGlassPixels === 0) return;

  // Pass 1B: Bridge thin dark vertical garage clutter (e.g., shelving bars or door mullions behind the windshield)
  // that are surrounded on BOTH left and right within ±1.6% of car width by bright see-through openings,
  // while leaving thick solid dark headrests, seats, pillars & steering wheel 100% untouched.
  const bridgeSpan = Math.max(6, Math.min(26, Math.round(carW * 0.016)));
  for (let y = minGlassY; y <= maxGlassY; y++) {
    const row = y * carW;
    for (let x = bridgeSpan; x < carW - bridgeSpan; x++) {
      const pIdx = row + x;
      if (maskWeightArr[pIdx] < 0.15) continue;
      if (rawSeeThrough[pIdx] >= 0.75) continue;
      // Never bridge pitch-black cabin interior (seats/headrests are < 0.048 lum)
      if (guideLum[pIdx] < 0.048) continue;

      let leftBright = false;
      let rightBright = false;
      for (let d = 2; d <= bridgeSpan; d += 2) {
        if (!leftBright && maskWeightArr[pIdx - d] > 0.15 && rawSeeThrough[pIdx - d] > 0.72) {
          leftBright = true;
        }
        if (!rightBright && maskWeightArr[pIdx + d] > 0.15 && rawSeeThrough[pIdx + d] > 0.72) {
          rightBright = true;
        }
        if (leftBright && rightBright) break;
      }
      if (leftBright && rightBright) {
        rawSeeThrough[pIdx] = Math.max(rawSeeThrough[pIdx], 0.92);
      }
    }
  }

  // Pass 2: Edge-preserving Guided Filter on the see-through matte (sharp headrests/pillars, smooth glass!)
  const guideRad = Math.max(3, Math.min(7, Math.round(Math.max(carW, carH) / 240)));
  const refinedSeeThrough = guidedFilterFloat32(guideLum, rawSeeThrough, carW, carH, guideRad, 0.0022);

  const glassSpanH = Math.max(1, maxGlassY - minGlassY);

  // Pass 3: Replace old garage pixels 100% with aligned tinted NEW background + subtle exterior glass glare
  for (let y = minGlassY; y <= maxGlassY; y++) {
    const bgY = hasBgBuffer ? Math.max(0, Math.min(bgH - 1, Math.round(pasteTop + y))) : 0;
    const carRow = y * carW;
    const bgRow = bgY * bgW;
    const glassRelY = (y - minGlassY) / glassSpanH;
    // Natural subtle top-of-windshield shade band near roofline
    const sunStripTint = glassRelY < 0.24 ? (1 - glassRelY / 0.24) * 0.09 : 0;

    for (let x = 0; x < carW; x++) {
      const pIdx = carRow + x;
      const gWeight = maskWeightArr[pIdx];
      if (gWeight < 0.04) continue;

      const seeThrough = refinedSeeThrough[pIdx];
      const replaceW = gWeight * seeThrough;
      if (replaceW < 0.015) continue;

      const idx = pIdx * 4;
      const r0 = carRgba[idx];
      const g0 = carRgba[idx + 1];
      const b0 = carRgba[idx + 2];
      const maxC = Math.max(r0, g0, b0);
      const minC = Math.min(r0, g0, b0);
      const lum = guideLum[pIdx];
      const sat = maxC > 4 ? (maxC - minC) / maxC : 0;

      const rearRatio = rearRatioArr[pIdx];
      const baseTint = frontTint * (1 - rearRatio) + rearTint * rearRatio;
      const tint = Math.min(0.94, baseTint + sunStripTint * (1 - rearRatio * 0.55));

      const tintBaseR = frontBaseR * (1 - rearRatio) + rearBaseR * rearRatio;
      const tintBaseG = frontBaseG * (1 - rearRatio) + rearBaseG * rearRatio;
      const tintBaseB = frontBaseB * (1 - rearRatio) + rearBaseB * rearRatio;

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
      // Preserve true new-background color cleanly (gentle 8% optical desaturation through tinted glass)
      const bgGray = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
      const cleanBgR = bgR * 0.91 + bgGray * 0.09;
      const cleanBgG = bgG * 0.92 + bgGray * 0.08;
      const cleanBgB = bgB * 0.91 + bgGray * 0.09;

      let glassR = cleanBgR * trans + tintBaseR * tint;
      let glassG = cleanBgG * trans + tintBaseG * tint;
      let glassB = cleanBgB * trans + tintBaseB * tint;

      // Preserve crisp natural specular white glare streaks on curved exterior glass (lum > 0.87, low sat)
      if (glareKeep > 0.02 && lum > 0.87 && sat < 0.12) {
        const glareStrength =
          smoothstep(0.87, 0.98, lum) * (1 - sat / 0.12) * 0.54 * glareKeep;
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
