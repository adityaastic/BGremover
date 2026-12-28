/**
 * Shared Vehicle Ground-Plane Geometry & Perspective Contact Analyzer
 * Works identically in Node.js (sharp RGBA buffers) and Browser (Canvas ImageData).
 *
 * Extracts:
 *  - Exact bounding box (minX, maxX, minY, maxY)
 *  - Smoothed per-column lowest opaque pixel bottomY[x]
 *  - Lower Convex Hull hugging the true 3D perspective tire contact points
 *  - Smooth perspective ground-plane curve groundY[x] across the full vehicle span
 *  - Individual tire contact spans (startX, endX, cx, contactY, width)
 */

function medianOf(arr) {
  const sorted = arr.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export function analyzeVehicleGroundGeometry(rgbaData, width, height, alphaThreshold = 64) {
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  const rawBottomY = new Int32Array(width);
  rawBottomY.fill(-1);

  for (let x = 0; x < width; x++) {
    let colTop = -1;
    let colBot = -1;
    for (let y = 0; y < height; y++) {
      if (rgbaData[(y * width + x) * 4 + 3] >= alphaThreshold) {
        colTop = y;
        break;
      }
    }
    if (colTop === -1) continue;

    for (let y = height - 1; y >= colTop; y--) {
      if (rgbaData[(y * width + x) * 4 + 3] >= alphaThreshold) {
        colBot = y;
        break;
      }
    }

    if (colBot !== -1) {
      rawBottomY[x] = colBot;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (colTop < minY) minY = colTop;
      if (colBot > maxY) maxY = colBot;
    }
  }

  if (maxX <= minX || maxY <= minY) {
    const fallbackGround = new Float32Array(width);
    fallbackGround.fill(height - 1);
    return {
      minX: 0,
      maxX: Math.max(0, width - 1),
      minY: 0,
      maxY: Math.max(0, height - 1),
      width,
      height,
      vehW: width,
      vehH: height,
      contactMinX: 0,
      contactMaxX: Math.max(0, width - 1),
      bottomY: rawBottomY,
      groundY: fallbackGround,
      hullPoints: [],
      tireContacts: [],
    };
  }

  const vehW = maxX - minX + 1;
  const vehH = maxY - minY + 1;

  // 1. Median-smooth bottomY[x] to reject 1-2px stray cutout fringe noise
  const bottomY = new Int32Array(width);
  bottomY.fill(-1);
  const win = Math.max(2, Math.min(5, Math.round(vehW / 160)));
  for (let x = minX; x <= maxX; x++) {
    const vals = [];
    for (let dx = -win; dx <= win; dx++) {
      const xx = x + dx;
      if (xx >= minX && xx <= maxX && rawBottomY[xx] !== -1) {
        vals.push(rawBottomY[xx]);
      }
    }
    if (vals.length > 0) bottomY[x] = medianOf(vals);
  }

  // 2. Build Lower Convex Hull (in screen Y-down coords, keep maximal-Y envelope)
  // Sample points every 2px for speed & smoothness
  const step = Math.max(1, Math.floor(vehW / 400));
  const pts = [];
  for (let x = minX; x <= maxX; x += step) {
    if (bottomY[x] !== -1) pts.push({ x, y: bottomY[x] });
  }
  if (bottomY[maxX] !== -1 && (pts.length === 0 || pts[pts.length - 1].x !== maxX)) {
    pts.push({ x: maxX, y: bottomY[maxX] });
  }

  const hull = [];
  for (const p of pts) {
    while (hull.length >= 2) {
      const a = hull[hull.length - 2];
      const b = hull[hull.length - 1];
      // Pop b if b lies above or on the chord a -> p (in Y-down coords, cross >= 0 means b is above chord)
      const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
      if (cross >= 0) {
        hull.pop();
      } else {
        break;
      }
    }
    hull.push(p);
  }

  // 3. Separate true tire-to-floor ground segments from vertical/steep bumper & tire sidewall curves at extreme ends.
  // Wide-angle 3/4 dealership photos routinely have a true front-to-rear tire floor slope up to ~0.65 (33 deg)
  // and a vertical rise up to ~38% of vehH — NEVER trim those! Only trim steep vertical bumper/fender edges (slope > 0.78).
  let leftIdx = 0;
  let rightIdx = Math.max(0, hull.length - 1);

  while (leftIdx < rightIdx) {
    const a = hull[leftIdx];
    const b = hull[leftIdx + 1];
    const dx = Math.max(1, b.x - a.x);
    const slope = (b.y - a.y) / dx; // positive = stepping down from left edge toward front tire
    const distFromLowest = maxY - a.y;
    const isShortEndCap = dx < vehW * 0.16;
    if (slope > 0.78 || (isShortEndCap && slope > 0.55 && distFromLowest > vehH * 0.18)) {
      leftIdx++;
    } else {
      break;
    }
  }

  while (rightIdx > leftIdx) {
    const a = hull[rightIdx - 1];
    const b = hull[rightIdx];
    const dx = Math.max(1, b.x - a.x);
    const slope = (a.y - b.y) / dx; // positive = stepping up from tire toward right bumper/fender
    const distFromLowest = maxY - b.y;
    const isShortEndCap = dx < vehW * 0.16;
    if (slope > 0.78 || (isShortEndCap && slope > 0.55 && distFromLowest > vehH * 0.18)) {
      rightIdx--;
    } else {
      break;
    }
  }

  const groundHull = hull.slice(leftIdx, rightIdx + 1);
  const contactMinX = groundHull.length ? groundHull[0].x : minX;
  const contactMaxX = groundHull.length ? groundHull[groundHull.length - 1].x : maxX;

  // 4. Interpolate continuous perspective ground plane groundY[x] across [minX..maxX]
  // Within [contactMinX..contactMaxX], follow the piecewise-linear groundHull (exact 3D perspective line between tires).
  // Outside (under extreme left/right nose/tail overhangs), follow the adjacent ground slope gently.
  const groundY = new Float32Array(width);
  groundY.fill(maxY);

  if (groundHull.length === 1) {
    groundY.fill(groundHull[0].y);
  } else if (groundHull.length >= 2) {
    const first = groundHull[0];
    const second = groundHull[1];
    const rawLeftSlope = (second.y - first.y) / Math.max(1, second.x - first.x);
    const leftSlope = Math.max(-0.45, Math.min(0.45, rawLeftSlope * 0.72));

    const prevLast = groundHull[groundHull.length - 2];
    const last = groundHull[groundHull.length - 1];
    const rawRightSlope = (last.y - prevLast.y) / Math.max(1, last.x - prevLast.x);
    const rightSlope = Math.max(-0.45, Math.min(0.45, rawRightSlope * 0.72));

    let seg = 0;
    for (let x = 0; x < width; x++) {
      if (x <= first.x) {
        const y = first.y - (first.x - x) * leftSlope;
        groundY[x] = Math.max(minY, Math.min(height - 1, y));
      } else if (x >= last.x) {
        const y = last.y + (x - last.x) * rightSlope;
        groundY[x] = Math.max(minY, Math.min(height - 1, y));
      } else {
        while (seg < groundHull.length - 2 && x > groundHull[seg + 1].x) {
          seg++;
        }
        const a = groundHull[seg];
        const b = groundHull[seg + 1];
        const t = (x - a.x) / Math.max(1, b.x - a.x);
        groundY[x] = a.y + (b.y - a.y) * t;
      }
    }
  }

  // 5. Detect actual tire contact clusters: contiguous runs where bottomY[x] hugs groundY[x] within ~2.2% of vehH
  const contactTol = Math.max(3, Math.round(vehH * 0.022));
  const tireContacts = [];
  let inRun = false;
  let runStart = 0;

  for (let x = contactMinX; x <= contactMaxX; x++) {
    const touching = bottomY[x] !== -1 && Math.abs(bottomY[x] - groundY[x]) <= contactTol;
    if (touching && !inRun) {
      inRun = true;
      runStart = x;
    } else if (!touching && inRun) {
      inRun = false;
      const runW = x - runStart;
      if (runW >= Math.max(4, Math.round(vehW * 0.025))) {
        const cx = Math.round((runStart + x - 1) / 2);
        tireContacts.push({
          startX: runStart,
          endX: x - 1,
          cx,
          w: runW,
          contactY: groundY[cx],
        });
      }
    }
  }
  if (inRun) {
    const runW = contactMaxX - runStart + 1;
    if (runW >= Math.max(4, Math.round(vehW * 0.025))) {
      const cx = Math.round((runStart + contactMaxX) / 2);
      tireContacts.push({
        startX: runStart,
        endX: contactMaxX,
        cx,
        w: runW,
        contactY: groundY[cx],
      });
    }
  }

  // Merge tiny gaps (< 2% of vehW) between split tire tread segments
  const mergedTires = [];
  const mergeGap = Math.max(4, Math.round(vehW * 0.02));
  for (const tc of tireContacts) {
    const prev = mergedTires[mergedTires.length - 1];
    if (prev && tc.startX - prev.endX <= mergeGap) {
      prev.endX = tc.endX;
      prev.w = prev.endX - prev.startX + 1;
      prev.cx = Math.round((prev.startX + prev.endX) / 2);
      prev.contactY = groundY[prev.cx];
    } else {
      mergedTires.push({ ...tc });
    }
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    width,
    height,
    vehW,
    vehH,
    contactMinX,
    contactMaxX,
    bottomY,
    groundY,
    hullPoints: groundHull,
    tireContacts: mergedTires,
  };
}

/**
 * Extracts the exact lower-body paint & light color profile per column x across the vehicle.
 * Works identically in Node.js (sharp raw RGBA) and Browser (Canvas ImageData).
 * Used to project realistic exact-color car reflections & GI paint bounce right inside the floor shadow!
 */
export function extractVehicleLowerPaintProfile(rgbaData, width, height, geom) {
  const paintR = new Float32Array(width);
  const paintG = new Float32Array(width);
  const paintB = new Float32Array(width);
  const paintWeight = new Float32Array(width);
  const paintChroma = new Float32Array(width);

  if (!geom || geom.maxX <= geom.minX || geom.vehH < 12) {
    return { paintR, paintG, paintB, paintWeight, paintChroma, dominantHex: '#64748B', dominantRgb: [100, 116, 139] };
  }

  const scanDepth = Math.max(12, Math.round(geom.vehH * 0.44));
  const rawR = new Float32Array(width);
  const rawG = new Float32Array(width);
  const rawB = new Float32Array(width);
  const rawW = new Float32Array(width);
  const rawC = new Float32Array(width);

  // Global dominant paint accumulators (prefers colorful bodywork, falls back to clean white/silver)
  let domR = 0;
  let domG = 0;
  let domB = 0;
  let domW = 0;
  let neuR = 0;
  let neuG = 0;
  let neuB = 0;
  let neuW = 0;

  for (let x = geom.minX; x <= geom.maxX; x++) {
    const by = geom.bottomY[x];
    if (by === -1) continue;
    const yStart = Math.max(geom.minY, by - scanDepth);

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let sumW = 0;
    let sumC = 0;

    // Step by 2px vertically for speed
    for (let y = by; y >= yStart; y -= 2) {
      const idx = (y * width + x) * 4;
      const a = rgbaData[idx + 3];
      if (a < 160) continue;

      const r = rgbaData[idx];
      const g = rgbaData[idx + 1];
      const b = rgbaData[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const chroma = (maxC - minC) / 255;

      // Skip pitch-black rubber tires & dark underbody shadow (they don't bounce paint color!)
      if (lum < 0.13 && chroma < 0.12) continue;

      const distNorm = (by - y) / Math.max(1, scanDepth);
      const proxW = Math.pow(1 - distNorm * 0.65, 1.35);
      // Strongly prefer true painted bodywork/headlights (colorful or clean white/silver)
      const colorPriority = 0.25 + chroma * 3.4 + Math.max(0, lum - 0.18) * 1.1;
      const w = proxW * colorPriority;

      sumR += r * w;
      sumG += g * w;
      sumB += b * w;
      sumC += chroma * w;
      sumW += w;

      if (chroma > 0.16 && lum > 0.15) {
        const dw = chroma * chroma * (0.4 + lum);
        domR += r * dw;
        domG += g * dw;
        domB += b * dw;
        domW += dw;
      } else if (lum > 0.35) {
        neuR += r;
        neuG += g;
        neuB += b;
        neuW += 1;
      }
    }

    if (sumW > 0.01) {
      rawR[x] = sumR / sumW;
      rawG[x] = sumG / sumW;
      rawB[x] = sumB / sumW;
      rawC[x] = sumC / sumW;
      rawW[x] = Math.min(1, sumW / 18);
    }
  }

  // Smooth horizontally across neighboring columns so shadow color bounce flows organically across bumpers & tires
  const radius = Math.max(4, Math.min(18, Math.round(geom.vehW * 0.022)));
  for (let x = geom.minX; x <= geom.maxX; x++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sc = 0;
    let sw = 0;
    let maxNearbyW = 0;
    const x0 = Math.max(geom.minX, x - radius);
    const x1 = Math.min(geom.maxX, x + radius);
    for (let xx = x0; xx <= x1; xx++) {
      if (rawW[xx] <= 0.005) continue;
      const dist = Math.abs(xx - x) / (radius + 1);
      const kw = (1 - dist * dist) * rawW[xx];
      sr += rawR[xx] * kw;
      sg += rawG[xx] * kw;
      sb += rawB[xx] * kw;
      sc += rawC[xx] * kw;
      sw += kw;
      if (rawW[xx] > maxNearbyW) maxNearbyW = rawW[xx];
    }
    if (sw > 0.005) {
      paintR[x] = sr / sw;
      paintG[x] = sg / sw;
      paintB[x] = sb / sw;
      paintChroma[x] = sc / sw;
      paintWeight[x] = Math.min(1, maxNearbyW * 0.85 + 0.15);
    }
  }

  let fr = 110;
  let fg = 122;
  let fb = 140;
  if (domW > 12) {
    fr = Math.round(domR / domW);
    fg = Math.round(domG / domW);
    fb = Math.round(domB / domW);
  } else if (neuW > 12) {
    fr = Math.round(neuR / neuW);
    fg = Math.round(neuG / neuW);
    fb = Math.round(neuB / neuW);
  }
  const toHex = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  const dominantHex = `#${toHex(fr)}${toHex(fg)}${toHex(fb)}`;

  return {
    paintR,
    paintG,
    paintB,
    paintWeight,
    paintChroma,
    dominantHex,
    dominantRgb: [fr, fg, fb],
  };
}
