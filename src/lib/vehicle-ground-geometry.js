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
  const groundY = new Float32Array(width);
  groundY.fill(maxY);

  if (groundHull.length === 1) {
    groundY.fill(groundHull[0].y);
  } else if (groundHull.length >= 2) {
    const first = groundHull[0];
    const second = groundHull[1];
    const rawLeftSlope = (second.y - first.y) / Math.max(1, second.x - first.x);
    const leftSlope = Math.max(-0.32, Math.min(0.32, rawLeftSlope * 0.55));

    const prevLast = groundHull[groundHull.length - 2];
    const last = groundHull[groundHull.length - 1];
    const rawRightSlope = (last.y - prevLast.y) / Math.max(1, last.x - prevLast.x);
    const rightSlope = Math.max(-0.32, Math.min(0.32, rawRightSlope * 0.55));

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

  // 4B. Detect true view geometry (3/4 perspective vs side profile vs straight front/rear).
  // CRITICAL: On dramatic 3/4 cars (like front-3/4 sedans/SUVs), the closest corner tire sits near the middle
  // (x ~ 28%..72%) and dips WELL below BOTH the left front bumper and right rear wheel (making yLeft ≈ yRight!).
  // Checking peakDip & centerDip catches 100% of 3/4 cars instead of misclassifying them as straight front/rear!
  const aspect = vehW / Math.max(1, vehH);
  const yLeft = groundY[contactMinX] ?? maxY;
  const yRight = groundY[contactMaxX] ?? maxY;
  const groundSlope = Math.abs(yRight - yLeft) / Math.max(1, contactMaxX - contactMinX);
  const peakDip = (maxY - Math.min(yLeft, yRight)) / Math.max(1, vehH);
  const centerDip = (maxY - (yLeft + yRight) * 0.5) / Math.max(1, vehH);

  // Locate the lowest (closest-to-camera) wheel X cluster
  let lowestSumX = 0;
  let lowestCnt = 0;
  const lowBand = Math.max(3, Math.round(vehH * 0.025));
  for (let x = minX; x <= maxX; x++) {
    if (bottomY[x] !== -1 && maxY - bottomY[x] <= lowBand) {
      lowestSumX += x;
      lowestCnt++;
    }
  }
  const lowestX = lowestCnt > 0 ? Math.round(lowestSumX / lowestCnt) : Math.round((minX + maxX) / 2);
  const lowestNormX = (lowestX - minX) / Math.max(1, vehW - 1);
  const hasInteriorLowestWheel = lowestNormX > 0.24 && lowestNormX < 0.76 && centerDip > 0.055;

  const isPerspective34 = groundSlope > 0.075 || hasInteriorLowestWheel || peakDip > 0.11;
  const isSideProfile = !isPerspective34 && aspect > 1.72;
  const isFrontRear = !isPerspective34 && !isSideProfile;

  // 5. Detect actual tire contact clusters: contiguous runs where bottomY[x] hugs groundY[x]
  //    AND reject sloped front/rear bumper overhangs that aren't true rubber tire dips!
  const contactTol = Math.max(3, Math.round(vehH * 0.022));
  const rawContacts = [];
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
      if (runW >= Math.max(4, Math.round(vehW * 0.022))) {
        const cx = Math.round((runStart + x - 1) / 2);
        rawContacts.push({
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
    if (runW >= Math.max(4, Math.round(vehW * 0.022))) {
      const cx = Math.round((runStart + contactMaxX) / 2);
      rawContacts.push({
        startX: runStart,
        endX: contactMaxX,
        cx,
        w: runW,
        contactY: groundY[cx],
      });
    }
  }

  // Merge tiny gaps (< 2.4% of vehW) between split tire tread segments
  const mergedTires = [];
  const mergeGap = Math.max(4, Math.round(vehW * 0.024));
  for (const tc of rawContacts) {
    const prev = mergedTires[mergedTires.length - 1];
    if (prev && tc.startX - prev.endX <= mergeGap) {
      prev.endX = tc.endX;
      prev.w = prev.endX - prev.startX + 1;
      prev.cx = Math.round((prev.startX + prev.endX) / 2);
      prev.contactY = Math.max(prev.contactY, tc.contactY);
    } else {
      mergedTires.push({ ...tc });
    }
  }

  // Filter out overly wide bumper runs (> 28% vehW on 3/4 views) by snapping each contact to its true lowest sub-span
  const tireContacts = [];
  for (const tc of mergedTires) {
    if (isPerspective34 && tc.w > vehW * 0.24) {
      let bestY = -1;
      for (let x = tc.startX; x <= tc.endX; x++) {
        if (bottomY[x] > bestY) bestY = bottomY[x];
      }
      let subStart = tc.endX;
      let subEnd = tc.startX;
      const tol = Math.max(3, Math.round(vehH * 0.025));
      for (let x = tc.startX; x <= tc.endX; x++) {
        if (bottomY[x] !== -1 && bestY - bottomY[x] <= tol) {
          if (x < subStart) subStart = x;
          if (x > subEnd) subEnd = x;
        }
      }
      if (subEnd >= subStart) {
        const wSpan = Math.max(Math.round(vehW * 0.06), subEnd - subStart + 1);
        const cx = Math.round((subStart + subEnd) / 2);
        tireContacts.push({
          startX: Math.max(tc.startX, cx - Math.round(wSpan / 2)),
          endX: Math.min(tc.endX, cx + Math.round(wSpan / 2)),
          cx,
          w: wSpan,
          contactY: bestY,
        });
      }
    } else {
      tireContacts.push(tc);
    }
  }

  // 6. Build SMOOTH PLANAR REFLECTION BASELINE `reflGroundY[x]` and `shadowGroundY[x]`!
  //    WHY: Mirroring a wheel across a sharp V-shaped hull (`2 * groundY[x] - y`) bends and crushes
  //    the front tire reflection into a crooked V-shape!
  //    A real flat showroom floor is locally HORIZONTAL across each tire's full width and smoothly
  //    transitions between tires without any sharp V-kinks!
  const flatGround = new Float32Array(groundY);

  // Flatten ground plane horizontally across the full width of the lowest/primary tire & every detected tire
  const tireFlatRadius = Math.max(10, Math.round(vehW * 0.085));
  for (const tc of tireContacts) {
    // Only flatten true ground-touching tires (skip high bumper endpoints)
    const rad = Math.max(tireFlatRadius, Math.round(tc.w * 0.72));
    const x0 = Math.max(minX, tc.cx - rad);
    const x1 = Math.min(maxX, tc.cx + rad);
    for (let x = x0; x <= x1; x++) {
      const dist = Math.abs(x - tc.cx) / Math.max(1, rad);
      // Flat plateau in center 55% of tire, smooth cosine blend to edges
      const blend = dist <= 0.55 ? 1 : 0.5 * (1 + Math.cos(Math.PI * ((dist - 0.55) / 0.45)));
      // Pull downward toward the tire's flat contact plane (never lift above bottomY!)
      flatGround[x] = flatGround[x] * (1 - blend) + Math.max(flatGround[x], tc.contactY) * blend;
    }
  }

  // Also ensure the lowest wheel center `lowestX` has a clean flat plateau even if tireContacts missed a side
  {
    const rad = Math.max(12, Math.round(vehW * 0.095));
    const x0 = Math.max(minX, lowestX - rad);
    const x1 = Math.min(maxX, lowestX + rad);
    for (let x = x0; x <= x1; x++) {
      const dist = Math.abs(x - lowestX) / Math.max(1, rad);
      const blend = dist <= 0.58 ? 1 : 0.5 * (1 + Math.cos(Math.PI * ((dist - 0.58) / 0.42)));
      flatGround[x] = flatGround[x] * (1 - blend) + maxY * blend;
    }
  }

  // Wide Gaussian-like box-blur smoothing (3 passes) so `reflGroundY` has ZERO sharp corners or V-kinks!
  const smoothCurve = (arr, radius) => {
    let cur = new Float32Array(arr);
    let nxt = new Float32Array(arr.length);
    for (let pass = 0; pass < 3; pass++) {
      for (let x = 0; x < arr.length; x++) {
        const a = Math.max(0, x - radius);
        const b = Math.min(arr.length - 1, x + radius);
        let sum = 0;
        for (let k = a; k <= b; k++) sum += cur[k];
        nxt[x] = sum / (b - a + 1);
      }
      const tmp = cur;
      cur = nxt;
      nxt = tmp;
    }
    return cur;
  };

  const smoothRad = Math.max(6, Math.round(vehW * 0.055));
  const reflGroundY = smoothCurve(flatGround, smoothRad);
  const shadowGroundY = smoothCurve(flatGround, Math.max(4, Math.round(vehW * 0.035)));

  // Guarantee reflGroundY never cuts ABOVE the car's actual bottom pixel (which would clip/invert tires!)
  for (let x = minX; x <= maxX; x++) {
    if (bottomY[x] !== -1) {
      if (reflGroundY[x] < bottomY[x]) reflGroundY[x] = bottomY[x];
      if (shadowGroundY[x] < bottomY[x] - 2) shadowGroundY[x] = bottomY[x] - 2;
    }
  }

  // 7. Compute 3D perspective under-chassis shadow footprint polygon (4 grounded corners) for 3/4 views!
  //    On a 3/4 car (e.g. front-left tire at lowestX, rear-left at right, front-right under bumper at left),
  //    the true shadow on the floor is a soft rounded 3D quadrilateral beneath the ENTIRE vehicle body,
  //    eliminating floating bumpers and crooked V-shaped shadows!
  let footprintQuad = null;
  if (isPerspective34 && hasInteriorLowestWheel) {
    // Anchor A = closest/lowest wheel (front-left or front-right)
    const ax = lowestX;
    const ay = maxY;

    // Anchor L = leftmost ground contact / front or rear corner (inset slightly from extreme bumper edge)
    const lx = Math.max(minX + Math.round(vehW * 0.06), Math.min(contactMinX + Math.round(vehW * 0.02), ax - Math.round(vehW * 0.18)));
    const lyRaw = shadowGroundY[lx] ?? yLeft;
    // Lower front/rear overhang slightly toward floor plane so front bumper casts grounded shadow
    const ly = Math.min(maxY - Math.round(vehH * 0.03), lyRaw + Math.round(vehH * 0.035));

    // Anchor R = rightmost ground contact / rear or front wheel
    const rx = Math.min(maxX - Math.round(vehW * 0.04), Math.max(contactMaxX - Math.round(vehW * 0.01), ax + Math.round(vehW * 0.18)));
    const ryRaw = shadowGroundY[rx] ?? yRight;
    const ry = Math.min(maxY - Math.round(vehH * 0.03), ryRaw + Math.round(vehH * 0.025));

    // Anchor D (hidden far corner via 3D parallelogram law: D = L + R - A, clamped safely beneath car body)
    const dx = Math.max(minX + Math.round(vehW * 0.1), Math.min(maxX - Math.round(vehW * 0.1), lx + rx - ax));
    const dy = Math.max(minY + Math.round(vehH * 0.45), Math.min(Math.min(ly, ry) - Math.round(vehH * 0.04), ly + ry - ay));

    footprintQuad = [
      { x: lx, y: ly }, // Left corner
      { x: ax, y: ay }, // Bottom/closest wheel
      { x: rx, y: ry }, // Right corner
      { x: dx, y: dy }, // Far hidden corner
    ];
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
    reflGroundY,
    shadowGroundY,
    hullPoints: groundHull,
    tireContacts,
    lowestX,
    isPerspective34,
    isSideProfile,
    isFrontRear,
    footprintQuad,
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
