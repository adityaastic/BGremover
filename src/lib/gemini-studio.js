import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import { getBuiltinBackgroundById } from './backgrounds';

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
