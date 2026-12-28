/**
 * Shared Showroom Light Source Detector
 * Works identically in Node.js (sharp RGBA buffer) and Browser (Canvas ImageData).
 *
 * Scans any background image to automatically detect:
 *  - Bright vertical wall LED light bars (x position, width, floor junction baseY, RGB tint)
 *  - Overhead ceiling softbox / LED cove brightness & tint
 *  - Overall room luminance so light reflections adapt cleanly to bright showrooms vs dark bays
 */

export function detectShowroomLights(rgbaData, width, height) {
  if (!rgbaData || width < 16 || height < 16) {
    return { lightBars: [], ceilingBrightness: 0, ceilingTint: [255, 255, 255], roomBrightness: 0.5 };
  }

  // Scan top 62% of image (walls & ceiling, excluding floor & dealership footer banner)
  const wallTopY = Math.round(height * 0.04);
  const wallBotY = Math.round(height * 0.64);
  const wallSpanH = Math.max(1, wallBotY - wallTopY);

  const colCount = new Uint16Array(width);
  const colMaxY = new Int32Array(width);
  const colR = new Float32Array(width);
  const colG = new Float32Array(width);
  const colB = new Float32Array(width);
  colMaxY.fill(-1);

  let ceilingSum = 0;
  let ceilingPixels = 0;
  let ceilR = 0;
  let ceilG = 0;
  let ceilB = 0;
  const ceilEndY = Math.round(height * 0.16);

  let totalLum = 0;
  let totalPx = 0;

  for (let y = 0; y < wallBotY; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const idx = (rowOff + x) * 4;
      const r = rgbaData[idx];
      const g = rgbaData[idx + 1];
      const b = rgbaData[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 1 ? (maxC - minC) / maxC : 0;

      totalLum += lum;
      totalPx++;

      if (y < ceilEndY) {
        ceilingSum += lum;
        ceilR += r;
        ceilG += g;
        ceilB += b;
        ceilingPixels++;
      }

      // Detect glowing studio LED pixels (very bright and near-neutral light)
      if (y >= wallTopY && lum >= 238 && sat < 0.22) {
        colCount[x]++;
        if (y > colMaxY[x]) colMaxY[x] = y;
        colR[x] += r;
        colG[x] += g;
        colB[x] += b;
      }
    }
  }

  // Identify tall vertical LED bars (glowing across >= 22% of wall height, avoiding solid white studio walls)
  const minRunPixels = Math.max(8, Math.round(wallSpanH * 0.22));
  const rawBars = [];
  let inBar = false;
  let barStart = 0;

  for (let x = 0; x < width; x++) {
    const isLed = colCount[x] >= minRunPixels;
    if (isLed && !inBar) {
      inBar = true;
      barStart = x;
    } else if (!isLed && inBar) {
      inBar = false;
      const bw = x - barStart;
      // Ignore massive wide white cyclorama backgrounds (> 14% width) — target actual LED light strips!
      if (bw >= 1 && bw <= Math.max(10, Math.round(width * 0.12))) {
        rawBars.push({ startX: barStart, endX: x - 1 });
      }
    }
  }
  if (inBar) {
    const bw = width - barStart;
    if (bw >= 1 && bw <= Math.max(10, Math.round(width * 0.12))) {
      rawBars.push({ startX: barStart, endX: width - 1 });
    }
  }

  const lightBars = rawBars.slice(0, 10).map((b) => {
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let cnt = 0;
    let lowestY = wallTopY;
    for (let x = b.startX; x <= b.endX; x++) {
      sumR += colR[x];
      sumG += colG[x];
      sumB += colB[x];
      cnt += colCount[x];
      if (colMaxY[x] > lowestY) lowestY = colMaxY[x];
    }
    const cxNorm = (b.startX + b.endX) / 2 / width;
    const widthNorm = (b.endX - b.startX + 1) / width;
    const baseYNorm = Math.min(0.68, Math.max(0.46, lowestY / height));
    return {
      cxNorm,
      widthNorm,
      baseYNorm,
      r: cnt ? Math.round(sumR / cnt) : 255,
      g: cnt ? Math.round(sumG / cnt) : 255,
      b: cnt ? Math.round(sumB / cnt) : 255,
    };
  });

  const ceilingBrightness = ceilingPixels ? ceilingSum / ceilingPixels / 255 : 0.5;
  const ceilingTint = ceilingPixels
    ? [
        Math.round(ceilR / ceilingPixels),
        Math.round(ceilG / ceilingPixels),
        Math.round(ceilB / ceilingPixels),
      ]
    : [255, 255, 255];
  const roomBrightness = totalPx ? totalLum / totalPx / 255 : 0.5;

  return { lightBars, ceilingBrightness, ceilingTint, roomBrightness };
}
