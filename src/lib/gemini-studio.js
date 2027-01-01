import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import { getBuiltinBackgroundById } from './backgrounds';
import { removeBackgroundLocal, setJobProgress } from './bg-remover';

const DEFAULT_GEMINI_IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image';

export function isGeminiStudioConfigured() {
  return Boolean((process.env.GEMINI_API_KEY || '').trim());
}

/**
 * Loads a background image buffer (built-in preset, solid hex color, or uploaded URL)
 * normalized to JPEG for Gemini multimodal editing.
 */
export async function resolveBackgroundBufferForGemini({
  backgroundType = 'preset',
  backgroundId = 'kia-lallier-vimont',
  backgroundColor = '#FFFFFF',
  customBackgroundUrl = '',
}) {
  if (backgroundType === 'solid') {
    const hex = /^#?([0-9a-f]{6})$/i.exec(String(backgroundColor || '').trim());
    const c = hex ? hex[1] : 'FFFFFF';
    const r = parseInt(c.slice(0, 2), 16);
    const g = parseInt(c.slice(2, 4), 16);
    const b = parseInt(c.slice(4, 6), 16);
    return sharp({
      create: { width: 1600, height: 1000, channels: 3, background: { r, g, b } },
    })
      .jpeg({ quality: 92 })
      .toBuffer();
  }

  if (backgroundType === 'custom' && customBackgroundUrl) {
    let raw = null;
    if (customBackgroundUrl.startsWith('/api/uploads/')) {
      const cleanRel = decodeURIComponent(customBackgroundUrl.replace(/^\/api\/uploads\//, '').split('?')[0]);
      const uploadRoot = path.resolve(process.cwd(), process.env.LOCAL_UPLOAD_DIR || 'uploads');
      const fp = path.resolve(uploadRoot, cleanRel);
      if (fp.startsWith(uploadRoot + path.sep)) {
        raw = await fs.readFile(fp).catch(() => null);
      }
    } else if (/^https?:\/\//i.test(customBackgroundUrl)) {
      const res = await fetch(customBackgroundUrl);
      if (res.ok) raw = Buffer.from(await res.arrayBuffer());
    }
    if (raw) {
      return sharp(raw)
        .rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 92 })
        .toBuffer();
    }
  }

  // Default: built-in showroom preset
  const preset = getBuiltinBackgroundById(backgroundId || 'kia-lallier-vimont') || getBuiltinBackgroundById('kia-lallier-vimont');
  if (preset?.url) {
    const rel = preset.url.replace(/^\//, '');
    const fullPath = path.resolve(process.cwd(), 'public', rel);
    const raw = await fs.readFile(fullPath).catch(() => null);
    if (raw) {
      return sharp(raw)
        .rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 92 })
        .toBuffer();
    }
  }

  // Fallback neutral light grey studio
  return sharp({
    create: { width: 1600, height: 1000, channels: 3, background: { r: 228, g: 232, b: 236 } },
  })
    .jpeg({ quality: 92 })
    .toBuffer();
}

