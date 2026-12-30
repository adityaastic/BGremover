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

  const lowCut = Math.max(0.075, interiorMid - 0.03);
  const highCut = Math.min(0.24, interiorMid + 0.08);

  const n = carW * carH;
  const guideLum = new Float32Array(n);
  const rawSeeThrough = new Float32Array(n);
  const rearOpenSeed = new Float32Array(n);
  const rearDarkOccluder = new Float32Array(n);
  const maskWeightArr = new Float32Array(n);
  const rearRatioArr = new Float32Array(n);

  let minGlassY = carH;
  let maxGlassY = 0;
  let activeGlassPixels = 0;
  let hasRearPixels = false;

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
      const colorLeakBoost = sat > 0.13 && lum > 0.045 ? Math.min(0.22, (sat - 0.13) * 0.52) : 0;
      const warmRackBoost = r0 > b0 + 5 && lum > 0.045 ? Math.min(0.11, ((r0 - b0 - 5) / 255) * 0.85) : 0;
      const effLum = lum + colorLeakBoost + warmRackBoost;

      if (rearRatio > 0.5) {
        hasRearPixels = true;
        // Rear privacy glass is NEVER thresholded pixel-by-pixel against raw original RGB (which turns
        // faint garage trusses, yellow shop dots & ceiling fluorescent arcs into high-contrast blotches!).
        // Instead, track whether this neighborhood has a genuine bright cabin opening (like straight-rear
        // seeing out the front windshield: 0.16..0.72 non-specular lum), and smoothly silhouette solid
        // pitch-black headrests (< 0.042 lum) ONLY where a real bright cabin opening exists.
        if (lum >= 0.15 && lum <= 0.75) {
          rearOpenSeed[pIdx] = Math.min(1, (lum - 0.13) / 0.25);
        }
        rearDarkOccluder[pIdx] = 1 - smoothstep(0.022, 0.062, effLum);
        rawSeeThrough[pIdx] = 1;
      } else {
        rawSeeThrough[pIdx] = smoothstep(lowCut, highCut, effLum);
      }
    }
  }

  if (activeGlassPixels === 0) return;

  // Pass 1B: Bridge thin dark vertical garage clutter inside front glass (e.g., shelving bars or door mullions)
  // that are surrounded on BOTH left and right within ±1.6% of car width by bright see-through openings,
  // while leaving thick solid dark headrests, seats, pillars & steering wheel 100% untouched.
  const bridgeSpan = Math.max(6, Math.min(26, Math.round(carW * 0.016)));
  for (let y = minGlassY; y <= maxGlassY; y++) {
    const row = y * carW;
    for (let x = bridgeSpan; x < carW - bridgeSpan; x++) {
      const pIdx = row + x;
      if (maskWeightArr[pIdx] < 0.15 || rearRatioArr[pIdx] > 0.5) continue;
      if (rawSeeThrough[pIdx] >= 0.75) continue;
      // Never bridge pitch-black cabin interior (seats/headrests/mirror are < 0.055 lum)
      if (guideLum[pIdx] < 0.055) continue;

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

  // Pass 2: Edge-preserving Guided Filter on the front see-through matte (sharp headrests/mirror/steering wheel, silky glass!)
  const guideRad = Math.max(3, Math.min(6, Math.round(Math.max(carW, carH) / 280)));
  const refinedSeeThrough = guidedFilterFloat32(guideLum, rawSeeThrough, carW, carH, guideRad, 0.0025);

  // Pass 2B: For rear glass, compute neighborhood openness & clean guided headrest silhouette map
  let rearLocalOpen = null;
  let rearRefinedDark = null;
  if (hasRearPixels) {
    const rearPoolRad = Math.max(16, Math.min(54, Math.round(Math.max(carW, carH) * 0.036)));
    rearLocalOpen = boxBlurFloat32(rearOpenSeed, carW, carH, rearPoolRad);
    rearRefinedDark = guidedFilterFloat32(guideLum, rearDarkOccluder, carW, carH, guideRad, 0.004);
  }

  const glassSpanH = Math.max(1, maxGlassY - minGlassY);

  // Pass 3: Replace old garage pixels cleanly with aligned tinted NEW background + natural studio glass polish
  for (let y = minGlassY; y <= maxGlassY; y++) {
    const bgY = hasBgBuffer ? Math.max(0, Math.min(bgH - 1, Math.round(pasteTop + y))) : 0;
    const carRow = y * carW;
    const bgRow = bgY * bgW;
    const glassRelY = (y - minGlassY) / glassSpanH;
    // Natural subtle top-of-glass shade band near roofline
    const sunStripTint = glassRelY < 0.24 ? (1 - glassRelY / 0.24) * 0.075 : 0;

    for (let x = 0; x < carW; x++) {
      const pIdx = carRow + x;
      const gWeight = maskWeightArr[pIdx];
      if (gWeight < 0.04) continue;

      const idx = pIdx * 4;
      const r0 = carRgba[idx];
      const g0 = carRgba[idx + 1];
      const b0 = carRgba[idx + 2];
      const maxC = Math.max(r0, g0, b0);
      const minC = Math.min(r0, g0, b0);
      const lum = guideLum[pIdx];
      const sat = maxC > 4 ? (maxC - minC) / maxC : 0;
      const rearRatio = rearRatioArr[pIdx];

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

      const baseTint = frontTint * (1 - rearRatio) + rearTint * rearRatio;
      const tint = Math.min(0.94, baseTint + sunStripTint * (1 - rearRatio * 0.45));

      const tintBaseR = frontBaseR * (1 - rearRatio) + rearBaseR * rearRatio;
      const tintBaseG = frontBaseG * (1 - rearRatio) + rearBaseG * rearRatio;
      const tintBaseB = frontBaseB * (1 - rearRatio) + rearBaseB * rearRatio;

      const trans = 1 - tint;
      // Preserve true new-background color cleanly (gentle 8% optical desaturation through tinted glass)
      const bgGray = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
      const cleanBgR = bgR * 0.91 + bgGray * 0.09;
      const cleanBgG = bgG * 0.92 + bgGray * 0.08;
      const cleanBgB = bgB * 0.91 + bgGray * 0.09;

      let glassR = cleanBgR * trans + tintBaseR * tint;
      let glassG = cleanBgG * trans + tintBaseG * tint;
      let glassB = cleanBgB * trans + tintBaseB * tint;

      if (rearRatio > 0.5) {
        // REAR PRIVACY GLASS: 100% clean new-background replacement — zero garage trusses, zero yellow dots,
        // zero curved fluorescent ceiling tubes! Only genuine large dark interior headrests in open rear
        // windows (like straight-rear seeing out the windshield) darken cleanly into smooth neutral silhouettes.
        const openPresence = rearLocalOpen ? smoothstep(0.08, 0.20, rearLocalOpen[pIdx]) : 0;
        const darkSilhouette = rearRefinedDark ? smoothstep(0.25, 0.80, rearRefinedDark[pIdx]) : 0;
        const interiorShade = openPresence * darkSilhouette * 0.72;
        if (interiorShade > 0.005) {
          glassR = glassR * (1 - interiorShade) + 11 * interiorShade;
          glassG = glassG * (1 - interiorShade) + 12 * interiorShade;
          glassB = glassB * (1 - interiorShade) + 14 * interiorShade;
        }

        // Subtle studio vertical glass sheen (gives curved tempered glass depth with zero garage artifacts)
        const sheen = Math.max(0, (0.45 - Math.abs(glassRelY - 0.35)) * 10);
        glassR = Math.min(255, glassR + sheen);
        glassG = Math.min(255, glassG + sheen);
        glassB = Math.min(255, glassB + sheen * 1.05);

        const rw = gWeight;
        carRgba[idx] = Math.max(0, Math.min(255, Math.round(r0 * (1 - rw) + glassR * rw)));
        carRgba[idx + 1] = Math.max(0, Math.min(255, Math.round(g0 * (1 - rw) + glassG * rw)));
        carRgba[idx + 2] = Math.max(0, Math.min(255, Math.round(b0 * (1 - rw) + glassB * rw)));
        continue;
      }

      // FRONT GLASS (windshield + front side windows):
      // Crisp, smooth transition preserving headrests, steering wheel, mirror & roof headliner cleanly
      const seeThrough = smoothstep(0.10, 0.88, refinedSeeThrough[pIdx]);
      const replaceW = gWeight * seeThrough;
      if (replaceW < 0.015) continue;

      // Preserve crisp natural specular white glare streaks ONLY on truly bright exterior highlights
      if (glareKeep > 0.02 && lum > 0.91 && sat < 0.09) {
        const glareStrength =
          smoothstep(0.91, 0.99, lum) * (1 - sat / 0.09) * 0.44 * glareKeep;
        if (glareStrength > 0.005) {
          glassR = 255 - (255 - glassR) * (1 - glareStrength);
          glassG = 255 - (255 - glassG) * (1 - glareStrength);
          glassB = 255 - (255 - glassB) * (1 - glareStrength);
        }
      }

      // Desaturate surviving dark interior transition pixels so zero warm/colored garage fringe leaks at borders
      const origGray = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
      const desatW = replaceW > 0.04 && replaceW < 0.96 ? 0.65 : 0;
      const baseR = r0 * (1 - desatW) + origGray * desatW;
      const baseG = g0 * (1 - desatW) + origGray * desatW;
      const baseB = b0 * (1 - desatW) + origGray * desatW;

      carRgba[idx] = Math.max(0, Math.min(255, Math.round(baseR * (1 - replaceW) + glassR * replaceW)));
      carRgba[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG * (1 - replaceW) + glassG * replaceW)));
      carRgba[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB * (1 - replaceW) + glassB * replaceW)));
    }
  }
}
