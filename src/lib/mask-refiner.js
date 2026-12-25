/**
 * Three-Layer Local Computer Vision Refinement & Adaptive Alpha Matting Module
 *
 * Implements:
 * - Scene contrast analysis (white-on-white / dark-on-dark detection)
 * - Mask Quality Check & Adaptive Edge Complexity Classifier
 * - Connected-component stray fragment cleanup (preserves thin mirrors, antennas, spokes)
 * - Layer 2A: Hard-Edge Segmentation Workflow (crisp narrow-band refinement for cars & bikes)
 * - Layer 2B: Full 3-Channel RGB Color Guided Trimap Alpha Matting (for glass, hair, fur, spokes, soft edges)
 * - Multi-iteration Foreground Color Decontamination (anti-halo spill removal)
 */

export function analyzeImageContrast(rgbData, width, height) {
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 40000)));
  let borderSum = 0;
  let borderCount = 0;
  let centerSum = 0;
  let centerCount = 0;
  let lumSqSum = 0;
  let totalSum = 0;
  let totalCount = 0;

  const bx = Math.max(4, Math.floor(width * 0.08));
  const by = Math.max(4, Math.floor(height * 0.08));
  const cx0 = Math.floor(width * 0.25);
  const cx1 = Math.floor(width * 0.75);
  const cy0 = Math.floor(height * 0.25);
  const cy1 = Math.floor(height * 0.75);

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const idx = (y * width + x) * 3;
      const lum = (0.299 * rgbData[idx] + 0.587 * rgbData[idx + 1] + 0.114 * rgbData[idx + 2]) / 255;
      totalSum += lum;
      lumSqSum += lum * lum;
      totalCount++;

      if (x < bx || x >= width - bx || y < by || y >= height - by) {
        borderSum += lum;
        borderCount++;
      } else if (x >= cx0 && x <= cx1 && y >= cy0 && y <= cy1) {
        centerSum += lum;
        centerCount++;
      }
    }
  }

  const meanLum = totalSum / Math.max(1, totalCount);
  const variance = Math.max(0, lumSqSum / Math.max(1, totalCount) - meanLum * meanLum);
  const stdDev = Math.sqrt(variance);
  const borderLum = borderSum / Math.max(1, borderCount);
  const centerLum = centerSum / Math.max(1, centerCount);
  const borderCenterDiff = Math.abs(borderLum - centerLum);

  const isWhiteOnWhite = borderLum > 0.78 && centerLum > 0.62 && borderCenterDiff < 0.22;
  const isDarkOnDark = borderLum < 0.22 && centerLum < 0.30 && borderCenterDiff < 0.16;
  const isLowContrast = isWhiteOnWhite || isDarkOnDark || stdDev < 0.15;

  return {
    meanLum: Number(meanLum.toFixed(3)),
    stdDev: Number(stdDev.toFixed(3)),
    borderLum: Number(borderLum.toFixed(3)),
    centerLum: Number(centerLum.toFixed(3)),
    isWhiteOnWhite,
    isDarkOnDark,
    isLowContrast,
  };
}

// Fast separable O(N) box filter on Float32Array
function boxFilter(src, width, height, radius) {
  const tmp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);
  const diam = 2 * radius + 1;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    let sum = 0;
    for (let dx = -radius; dx <= radius; dx++) {
      const cx = dx < 0 ? 0 : dx >= width ? width - 1 : dx;
      sum += src[rowOff + cx];
    }
    tmp[rowOff] = sum / diam;
    for (let x = 1; x < width; x++) {
      const addX = x + radius < width ? x + radius : width - 1;
      const subX = x - radius - 1 >= 0 ? x - radius - 1 : 0;
      sum += src[rowOff + addX] - src[rowOff + subX];
      tmp[rowOff + x] = sum / diam;
    }
  }

  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      const cy = dy < 0 ? 0 : dy >= height ? height - 1 : dy;
      sum += tmp[cy * width + x];
    }
    dst[x] = sum / diam;
    for (let y = 1; y < height; y++) {
      const addY = y + radius < height ? y + radius : height - 1;
      const subY = y - radius - 1 >= 0 ? y - radius - 1 : 0;
      sum += tmp[addY * width + x] - tmp[subY * width + x];
      dst[y * width + x] = sum / diam;
    }
  }

  return dst;
}