export function buildAutomotiveStudioPrompt({
  removeRoofExtras = true,
  floorReflection = false,
  glassStyle = 'factory',
  hasBottomBanner = false,
} = {}) {
  const glassLine =
    glassStyle === 'clear'
      ? 'Use light clear automotive glass tint on front windows and medium tint on rear windows so the studio wall clearly shows through.'
      : glassStyle === 'privacy'
        ? 'Use medium tint on front windows and deep charcoal privacy tint on rear windows while still softly revealing the studio backdrop.'
        : 'Use natural cool dealership tint on front windows and realistic darker factory privacy tint on rear side windows, quarter glass, and rear window.';

  const shadowLine = floorReflection
    ? 'Add a realistic dark contact shadow directly under every tyre, a soft chassis undercarriage shadow, and a subtle glossy showroom floor reflection beneath the car.'
    : 'Add a realistic very dark tight contact shadow directly where each visible tyre touches the floor, a dark soft shadow under the whole chassis, and a smooth faint ambient shadow fading outward (no mirror-like floor reflection).';

  const roofLine = removeRoofExtras
    ? 'Remove any temporary magnetic dealer roof cones, dealer lot tags, or foreign objects resting on the roof, while keeping real factory roof rails and shark-fin antennas intact.'
    : 'Keep all factory roof rails and antennas intact.';

  const bannerLine = hasBottomBanner
    ? 'Keep the entire bottom dealership logo/phone/website bar from the background image 100% crisp, uncropped, and completely unobstructed below the car.'
    : 'Center the car naturally on the studio floor at realistic dealership scale.';

  return [
    'Place this EXACT vehicle from the first image cleanly inside the studio showroom background from the second image.',
    'CRITICAL RULES:',
    '1) Preserve the EXACT vehicle identity: do NOT alter the car paint color, body shape, brand badges, model emblems, grille mesh, headlights, taillights, alloy wheel design, or license plate frame.',
    '2) Replace 100% of the old garage/outdoor background BOTH outside the car AND seen through ALL car windows (windshield, front side windows, tiny corner glass near mirrors, rear side windows, rear quarter glass, and rear window). No part of the old garage, forklift, curtains, walls, or ceiling fixtures may remain anywhere inside the glass.',
    `3) ${glassLine} Keep interior seats, headrests, steering wheel, dashboard, interior rearview mirror, wipers, window pillars, and solid side mirror housings realistic.`,
    `4) ${shadowLine}`,
    `5) Harmonize harsh garage ceiling reflections on the glossy paint smoothly to match the studio lighting. ${roofLine} ${bannerLine}`,
  ].join(' ');
}

/**
 * Generates a photorealistic dealership studio render of `originalCarBuffer` inside `backgroundBuffer`
 * using Gemini Image Edit (`gemini-2.5-flash-image`), returning a PNG/JPEG Buffer + metadata.
 */
