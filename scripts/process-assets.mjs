import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';

const ARTIFACT_DIR =
  'C:\\Users\\Administrator\\.gemini\\antigravity\\brain\\5a457b7c-c712-4818-9fa7-3e6aee86e608';
const OUT_DIR = path.resolve(process.cwd(), 'public', 'images', 'showcase');

async function findGeneratedFile(prefix) {
  try {
    const files = await fs.readdir(ARTIFACT_DIR);
    const match = files.find((f) => f.startsWith(prefix) && /\.(jpg|jpeg|png|webp)$/i.test(f));
    return match ? path.join(ARTIFACT_DIR, match) : null;
  } catch {
    return null;
  }
}

function buildFallbackSvg({ title, subtitle, bg1, bg2, accent, shapeType }) {
  const shapes = {
    ecommerce: `
      <ellipse cx="480" cy="560" rx="220" ry="26" fill="rgba(15,23,42,0.18)"/>
      <rect x="290" y="330" width="380" height="210" rx="48" fill="#1E293B"/>
      <path d="M290 470 Q430 430 670 465 L670 520 Q480 545 290 520 Z" fill="#F8FAFC"/>
      <circle cx="560" cy="400" r="44" fill="${accent}" opacity="0.9"/>
      <rect x="340" y="370" width="140" height="18" rx="9" fill="#94A3B8"/>
      <rect x="340" y="405" width="100" height="14" rx="7" fill="#CBD5E1"/>
    `,
    ghost: `
      <ellipse cx="480" cy="590" rx="165" ry="20" fill="rgba(15,23,42,0.14)"/>
      <path d="M360 190 L435 160 L480 235 L525 160 L600 190 L670 350 L600 385 L575 300 L585 565 L375 565 L385 300 L360 385 L290 350 Z" fill="#1E3A5F" stroke="#0F172A" stroke-width="4"/>
      <path d="M435 160 L480 250 L525 160 Q480 185 435 160 Z" fill="#334155"/>
      <circle cx="480" cy="340" r="8" fill="#E2E8F0"/>
      <circle cx="480" cy="400" r="8" fill="#E2E8F0"/>
      <circle cx="480" cy="460" r="8" fill="#E2E8F0"/>
    `,
    automotive: `
      <rect x="0" y="440" width="960" height="280" fill="#0F172A"/>
      <ellipse cx="480" cy="545" rx="340" ry="26" fill="rgba(0,0,0,0.65)"/>
      <path d="M175 470 L250 370 Q340 305 510 305 Q640 305 725 380 L790 420 Q810 445 805 490 L165 490 Q155 480 175 470 Z" fill="#CBD5E1"/>
      <path d="M300 375 Q370 322 505 322 Q600 322 665 375 Z" fill="#1E293B"/>
      <circle cx="295" cy="495" r="54" fill="#0F172A" stroke="#94A3B8" stroke-width="10"/>
      <circle cx="295" cy="495" r="22" fill="#E2E8F0"/>
      <circle cx="675" cy="495" r="54" fill="#0F172A" stroke="#94A3B8" stroke-width="10"/>
      <circle cx="675" cy="495" r="22" fill="#E2E8F0"/>
      <rect x="745" y="425" width="46" height="14" rx="7" fill="${accent}"/>
    `,
  };

  return Buffer.from(`
    <svg width="960" height="720" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1}"/>
          <stop offset="100%" stop-color="${bg2}"/>
        </linearGradient>
      </defs>
      <rect width="960" height="720" fill="url(#g)"/>
      ${shapes[shapeType] || shapes.ecommerce}
      <text x="48" y="675" font-family="Arial, sans-serif" font-size="20" fill="#64748B" font-weight="600">${title} — ${subtitle}</text>
    </svg>
  `);
}

