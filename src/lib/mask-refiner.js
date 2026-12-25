/**
 * Advanced CPU-optimized Computer Vision Post-Processing & Matting Pipeline
 * - Low-contrast scene analyzer (white-on-white / dark-on-dark detection)
 * - Connected-component stray fragment cleanup (preserves thin near-subject parts)
 * - O(N) Fast Guided Filter alpha matting (snaps upsampled edges to full-res RGB boundaries)
 * - Multi-iteration foreground color decontamination (removes white/dark edge halos)
 * - Output mask validation & confidence scoring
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

  // Horizontal pass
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

  // Vertical pass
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

    let minX = gw, maxX = 0, minY = gh, maxY = 0;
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

  // Keep any substantial object (>= 1.2% of largest subject or >= 0.4% of frame)
  for (let i = 1; i < comps.length; i++) {
    const c = comps[i];
    if (c.area >= largestArea * 0.012 || c.area >= gn * 0.004) {
      keepSet.add(c.label);
      majorBoxes.push(c);
    }
  }

  // Also keep tiny components that sit close to any major subject (mirrors, antennas, spokes)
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
 * Edge-aware Fast Guided Filter alpha matting refinement.
 * Applied strictly inside the transition boundary band so interior white-on-white / dark-on-dark
 * regions remain completely intact while full-resolution edges snap crisply to RGB contours.
 */
export function guidedFilterEdgeMatting(rgbData, alpha, width, height, { radius = 5, eps = 0.002 } = {}) {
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

  // Build narrow boundary band mask: pixels whose local alpha mean is between 0.02 and 0.98
  const out = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) {
    const mp = meanP[i];
    if (mp <= 0.015 || mp >= 0.985) {
      out[i] = alpha[i];
      continue;
    }
    let q = meanA[i] * I[i] + meanB[i];
    if (q < 0) q = 0;
    if (q > 1) q = 1;
    // Blend 70% guided matte + 30% neural matte inside transition band for stability + crispness
    const blended = 0.7 * q + 0.3 * p[i];
    out[i] = Math.round(blended * 255);
  }
  return out;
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

  // Seed confident foreground pixels
  for (let i = 0; i < n; i++) {
    if (alpha[i] >= 242) {
      fr[i] = rgbData[i * 3];
      fg[i] = rgbData[i * 3 + 1];
      fb[i] = rgbData[i * 3 + 2];
      conf[i] = 1.0;
    }
  }

  // Iteratively propagate clean interior RGB outward across boundary pixels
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
        // Only need foreground color estimate on boundary/fringe pixels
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

  // Construct final RGBA buffer with clean edges and untouched opaque subject colors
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
      // Smoothly replace background-contaminated edge color with nearby clean foreground RGB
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
 * Validates the generated foreground alpha mask and detects degenerate segmentations.
 */
export function validateForegroundMask(alpha, width, height) {
  const n = width * height;
  let fgPixels = 0;
  let softPixels = 0;
  let transparentPixels = 0;

  for (let i = 0; i < n; i++) {
    const a = alpha[i];
    if (a >= 128) fgPixels++;
    if (a < 25) transparentPixels++;
    if (a >= 25 && a <= 230) softPixels++;
  }

  const foregroundRatio = Math.round((fgPixels / Math.max(1, n)) * 1000) / 10;
  const transparentRatio = Math.round((transparentPixels / Math.max(1, n)) * 1000) / 10;
  const edgeSoftRatio = Math.round((softPixels / Math.max(1, n)) * 1000) / 10;

  let warning = '';
  let lowConfidence = false;
  if (foregroundRatio < 1.2) {
    lowConfidence = true;
    warning =
      'Subject detection had very low coverage (<1.2%). Use the optional Refine Mask brush to restore missed areas.';
  } else if (foregroundRatio > 96.5) {
    lowConfidence = true;
    warning =
      'Almost the entire frame was detected as foreground (>96.5%). Use the optional Refine Mask brush to erase remaining background.';
  }

  return {
    foregroundRatio,
    transparentRatio,
    edgeSoftRatio,
    lowConfidence,
    warning,
  };
}