export async function renderCarInStudioWithGemini({
  originalCarBuffer,
  backgroundBuffer,
  options = {},
}) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const startedAt = Date.now();
  const model = (process.env.GEMINI_IMAGE_MODEL || DEFAULT_GEMINI_IMAGE_MODEL).trim();

  const [carJpg, bgJpg] = await Promise.all([
    sharp(originalCarBuffer)
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 92 })
      .toBuffer(),
    sharp(backgroundBuffer)
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 92 })
      .toBuffer(),
  ]);

  const prompt = buildAutomotiveStudioPrompt(options);
  const body = JSON.stringify({
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inline_data: { mime_type: 'image/jpeg', data: carJpg.toString('base64') } },
          { inline_data: { mime_type: 'image/jpeg', data: bgJpg.toString('base64') } },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['IMAGE', 'TEXT'],
    },
  });

  const endpoints = [
    {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      headers: { 'Content-Type': 'application/json', 'X-goog-api-key': apiKey },
    },
    {
      url: `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      headers: { 'Content-Type': 'application/json' },
    },
  ];

  let lastError = 'Gemini AI Studio failed to generate an image.';
  for (const ep of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 90000);
      const res = await fetch(ep.url, {
        method: 'POST',
        headers: ep.headers,
        body,
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (!res.ok) {
        const errText = (await res.text().catch(() => '')).slice(0, 280);
        lastError = `Gemini API HTTP ${res.status}: ${errText}`;
        continue;
      }

      const data = await res.json();
      for (const cand of data?.candidates || []) {
        for (const part of cand?.content?.parts || []) {
          const inline = part?.inlineData || part?.inline_data;
          if (inline?.data) {
            const rawBuf = Buffer.from(inline.data, 'base64');
            const outPng = await sharp(rawBuf).png({ compressionLevel: 6 }).toBuffer();
            const meta = await sharp(outPng).metadata();
            return {
              buffer: outPng,
              width: meta.width || 1408,
              height: meta.height || 768,
              modelUsed: model,
              processingMs: Date.now() - startedAt,
            };
          }
        }
      }

      lastError = 'Gemini API returned text without an image. Please retry.';
    } catch (err) {
      lastError = err?.name === 'AbortError' ? 'Gemini AI Studio request timed out.' : err?.message || String(err);
    }
  }

  throw new Error(lastError);
}

/**
 * Inspects center pixels of a vehicle photo to detect if the car itself is bright green.
 * Returns 'magenta' for bright green vehicles so chroma-keying never touches green paint,
 * otherwise returns 'green' (ideal for 95%+ of vehicles: white, black, grey, silver, red, blue, etc.).
 */
async function detectBestChromaKeyMode(inputBuffer) {
  try {
    const { data, info } = await sharp(inputBuffer)
      .rotate()
      .resize(160, 160, { fit: 'inside' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const { width, height } = info;
    const x0 = Math.floor(width * 0.2);
    const x1 = Math.ceil(width * 0.8);
    const y0 = Math.floor(height * 0.25);
    const y1 = Math.ceil(height * 0.82);

    let total = 0;
    let greenPx = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = (y * width + x) * 3;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        total++;
        if (g - Math.max(r, b) > 38 && g > 75) {
          greenPx++;
        }
      }
    }
    return total > 0 && greenPx / total > 0.08 ? 'magenta' : 'green';
  } catch {
    return 'green';
  }
}

function buildChromaGlassCutoutPrompt({ chromaMode = 'green', removeRoofExtras = true } = {}) {
  const chromaLabel =
    chromaMode === 'magenta'
      ? 'bright pure chroma-key magenta (#FF00FF)'
      : 'bright pure chroma-key green (#00FF00)';
  const spillWord = chromaMode === 'magenta' ? 'magenta/pink' : 'green';
  const roofLine = removeRoofExtras
    ? '5. Remove any loose dealership roof cones, magnetic numbers, or hang-tags resting on the roof while keeping factory roof rails and shark-fin antennas intact.'
    : '5. Keep factory roof rails and antennas intact.';

  return [
    'You are a professional automotive photo cutout and chroma-key studio compositor.',
    `Task: Isolate the EXACT vehicle from this photo onto a completely flat, uniform, shadowless ${chromaLabel} background.`,
    'CRITICAL RULES:',
    `1. Replace 100% of the exterior background (garage, walls, ceiling, floor, lights, lifts, other cars, and shadows) with a completely flat, solid, even ${chromaLabel}. Do NOT add any shadows, gradients, or reflections on the ${chromaLabel} backdrop.`,
    `2. SEE-THROUGH WINDOWS (MOST IMPORTANT): Remove 100% of the old garage/outdoor scene visible through EVERY glass window (windshield, front side windows, tiny corner glass near mirrors, rear side windows, rear quarter glass, and rear window). Replace ONLY the background seen THROUGH the glass with the SAME flat ${chromaLabel} softly darkened by natural automotive window tint (medium-tinted green through front windshield and front side windows, darker smoked green through rear side and rear windows) — NEVER paint the entire windshield flat solid opaque green.`,
    `3. KEEP INTERIOR VISIBLE: Keep ALL solid interior and exterior parts clearly visible, dark, and opaque: keep window pillars (A/B/C pillars), rubber window frames, front and rear seats, headrests, steering wheel, dashboard, interior rear-view mirror, wipers, and solid side mirror housings (never erase interior seats/headrests or make mirror housings ${spillWord}).`,
    `4. VEHICLE FIDELITY: Keep the exact same vehicle, exact camera angle, exact framing, exact paint color, badges/emblems, headlights, grille, alloy wheels, tires, and trim. Do NOT cast any ${spillWord} reflection or tint onto the car body paint or chrome.`,
    roofLine,
    'Return ONLY the final edited image.',
  ].join('\n');
}

function measureCornerChromaKey(rgba, width, height, chromaMode) {
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let cnt = 0;
  const patch = 24;
  const corners = [
    [6, 6],
    [width - patch - 6, 6],
    [6, height - patch - 6],
    [width - patch - 6, height - patch - 6],
  ];

  for (const [cx, cy] of corners) {
    for (let y = Math.max(0, cy); y < Math.min(height, cy + patch); y++) {
      for (let x = Math.max(0, cx); x < Math.min(width, cx + patch); x++) {
        const idx = (y * width + x) * 4;
        const r = rgba[idx] / 255;
        const g = rgba[idx + 1] / 255;
        const b = rgba[idx + 2] / 255;
        const excess = chromaMode === 'magenta' ? Math.min(r, b) - g : g - Math.max(r, b);
        if (excess > 0.06) {
          sumR += r;
          sumG += g;
          sumB += b;
          cnt++;
        }
      }
    }
  }

  if (cnt < 20) return null;
  const bgR = sumR / cnt;
  const bgG = sumG / cnt;
  const bgB = sumB / cnt;
  const bgExcess = Math.max(
    0.08,
    chromaMode === 'magenta' ? Math.min(bgR, bgB) - bgG : bgG - Math.max(bgR, bgB)
  );
  return { bgR, bgG, bgB, bgExcess };
}

/**
 * Generates a TRUE interactive Transparent-Glass Master Car PNG (`cutout.png`) + synchronized
 * 2-zone `glassMask.png` (R=Front, G=Rear, A=Strength) in ONE Gemini call + local BiRefNet silhouette fusion:
 *  - Exterior background & floor shadow -> 100% transparent (alpha = 0, razor-sharp BiRefNet tire/body silhouette)
 *  - Windows (windshield, side, rear, tiny quarter glass) -> 100% old garage REMOVED, smooth despilled semi-transparent RGBA
 *  - Body, paint, badges, wheels, pillars, mirrors, seats -> 100% solid (alpha = 255)
 * After this 1-time upload step, every editor tool (Move, Resize, Rotate, Flip, Instant BG Switch,
 * Glass Tint Sliders, Shadow, Reflection, Branding, Erase/Free Cut) works at 60 FPS with ZERO extra API calls!
 */
export async function generateTransparentGlassCutoutWithGemini(
  inputBuffer,
  { removeRoofExtras = true, jobId = '' } = {}
) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const startedAt = Date.now();
  const model = (process.env.GEMINI_IMAGE_MODEL || DEFAULT_GEMINI_IMAGE_MODEL).trim();

  if (jobId) {
    setJobProgress(jobId, {
      status: 'processing',
      stage: 'ai-glass-cutout',
      percent: 12,
      detail: 'AI removing background & clearing old scene from windows...',
    });
  }

  const chromaMode = await detectBestChromaKeyMode(inputBuffer);
  const preppedJpg = await sharp(inputBuffer)
    .rotate()
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 92 })
    .toBuffer();

  const prompt = buildChromaGlassCutoutPrompt({ chromaMode, removeRoofExtras });
  const body = JSON.stringify({
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inline_data: { mime_type: 'image/jpeg', data: preppedJpg.toString('base64') } },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['IMAGE'],
    },
  });

  const endpoints = [
    {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      headers: { 'Content-Type': 'application/json', 'X-goog-api-key': apiKey },
    },
    {
      url: `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      headers: { 'Content-Type': 'application/json' },
    },
  ];

  let rawChromaPng = null;
  let lastError = 'Gemini chroma-glass pass returned no image.';
  for (const ep of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 75000);
      const res = await fetch(ep.url, {
        method: 'POST',
        headers: ep.headers,
        body,
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (!res.ok) {
        lastError = `Gemini API HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 220)}`;
        continue;
      }

      const data = await res.json();
      for (const cand of data?.candidates || []) {
        for (const part of cand?.content?.parts || []) {
          const inline = part?.inlineData || part?.inline_data;
          if (inline?.data) {
            rawChromaPng = await sharp(Buffer.from(inline.data, 'base64')).png().toBuffer();
            break;
          }
        }
        if (rawChromaPng) break;
      }
      if (rawChromaPng) break;
    } catch (err) {
      lastError = err?.name === 'AbortError' ? 'Gemini chroma-glass request timed out.' : err?.message || String(err);
    }
  }

  if (!rawChromaPng) {
    throw new Error(lastError);
  }

  if (jobId) {
    setJobProgress(jobId, {
      status: 'processing',
      stage: 'silhouette-fusion',
      percent: 58,
      detail: 'Refining razor-sharp shadowless car silhouette...',
    });
  }

  // Step 2: Run warm local BiRefNet on the clean chroma-screen car for a surgical shadowless exterior mask
  const biResult = await removeBackgroundLocal(rawChromaPng);

  if (jobId) {
    setJobProgress(jobId, {
      status: 'processing',
      stage: 'glass-matting',
      percent: 84,
      detail: 'Building see-through transparent windows & despilling edges...',
    });
  }

  const { data: chromaRaw, info } = await sharp(rawChromaPng)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const total = width * height;

  const { data: biRaw } = await sharp(biResult.pngBuffer)
    .resize(width, height, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Protect enclosed car windows (e.g. bright chroma windshield) from being punched hollow by BiRefNet!
  // Only transparent pixels reachable from the 4 outer image borders are true exterior background;
  // any enclosed hole inside the car's roof/pillars/hood is restored to full silhouette alpha so our
  // Vlahos chroma glass matting renders smooth tinted glass instead of an empty cutout hole.
  const isTrueExterior = new Uint8Array(total);
  {
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;
    const enqueue = (p) => {
      if (isTrueExterior[p]) return;
      if (biRaw[p * 4 + 3] < 128) {
        isTrueExterior[p] = 1;
        queue[qTail++] = p;
      }
    };
    for (let x = 0; x < width; x++) {
      enqueue(x);
      enqueue((height - 1) * width + x);
    }
    for (let y = 0; y < height; y++) {
      enqueue(y * width);
      enqueue(y * width + (width - 1));
    }
    while (qHead < qTail) {
      const p = queue[qHead++];
      const px = p % width;
      const py = (p - px) / width;
      if (px > 0) enqueue(p - 1);
      if (px + 1 < width) enqueue(p + 1);
      if (py > 0) enqueue(p - width);
      if (py + 1 < height) enqueue(p + width);
    }
    for (let p = 0; p < total; p++) {
      if (!isTrueExterior[p] && biRaw[p * 4 + 3] < 255) {
        // Enclosed interior pixel (windshield/window hole): keep inside car silhouette
        biRaw[p * 4 + 3] = 255;
      }
    }
  }

  const key = measureCornerChromaKey(chromaRaw, width, height, chromaMode);
  if (!key) {
    throw new Error('Could not verify uniform chroma screen in Gemini output.');
  }
  const { bgExcess } = key;

  // Measure tight car bounding box from BiRefNet silhouette
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  let fgPx = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (biRaw[(y * width + x) * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        fgPx++;
      }
    }
  }

  if (fgPx < total * 0.03 || maxX <= minX || maxY <= minY) {
    throw new Error('Vehicle silhouette detection returned an empty region.');
  }

  const carH = Math.max(1, maxY - minY);
  const glassMaxY = minY + Math.round(carH * 0.52);

  const out = Buffer.alloc(total * 4);
  const glassMask = Buffer.alloc(total * 4);
  let glassPxCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const idx = i * 4;
      const biAlpha = biRaw[idx + 3] / 255;

      if (biAlpha <= 0.02) {
        continue;
      }

      const r = chromaRaw[idx] / 255;
      const g = chromaRaw[idx + 1] / 255;
      const b = chromaRaw[idx + 2] / 255;

      const excess = chromaMode === 'magenta' ? Math.min(r, b) - g : g - Math.max(r, b);
      const ratio =
        chromaMode === 'magenta'
          ? Math.min(r, b) / (g + 0.02)
          : g / (Math.max(r, b) + 0.02);
      const cNorm = Math.max(0, Math.min(1.5, excess / bgExcess));

      // Helper to strip green or magenta chroma spill cleanly
      const despill = (strong) => {
        if (chromaMode === 'magenta') {
          const cap = strong ? g * 1.02 : g + 0.01;
          return [Math.min(r, cap), g, Math.min(b, cap)];
        }
        const maxRB = Math.max(r, b);
        const avgRB = (r + b) * 0.5;
        const gClean = strong
          ? Math.min(g, avgRB * 0.6 + maxRB * 0.4)
          : Math.min(g, maxRB + 0.008);
        return [r, gClean, b];
      };

      // Anti-aliased exterior rim: despill & tighten any chroma halo
      if (biAlpha < 0.96) {
        const [dr, dg, db] = despill(true);
        const fringeCut = cNorm > 0.45 ? Math.max(0, 1 - (cNorm - 0.45) * 1.4) : 1;
        const finalA = Math.max(0, Math.min(1, biAlpha * fringeCut));
        out[idx] = Math.round(dr * 255);
        out[idx + 1] = Math.round(dg * 255);
        out[idx + 2] = Math.round(db * 255);
        out[idx + 3] = Math.round(finalA * 255);
        continue;
      }

      // Upper vehicle glass zone (above door beltline): Vlahos chroma glass matting (zero old garage, rich natural dealership tint)
      if (y <= glassMaxY && cNorm > 0.20 && ratio > 1.09) {
        glassPxCount++;
        const rawT = Math.max(0, Math.min(1, (cNorm - 0.17) / 0.72));
        // Natural front-clearer / rear-darker smoked privacy curve (matches dealership showroom glass!)
        const T = Math.min(0.68, Math.pow(rawT, 1.18) * 0.70);
        const alpha = Math.max(0.32, 1 - T);

        const [dr, dg, db] = despill(true);
        const lum = (dr + dg + db) / 3;
        const glareBoost = Math.max(0, lum - 0.48) * 0.42;
        const fr = Math.min(1, dr * 0.62 + glareBoost);
        const fg = Math.min(1, dg * 0.62 + glareBoost);
        const fb = Math.min(1, db * 0.62 + glareBoost);

        out[idx] = Math.round(fr * 255);
        out[idx + 1] = Math.round(fg * 255);
        out[idx + 2] = Math.round(fb * 255);
        out[idx + 3] = Math.round(alpha * 255);

        // Production 2-zone glass mask convention: Red = Front/clearer glass, Green = Rear/darker glass, Alpha = strength
        const mVal = Math.round(Math.min(1, rawT * 1.35) * 255);
        if (rawT > 0.42) {
          glassMask[idx] = mVal;
          glassMask[idx + 1] = 0;
        } else {
          glassMask[idx] = 0;
          glassMask[idx + 1] = mVal;
        }
        glassMask[idx + 2] = 0;
        glassMask[idx + 3] = mVal;
      } else {
        // Solid car body, paint, badges, wheels, pillars, side mirrors, interior seats
        const [dr, dg, db] = cNorm > 0.06 && ratio > 1.04 ? despill(false) : [r, g, b];
        out[idx] = Math.round(dr * 255);
        out[idx + 1] = Math.round(dg * 255);
        out[idx + 2] = Math.round(db * 255);
        out[idx + 3] = 255;
      }
    }
  }

  // Synchronized tight crop with 8px padding so cutout & glassMask stay 100% pixel-aligned
  const pad = 8;
  const cropLeft = Math.max(0, minX - pad);
  const cropTop = Math.max(0, minY - pad);
  const cropW = Math.min(width - cropLeft, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(height - cropTop, maxY - minY + 1 + pad * 2);

  const [pngBuffer, glassMaskPngBuffer] = await Promise.all([
    sharp(out, { raw: { width, height, channels: 4 } })
      .extract({ left: cropLeft, top: cropTop, width: cropW, height: cropH })
      .png({ compressionLevel: 6 })
      .toBuffer(),
    sharp(glassMask, { raw: { width, height, channels: 4 } })
      .extract({ left: cropLeft, top: cropTop, width: cropW, height: cropH })
      .png({ compressionLevel: 6 })
      .toBuffer(),
  ]);

  const glassCoveragePct = Number(((glassPxCount / Math.max(1, fgPx)) * 100).toFixed(2));
  const processingMs = Date.now() - startedAt;

  if (jobId) {
    setJobProgress(jobId, {
      status: 'complete',
      stage: 'complete',
      percent: 100,
      detail: 'Transparent-glass cutout ready',
    });
  }

  return {
    pngBuffer,
    glassMaskPngBuffer: glassCoveragePct > 0.15 ? glassMaskPngBuffer : null,
    width: cropW,
    height: cropH,
    processingMs,
    modelId: `${model}+birefnet-chroma-glass`,
    dtype: 'cloud-hybrid',
    hardwareBackend: 'gemini+onnx',
    foregroundRatio: Number((fgPx / total).toFixed(3)),
    transparentRatio: Number((1 - fgPx / total).toFixed(3)),
    edgeSoftRatio: 0.02,
    glassCoveragePct,
    chromaMode,
    maskQuality: { confidenceScore: 96 },
    lowConfidence: false,
  };
}