async function createBeforeAfterPair(sourceBuffer, slug, width, height, mode = 'editorial') {
  const afterPath = path.join(OUT_DIR, `${slug}-after.jpg`);
  const beforePath = path.join(OUT_DIR, `${slug}-before.jpg`);

  // Studio Retouched "After" — crisp, vivid, clean balanced exposure
  await sharp(sourceBuffer)
    .resize(width, height, { fit: 'cover', position: 'centre' })
    .modulate({ brightness: 1.04, saturation: 1.14 })
    .sharpen({ sigma: 1.1 })
    .jpeg({ quality: 88, mozjpeg: true })
    .toFile(afterPath);

  // Raw Unedited "Before" — authentic raw-camera look: flatter contrast, muted saturation, slight color cast, soft edges, subtle raw studio haze/vignette
  const rawTintSvg = Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="vig" cx="50%" cy="50%" r="65%">
          <stop offset="45%" stop-color="rgba(120,108,88,0.10)"/>
          <stop offset="100%" stop-color="rgba(35,30,22,0.42)"/>
        </radialGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="${
        mode === 'whitebg' ? 'rgba(182, 174, 158, 0.28)' : 'rgba(148, 134, 108, 0.22)'
      }"/>
      <rect width="${width}" height="${height}" fill="url(#vig)"/>
      ${
        mode === 'whitebg'
          ? `<circle cx="${Math.round(width * 0.18)}" cy="${Math.round(height * 0.24)}" r="3" fill="rgba(90,85,78,0.45)"/>
             <circle cx="${Math.round(width * 0.82)}" cy="${Math.round(height * 0.31)}" r="2.5" fill="rgba(90,85,78,0.45)"/>
             <circle cx="${Math.round(width * 0.74)}" cy="${Math.round(height * 0.78)}" r="3" fill="rgba(90,85,78,0.4)"/>`
          : ''
      }
    </svg>
  `);

  await sharp(sourceBuffer)
    .resize(width, height, { fit: 'cover', position: 'centre' })
    .modulate({ brightness: 0.84, saturation: 0.58, hue: mode === 'whitebg' ? -6 : 8 })
    .linear(0.84, 18)
    .blur(0.75)
    .composite([{ input: rawTintSvg, blend: 'over' }])
    .jpeg({ quality: 84 })
    .toFile(beforePath);

  console.log(`Generated pair: ${slug}-before.jpg & ${slug}-after.jpg`);
}

async function run() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  const specs = [
    {
      slug: 'hero',
      prefix: 'hero_fashion',
      width: 840,
      height: 1050,
      mode: 'editorial',
      fallback: {
        title: 'Editorial Fashion',
        subtitle: 'Color & Skin Retouching',
        bg1: '#1F2937',
        bg2: '#111827',
        accent: '#00D4AA',
        shapeType: 'ecommerce',
      },
    },
    {
      slug: 'fashion',
      prefix: 'hero_fashion',
      width: 960,
      height: 720,
      mode: 'editorial',
      fallback: {
        title: 'Fashion & Beauty',
        subtitle: 'Editorial Retouching',
        bg1: '#1F2937',
        bg2: '#111827',
        accent: '#00D4AA',
        shapeType: 'ecommerce',
      },
    },
    {
      slug: 'real-estate',
      prefix: 'real_estate_interior',
      width: 960,
      height: 720,
      mode: 'editorial',
      fallback: {
        title: 'Real Estate HDR',
        subtitle: 'Twilight Sky & Blending',
        bg1: '#1E293B',
        bg2: '#0F172A',
        accent: '#60A5FA',
        shapeType: 'ecommerce',
      },
    },
    {
      slug: 'clipping',
      prefix: 'jewelry_clipping',
      width: 960,
      height: 720,
      mode: 'whitebg',
      fallback: {
        title: 'Jewelry & Clipping Path',
        subtitle: 'Multi-Path Isolation',
        bg1: '#FFFFFF',
        bg2: '#F1F5F9',
        accent: '#00D4AA',
        shapeType: 'ecommerce',
      },
    },
    {
      slug: 'ecommerce',
      prefix: 'ecommerce_product',
      width: 960,
      height: 720,
      mode: 'whitebg',
      fallback: {
        title: 'E-Commerce Product',
        subtitle: 'Background Removal & Shadows',
        bg1: '#FFFFFF',
        bg2: '#F8FAFC',
        accent: '#00D4AA',
        shapeType: 'ecommerce',
      },
    },
    {
      slug: 'ghost-mannequin',
      prefix: 'ghost_mannequin',
      width: 960,
      height: 720,
      mode: 'whitebg',
      fallback: {
        title: 'Ghost Mannequin',
        subtitle: '3D Hollowman Neck Joint',
        bg1: '#FFFFFF',
        bg2: '#F1F5F9',
        accent: '#00D4AA',
        shapeType: 'ghost',
      },
    },
    {
      slug: 'automotive',
      prefix: 'automotive_car',
      width: 960,
      height: 720,
      mode: 'editorial',
      fallback: {
        title: 'Automotive Studio',
        subtitle: 'Complete Cut &amp; Showroom Swap',
        bg1: '#334155',
        bg2: '#0F172A',
        accent: '#00D4AA',
        shapeType: 'automotive',
      },
    },
  ];

  for (const spec of specs) {
    const foundPath = await findGeneratedFile(spec.prefix);
    let buf;
    if (foundPath) {
      buf = await fs.readFile(foundPath);
      console.log(`Using generated asset for ${spec.slug}: ${path.basename(foundPath)}`);
    } else {
      buf = buildFallbackSvg(spec.fallback);
      console.log(`Using vector studio asset for ${spec.slug}`);
    }
    await createBeforeAfterPair(buf, spec.slug, spec.width, spec.height, spec.mode);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