/**
 * Mask Quality Check & Adaptive Layer 2 Classifier:
 * Evaluates Layer 1 segmentation quality and decides whether to run:
 * - 'hard-edge-refinement' (crisp segmentation-based edge workflow for solid cars/bikes)
 * - 'alpha-matting' (3-channel RGB trimap alpha matting for glass, hair, fur, spokes, soft boundaries)
 */
export function assessMaskQualityAndMattingNeed(alpha, width, height, { contrast = null } = {}) {
  const n = width * height;
  let fgPixels = 0;
  let softPixels = 0;
  let transparentPixels = 0;
  let perimeterTransitions = 0;

  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const a = alpha[idx];
      if (a >= 128) {
        fgPixels++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (a < 25) transparentPixels++;
      if (a >= 25 && a <= 230) softPixels++;

      if (x > 0 && Math.abs(a - alpha[idx - 1]) >= 36) perimeterTransitions++;
      if (y > 0 && Math.abs(a - alpha[idx - width]) >= 36) perimeterTransitions++;
    }
  }

  // Measure semi-transparent ratio specifically inside the subject bounding box (detects glass/spokes)
  let bboxSoft = 0;
  let bboxArea = 1;
  if (maxX > minX && maxY > minY) {
    bboxArea = (maxX - minX + 1) * (maxY - minY + 1);
    const step = Math.max(1, Math.floor(Math.sqrt(bboxArea / 60000)));
    let sampled = 0;
    for (let y = minY; y <= maxY; y += step) {
      const row = y * width;
      for (let x = minX; x <= maxX; x += step) {
        sampled++;
        const a = alpha[row + x];
        if (a >= 30 && a <= 220) bboxSoft++;
      }
    }
    bboxArea = Math.max(1, sampled);
  }

  const foregroundRatio = Math.round((fgPixels / Math.max(1, n)) * 1000) / 10;
  const transparentRatio = Math.round((transparentPixels / Math.max(1, n)) * 1000) / 10;
  const edgeSoftRatio = Math.round((softPixels / Math.max(1, n)) * 1000) / 10;
  const interiorTranslucencyRatio = Math.round((bboxSoft / bboxArea) * 1000) / 10;

  // Dimensionless isoperimetric complexity: ~4 for a smooth square/car, >8 for spokes/hair/fur
  const perimeterComplexity =
    fgPixels > 100
      ? Math.round((perimeterTransitions / Math.sqrt(fgPixels)) * 100) / 100
      : 0;

  // Adaptive routing decision calibrated from empirical mask profiles:
  // Smooth solid cars measure perimeterComplexity ~11-14 (use crisp hard-edge workflow);
  // Glass, thin mirrors/spokes, hair/fur, and uncertain low-contrast edges measure >=15.5 or soft >=1.8%.
  let recommendedMode = 'hard-edge-refinement';
  let routingReason = 'Clean hard-edged vehicle silhouette detected; using crisp segmentation edge workflow.';

  if (edgeSoftRatio >= 1.8) {
    recommendedMode = 'alpha-matting';
    routingReason = `High soft/semi-transparent boundary ratio (${edgeSoftRatio}%); applying 3-channel RGB trimap alpha matting.`;
  } else if (interiorTranslucencyRatio >= 5.0) {
    recommendedMode = 'alpha-matting';
    routingReason = `Translucent or fine interior structures detected (${interiorTranslucencyRatio}% soft bbox); applying RGB trimap alpha matting.`;
  } else if (perimeterComplexity >= 15.5) {
    recommendedMode = 'alpha-matting';
    routingReason = `High boundary complexity (${perimeterComplexity}, e.g. spokes/mirrors/glass/hair); applying RGB trimap alpha matting.`;
  } else if (contrast?.isLowContrast && edgeSoftRatio >= 1.5) {
    recommendedMode = 'alpha-matting';
    routingReason = `Low-contrast scene with uncertain edges (${edgeSoftRatio}%); applying RGB trimap alpha matting.`;
  }

  let warning = '';
  let lowConfidence = false;
  let confidenceScore = 94;

  if (foregroundRatio < 1.2) {
    lowConfidence = true;
    confidenceScore = 25;
    warning =
      'Subject detection had very low coverage (<1.2%). Use Manual Mask Correction to restore missed areas.';
  } else if (foregroundRatio > 96.5) {
    lowConfidence = true;
    confidenceScore = 30;
    warning =
      'Almost the entire frame was detected as foreground (>96.5%). Use Manual Mask Correction to erase background.';
  } else {
    if (edgeSoftRatio > 8) confidenceScore -= 18;
    else if (edgeSoftRatio > 4) confidenceScore -= 8;
    if (contrast?.isLowContrast) confidenceScore -= 4;
    confidenceScore = Math.max(40, Math.min(99, confidenceScore));
  }

  return {
    foregroundRatio,
    transparentRatio,
    edgeSoftRatio,
    interiorTranslucencyRatio,
    perimeterComplexity,
    confidenceScore,
    lowConfidence,
    warning,
    recommendedMode,
    routingReason,
  };
}