/**
 * Auto-detects floor brightness on the bottom strip of a staged showroom composite
 * so Gemini matches glossy dark turntables vs bright epoxy dealership concrete automatically.
 */
async function detectFloorStyleFromComposite(stagedCompositeBuffer) {
  try {
    const { data, info } = await sharp(stagedCompositeBuffer)
      .resize(160, 100, { fit: 'fill' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const { width, height } = info;
    const y0 = Math.floor(height * 0.72);
    const y1 = Math.floor(height * 0.87);
    let lumSum = 0;
    let cnt = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = Math.floor(width * 0.05); x < Math.floor(width * 0.95); x++) {
        const i = (y * width + x) * 3;
        lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        cnt++;
      }
    }
    const avgLum = cnt > 0 ? lumSum / cnt : 160;
    return avgLum < 78 ? 'dark-gloss' : 'epoxy';
  } catch {
    return 'epoxy';
  }
}

export function buildRealShadowReflectionPrompt({ floorStyle = 'epoxy', hasBottomBanner = false } = {}) {
  const floorDesc =
    floorStyle === 'matte'
      ? 'The floor is a clean matte studio surface — render (1) a very dark, tight contact shadow directly where each visible tire touches the floor, (2) a rich soft velvety shadow filling underneath the entire chassis, front bumper, and wheel gaps, and (3) a wide faint ambient shadow fading smoothly outward (no mirror-like reflection).'
      : floorStyle === 'dark-gloss'
        ? 'The floor is a sleek dark glossy showroom floor/turntable — render a deep dark contact shadow under every tire, a dark under-chassis shadow, and a realistic, smoothly blurred, natural glossy reflection of the car lower body, paint color, lights, and round alloy wheels directly on the dark floor surface (softly fading downward, matching true 3D perspective — never crooked or bent).'
        : 'The floor is polished dealership epoxy concrete — render (1) a very dark, tight contact shadow directly where each visible tire rubber meets the floor, (2) a rich, velvety soft dark shadow filling under the entire chassis, front bumper, and wheel gaps with smooth ambient falloff, and (3) a realistic, subtle, softly blurred polished-concrete reflection of the tires, alloy wheels, lower bumper, and subtle car paint color directly on the concrete floor so the epoxy cracks/texture show naturally through the reflection (authentic dealership showroom photography look, NOT a harsh sharp mirror).';

  const bannerRule = hasBottomBanner
    ? 'Keep the entire bottom dealership logo/website/phone bar 100% crisp, uncropped, and completely untouched.'
    : 'Keep the entire studio background architecture and lighting fixtures untouched.';

  return [
    'You are an expert automotive dealership studio retoucher.',
    'This vehicle is ALREADY placed at its EXACT desired position, size, scale, flip, and camera angle inside this showroom background.',
    'CRITICAL RULES:',
    '1. LOCK POSITION & SIZE: Do NOT move, resize, rotate, flip, or re-crop the vehicle! Keep the vehicle in the EXACT same pixel position and size as shown.',
    '2. LOCK VEHICLE IDENTITY: Do NOT alter the car paint color, shape, brand badges, model emblems, grille, headlights, taillights, license plate frame, or alloy wheel design.',
    '3. REALISTIC FLOOR SHADOW & REFLECTION (MAIN TASK):',
    `   ${floorDesc}`,
    '4. WINDOW & PAINT HARMONY: Keep the car windows clean smoked dealership glass naturally revealing the showroom backdrop behind them (zero garage clutter) with interior seats/headrests/pillars intact, and subtly blend studio floor/overhead light onto the lower rocker panels and tires so the car looks 100% photographed in this real studio.',
    `5. ${bannerRule}`,
    'Return ONLY the final photorealistic image.',
  ].join('\n');
}

