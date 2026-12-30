/**
 * Shared Zero-Dependency Automotive Glass Opacity Engine
 * Runs IDENTICALLY in Node.js (sharp RGBA buffers) and Browser (HTML5 Canvas ImageData)
 * so Live Editor Preview, Download Export, and Bulk Mode produce 100% matching results.
 *
 * Approach:
 *  - Never punches out harsh PNG holes or runs blocky pixel replacement in the windows.
 *  - Instead, smoothly reduces the alpha/opacity of pixels inside the 2-zone glass mask
 *    (R = Front glass, G = Rear glass) so the real background behind the car naturally
 *    shows through via native Porter-Duff alpha compositing — zero distortion, zero
 *    background seam offset, zero blotches, and locked 60 FPS live preview while dragging/zooming.
 *  - Gently neutralizes harsh old-garage color casts (e.g. yellow/orange walls) inside glass
 *    and slightly reinforces deep dark interior elements (headrests, steering wheel, mirror)
 *    so cabin depth looks natural while the new background clearly shows through.
 *  - Outside the glass mask (paint, badges, grille, side mirrors, pillars, wheels): 100% UNTOUCHED.
 */

function smoothstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Mutates `carRgba` in-place by lowering glass alpha/opacity smoothly inside the 2-zone glass mask
 * so whatever background is placed behind the vehicle naturally shows through.
 */
export function compositeSeeThroughGlassInPlace({
  carRgba,
  carW,
  carH,
  glassMaskRgba,
  options = {},
}) {
  if (!carRgba || !glassMaskRgba || carW <= 0 || carH <= 0) return;

  // Slider 0..95% maps directly to glass opacity (lower = more background visible, higher = darker tint)
  const frontOpacity = Math.max(0.18, Math.min(0.95, Number(options.frontTint ?? 42) / 100));
  const rearOpacity = Math.max(0.22, Math.min(0.96, Number(options.rearTint ?? 58) / 100));

  const n = carW * carH;

  for (let pIdx = 0; pIdx < n; pIdx++) {
    const idx = pIdx * 4;
    const a0 = carRgba[idx + 3];
    if (a0 < 20) continue;

    const mA = glassMaskRgba[idx + 3];
    if (mA < 8) continue;

    const mR = glassMaskRgba[idx] / 255;
    const mG = glassMaskRgba[idx + 1] / 255;
    const mB = glassMaskRgba[idx + 2] / 255;
    const maskAlpha = mA / 255;

    let frontW = mR;
    let rearW = mG;
    // Legacy pure-white manual masks (R=G=B=255) map to Front glass by default
    if (mB > 0.5 && Math.abs(mR - mG) < 0.15) {
      frontW = maskAlpha;
      rearW = 0;
    }

    const gWeight = Math.min(1, Math.max(frontW, rearW, maskAlpha * 0.95));
    if (gWeight < 0.03) continue;

    const zoneSum = frontW + rearW;
    const rearRatio = zoneSum > 0.01 ? rearW / zoneSum : 0;

    const r0 = carRgba[idx];
    const g0 = carRgba[idx + 1];
    const b0 = carRgba[idx + 2];
    const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;

    // Base target opacity for this glass zone (Front = clearer, Rear = darker privacy tint)
    let targetOpacity = frontOpacity * (1 - rearRatio) + rearOpacity * rearRatio;

    // On front glass, gently reinforce pitch-black interior silhouettes (headrests, steering wheel, mirror)
    // without creating any hard cutoff edges — smooth continuous fade only.
    if (rearRatio < 0.5) {
      const darkInteriorBoost = (1 - smoothstep(0.03, 0.16, lum)) * 0.24 * (1 - rearRatio * 2);
      targetOpacity = Math.min(0.88, targetOpacity + darkInteriorBoost);
    }

    // Smoothly blend opacity based on anti-aliased mask weight (zero jagged edges)
    const alphaScale = 1 - gWeight * (1 - targetOpacity);
    carRgba[idx + 3] = Math.max(0, Math.min(255, Math.round(a0 * alphaScale)));

    // Gently neutralize warm/colored old-garage casts inside glass so the new background's true color shines cleanly
    const gray = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
    const desat = 0.68 * gWeight;
    const dim = 1 - 0.14 * gWeight;
    carRgba[idx] = Math.max(0, Math.min(255, Math.round((r0 * (1 - desat) + gray * desat) * dim)));
    carRgba[idx + 1] = Math.max(0, Math.min(255, Math.round((g0 * (1 - desat) + gray * desat) * dim)));
    carRgba[idx + 2] = Math.max(0, Math.min(255, Math.round((b0 * (1 - desat) + gray * desat) * dim)));
  }
}