/**
 * Connected-component cleanup: eliminates stray disconnected background islands far from the
 * primary subject(s), while keeping thin mirrors/antennas/spokes near the subject intact.
 */
export function removeSmallFragments(alpha, width, height) {
  const maxDim = 384;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const gw = Math.max(32, Math.round(width * scale));
  const gh = Math.max(32, Math.round(height * scale));
  const gn = gw * gh;

  const bin = new Uint8Array(gn);
  for (let gy = 0; gy < gh; gy++) {
    const sy = Math.min(height - 1, Math.floor((gy / gh) * height));
    for (let gx = 0; gx < gw; gx++) {
      const sx = Math.min(width - 1, Math.floor((gx / gw) * width));
      if (alpha[sy * width + sx] >= 96) bin[gy * gw + gx] = 1;
    }
  }

  const labels = new Int32Array(gn);
  const queue = new Int32Array(gn);
  const comps = [];
  let nextLabel = 1;

  for (let i = 0; i < gn; i++) {
    if (bin[i] !== 1 || labels[i] !== 0) continue;
    const label = nextLabel++;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    labels[i] = label;

    let minX = gw;
    let maxX = 0;
    let minY = gh;
    let maxY = 0;
    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % gw;
      const cy = (cur - cx) / gw;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      if (cx > 0 && bin[cur - 1] === 1 && labels[cur - 1] === 0) {
        labels[cur - 1] = label;
        queue[tail++] = cur - 1;
      }
      if (cx + 1 < gw && bin[cur + 1] === 1 && labels[cur + 1] === 0) {
        labels[cur + 1] = label;
        queue[tail++] = cur + 1;
      }
      if (cy > 0 && bin[cur - gw] === 1 && labels[cur - gw] === 0) {
        labels[cur - gw] = label;
        queue[tail++] = cur - gw;
      }
      if (cy + 1 < gh && bin[cur + gw] === 1 && labels[cur + gw] === 0) {
        labels[cur + gw] = label;
        queue[tail++] = cur + gw;
      }
    }

    comps.push({ label, area: tail, minX, maxX, minY, maxY });
  }

  if (comps.length <= 1) return alpha;

  comps.sort((a, b) => b.area - a.area);
  const largestArea = comps[0].area;
  const keepSet = new Set([comps[0].label]);
  const majorBoxes = [comps[0]];

  for (let i = 1; i < comps.length; i++) {
    const c = comps[i];
    if (c.area >= largestArea * 0.012 || c.area >= gn * 0.004) {
      keepSet.add(c.label);
      majorBoxes.push(c);
    }
  }

  // Keep thin components close to any major subject (mirrors, antennas, spokes, logos)
  const pad = Math.max(10, Math.round(gw * 0.045));
  for (const c of comps) {
    if (keepSet.has(c.label)) continue;
    for (const mb of majorBoxes) {
      if (
        c.maxX >= mb.minX - pad &&
        c.minX <= mb.maxX + pad &&
        c.maxY >= mb.minY - pad &&
        c.minY <= mb.maxY + pad
      ) {
        keepSet.add(c.label);
        break;
      }
    }
  }

  if (keepSet.size === comps.length) return alpha;

  const out = new Uint8ClampedArray(alpha);
  for (let y = 0; y < height; y++) {
    const gy = Math.min(gh - 1, Math.floor((y / height) * gh));
    for (let x = 0; x < width; x++) {
      const gx = Math.min(gw - 1, Math.floor((x / width) * gw));
      const lbl = labels[gy * gw + gx];
      if (lbl > 0 && !keepSet.has(lbl)) {
        out[y * width + x] = 0;
      }
    }
  }
  return out;
}