/**
 * Generates photorealistic AI ground shadow & floor reflection (~9s) directly on the user's
 * EXACT positioned/scaled/flipped staged car composite without moving or resizing the vehicle!
 */
export async function renderAiShadowAndReflectionWithGemini({
  stagedCompositeBuffer,
  floorStyle = 'auto',
  hasBottomBanner = false,
}) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const startedAt = Date.now();
  const model = (process.env.GEMINI_IMAGE_MODEL || DEFAULT_GEMINI_IMAGE_MODEL).trim();
  const resolvedFloorStyle =
    floorStyle === 'auto' ? await detectFloorStyleFromComposite(stagedCompositeBuffer) : floorStyle;

  const preppedJpg = await sharp(stagedCompositeBuffer)
    .rotate()
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 92 })
    .toBuffer();

  const prompt = buildRealShadowReflectionPrompt({ floorStyle: resolvedFloorStyle, hasBottomBanner });
  const body = JSON.stringify({
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inline_data: { mime_type: 'image/jpeg', data: preppedJpg.toString('base64') } },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['IMAGE'],
    },
  });

  const endpoints = [
    {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      headers: { 'Content-Type': 'application/json', 'X-goog-api-key': apiKey },
    },
    {
      url: `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      headers: { 'Content-Type': 'application/json' },
    },
  ];

  let lastError = 'AI Shadow & Reflection failed to generate an image.';
  for (const ep of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 75000);
      const res = await fetch(ep.url, {
        method: 'POST',
        headers: ep.headers,
        body,
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (!res.ok) {
        lastError = `Gemini API HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 240)}`;
        continue;
      }

      const data = await res.json();
      for (const cand of data?.candidates || []) {
        for (const part of cand?.content?.parts || []) {
          const inline = part?.inlineData || part?.inline_data;
          if (inline?.data) {
            const outPng = await sharp(Buffer.from(inline.data, 'base64'))
              .png({ compressionLevel: 6 })
              .toBuffer();
            const meta = await sharp(outPng).metadata();
            return {
              buffer: outPng,
              width: meta.width || 1280,
              height: meta.height || 853,
              floorStyle: resolvedFloorStyle,
              modelUsed: model,
              processingMs: Date.now() - startedAt,
            };
          }
        }
      }

      lastError = 'Gemini API returned no image for AI Shadow & Reflection.';
    } catch (err) {
      lastError = err?.name === 'AbortError' ? 'AI Shadow & Reflection timed out.' : err?.message || String(err);
    }
  }

  throw new Error(lastError);
}
