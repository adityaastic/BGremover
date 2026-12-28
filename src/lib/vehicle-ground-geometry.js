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