/**
 * Layer 2A: Hard-Edge Segmentation Workflow (for crisp cars, motorcycles, solid products).
 * Uses narrow-radius luminance-guided boundary snapping strictly along a tight 2-3px edge band
 * with micro-noise cleanup — preserves sharp vehicle panels, mirrors, tires & headlights without
 * excessive smoothing or blurring.
 */
export function refineHardEdgeMask(rgbData, alpha, width, height, { radius = 3, eps = 0.0015 } = {}) {
  const n = width * height;
  const I = new Float32Array(n);
  const p = new Float32Array(n);
  const II = new Float32Array(n);
  const Ip = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const lum = (0.299 * rgbData[i * 3] + 0.587 * rgbData[i * 3 + 1] + 0.114 * rgbData[i * 3 + 2]) / 255;
    const a = alpha[i] / 255;
    I[i] = lum;
    p[i] = a;
    II[i] = lum * lum;
    Ip[i] = lum * a;
  }

  const meanI = boxFilter(I, width, height, radius);
  const meanP = boxFilter(p, width, height, radius);
  const meanII = boxFilter(II, width, height, radius);
  const meanIp = boxFilter(Ip, width, height, radius);

  const aCoef = new Float32Array(n);
  const bCoef = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const varI = Math.max(0, meanII[i] - meanI[i] * meanI[i]);
    const covIp = meanIp[i] - meanI[i] * meanP[i];
    aCoef[i] = covIp / (varI + eps);
    bCoef[i] = meanP[i] - aCoef[i] * meanI[i];
  }

  const meanA = boxFilter(aCoef, width, height, radius);
  const meanB = boxFilter(bCoef, width, height, radius);

  const out = new Uint8ClampedArray(n);
  let bandPixels = 0;

  for (let i = 0; i < n; i++) {
    const mp = meanP[i];
    if (mp <= 0.03 || mp >= 0.97) {
      const a = alpha[i];
      out[i] = a <= 6 ? 0 : a >= 249 ? 255 : a;
      continue;
    }
    bandPixels++;
    let q = meanA[i] * I[i] + meanB[i];
    if (q < 0) q = 0;
    if (q > 1) q = 1;
    // Conservative blend preserves neural boundary while snapping upsampling stair-steps to crisp RGB edge
    let blended = 0.55 * q + 0.45 * p[i];
    if (blended < 0.03) blended = 0;
    else if (blended > 0.97) blended = 1;
    out[i] = Math.round(blended * 255);
  }

  return {
    alpha: out,
    unknownBandRatio: Math.round((bandPixels / Math.max(1, n)) * 1000) / 10,
  };
}

/**
 * Layer 2B: Adaptive 3-Channel Color Guided Trimap Alpha Matting (He et al. Color Guided Filter).
 *
 * Automatically constructs a Trimap (Definite FG / Definite BG / Unknown Band) from Layer 1
 * segmentation, then solves the exact 3x3 local RGB covariance linear matting equation inside
 * the Unknown Band. Resolves true RGB color boundaries (not just brightness) for glass,
 * semi-transparent edges, hair, fur, thin mirrors, and spokes while locking solid interiors intact.
 */
export function trimapColorAlphaMatting(rgbData, alpha, width, height, { radius = 6, eps = 0.002 } = {}) {
  const n = width * height;
  const r = new Float32Array(n);
  const g = new Float32Array(n);
  const b = new Float32Array(n);
  const p = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const s = i * 3;
    r[i] = rgbData[s] / 255;
    g[i] = rgbData[s + 1] / 255;
    b[i] = rgbData[s + 2] / 255;
    p[i] = alpha[i] / 255;
  }

  const meanR = boxFilter(r, width, height, radius);
  const meanG = boxFilter(g, width, height, radius);
  const meanB = boxFilter(b, width, height, radius);
  const meanP = boxFilter(p, width, height, radius);

  // Build automatic trimap envelope using local alpha support
  const rr = new Float32Array(n);
  const rg = new Float32Array(n);
  const rb = new Float32Array(n);
  const gg = new Float32Array(n);
  const gb = new Float32Array(n);
  const bb = new Float32Array(n);
  const rp = new Float32Array(n);
  const gp = new Float32Array(n);
  const bp = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const rv = r[i];
    const gv = g[i];
    const bv = b[i];
    const pv = p[i];
    rr[i] = rv * rv;
    rg[i] = rv * gv;
    rb[i] = rv * bv;
    gg[i] = gv * gv;
    gb[i] = gv * bv;
    bb[i] = bv * bv;
    rp[i] = rv * pv;
    gp[i] = gv * pv;
    bp[i] = bv * pv;
  }

  const meanRR = boxFilter(rr, width, height, radius);
  const meanRG = boxFilter(rg, width, height, radius);
  const meanRB = boxFilter(rb, width, height, radius);
  const meanGG = boxFilter(gg, width, height, radius);
  const meanGB = boxFilter(gb, width, height, radius);
  const meanBB = boxFilter(bb, width, height, radius);
  const meanRP = boxFilter(rp, width, height, radius);
  const meanGP = boxFilter(gp, width, height, radius);
  const meanBP = boxFilter(bp, width, height, radius);

  const aR = new Float32Array(n);
  const aG = new Float32Array(n);
  const aB = new Float32Array(n);
  const bCoef = new Float32Array(n);

  // Exact symmetric 3x3 covariance inversion: (Sigma + eps*I)^-1 * cov(I, p)
  for (let i = 0; i < n; i++) {
    const mr = meanR[i];
    const mg = meanG[i];
    const mb = meanB[i];
    const mp = meanP[i];

    const vRR = meanRR[i] - mr * mr + eps;
    const vRG = meanRG[i] - mr * mg;
    const vRB = meanRB[i] - mr * mb;
    const vGG = meanGG[i] - mg * mg + eps;
    const vGB = meanGB[i] - mg * mb;
    const vBB = meanBB[i] - mb * mb + eps;

    const cR = meanRP[i] - mr * mp;
    const cG = meanGP[i] - mg * mp;
    const cB = meanBP[i] - mb * mp;

    // Cofactors of symmetric 3x3 matrix
    const inv00 = vGG * vBB - vGB * vGB;
    const inv01 = vGB * vRB - vRG * vBB;
    const inv02 = vRG * vGB - vGG * vRB;
    const inv11 = vRR * vBB - vRB * vRB;
    const inv12 = vRB * vRG - vRR * vGB;
    const inv22 = vRR * vGG - vRG * vRG;

    const det = vRR * inv00 + vRG * inv01 + vRB * inv02;
    if (det > 1e-12) {
      const invDet = 1 / det;
      const ar = (inv00 * cR + inv01 * cG + inv02 * cB) * invDet;
      const ag = (inv01 * cR + inv11 * cG + inv12 * cB) * invDet;
      const ab = (inv02 * cR + inv12 * cG + inv22 * cB) * invDet;
      aR[i] = ar;
      aG[i] = ag;
      aB[i] = ab;
      bCoef[i] = mp - (ar * mr + ag * mg + ab * mb);
    } else {
      bCoef[i] = mp;
    }
  }

  const meanAR = boxFilter(aR, width, height, radius);
  const meanAG = boxFilter(aG, width, height, radius);
  const meanAB = boxFilter(aB, width, height, radius);
  const meanBCoef = boxFilter(bCoef, width, height, radius);

  const out = new Uint8ClampedArray(n);
  let unknownPixels = 0;

  for (let i = 0; i < n; i++) {
    const mp = meanP[i];
    const origA = alpha[i];

    // Trimap Definite Background & Definite Foreground stay locked solid
    if ((mp <= 0.012 && origA <= 10) || (mp >= 0.988 && origA >= 244)) {
      out[i] = origA <= 5 ? 0 : origA >= 250 ? 255 : origA;
      continue;
    }

    unknownPixels++;
    let q = meanAR[i] * r[i] + meanAG[i] * g[i] + meanAB[i] * b[i] + meanBCoef[i];
    if (q < 0) q = 0;
    if (q > 1) q = 1;

    // 72% 3-channel RGB color matte + 28% neural alpha preserves translucent glass/hair & stabilizes white-on-white
    const blended = 0.72 * q + 0.28 * p[i];
    out[i] = Math.round(blended * 255);
  }

  return {
    alpha: out,
    unknownBandRatio: Math.round((unknownPixels / Math.max(1, n)) * 1000) / 10,
  };
}

// Backwards-compatible export for scripts/benchmark-ai.mjs
export function guidedFilterEdgeMatting(rgbData, alpha, width, height, opts = {}) {
  return trimapColorAlphaMatting(rgbData, alpha, width, height, opts).alpha;
}

/**
 * Foreground Color Decontamination (Anti-Halo / Spill Suppression):
 * Removes white/dark background color bleed on semi-transparent boundary pixels
 * by diffusing clean opaque interior foreground colors outward into the transition fringe.
 * Preserves 100% original colors inside the opaque subject.
 */
export function decontaminateEdges(rgbData, alpha, width, height, iterations = 5) {
  const n = width * height;
  const fr = new Float32Array(n);
  const fg = new Float32Array(n);
  const fb = new Float32Array(n);
  const conf = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    if (alpha[i] >= 242) {
      fr[i] = rgbData[i * 3];
      fg[i] = rgbData[i * 3 + 1];
      fb[i] = rgbData[i * 3 + 2];
      conf[i] = 1.0;
    }
  }

  const nextR = new Float32Array(n);
  const nextG = new Float32Array(n);
  const nextB = new Float32Array(n);
  const nextC = new Float32Array(n);

  for (let iter = 0; iter < iterations; iter++) {
    nextR.set(fr);
    nextG.set(fg);
    nextB.set(fb);
    nextC.set(conf);

    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x;
        if (conf[idx] >= 0.99 || alpha[idx] < 6) continue;

        const c1 = conf[idx - 1];
        const c2 = conf[idx + 1];
        const c3 = conf[idx - width];
        const c4 = conf[idx + width];
        const wSum = c1 + c2 + c3 + c4;
        if (wSum > 0.01) {
          nextR[idx] = (fr[idx - 1] * c1 + fr[idx + 1] * c2 + fr[idx - width] * c3 + fr[idx + width] * c4) / wSum;
          nextG[idx] = (fg[idx - 1] * c1 + fg[idx + 1] * c2 + fg[idx - width] * c3 + fg[idx + width] * c4) / wSum;
          nextB[idx] = (fb[idx - 1] * c1 + fb[idx + 1] * c2 + fb[idx - width] * c3 + fb[idx + width] * c4) / wSum;
          nextC[idx] = Math.min(0.95, wSum / 4 + 0.15);
        }
      }
    }

    fr.set(nextR);
    fg.set(nextG);
    fb.set(nextB);
    conf.set(nextC);
  }

  const rgba = Buffer.allocUnsafe(n * 4);
  for (let i = 0; i < n; i++) {
    const a = alpha[i];
    const dst = i * 4;
    const src = i * 3;
    if (a >= 242 || a <= 5 || conf[i] < 0.05) {
      rgba[dst] = rgbData[src];
      rgba[dst + 1] = rgbData[src + 1];
      rgba[dst + 2] = rgbData[src + 2];
      rgba[dst + 3] = a <= 4 ? 0 : a;
    } else {
      const t = Math.pow(1 - a / 255, 0.85) * Math.min(1, conf[i]);
      rgba[dst] = Math.round(rgbData[src] * (1 - t) + fr[i] * t);
      rgba[dst + 1] = Math.round(rgbData[src + 1] * (1 - t) + fg[i] * t);
      rgba[dst + 2] = Math.round(rgbData[src + 2] * (1 - t) + fb[i] * t);
      rgba[dst + 3] = a;
    }
  }
  return rgba;
}

/**
 * Final output validation (also backwards-compatible with existing scripts).
 */
export function validateForegroundMask(alpha, width, height) {
  const q = assessMaskQualityAndMattingNeed(alpha, width, height);
  return {
    foregroundRatio: q.foregroundRatio,
    transparentRatio: q.transparentRatio,
    edgeSoftRatio: q.edgeSoftRatio,
    interiorTranslucencyRatio: q.interiorTranslucencyRatio,
    perimeterComplexity: q.perimeterComplexity,
    confidenceScore: q.confidenceScore,
    lowConfidence: q.lowConfidence,
    warning: q.warning,
  };
}
