import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { requireCustomer } from '@/lib/customer-auth';
import { persistFileBuffer } from '@/lib/storage';
import {
  isGeminiStudioConfigured,
  resolveBackgroundBufferForGemini,
  renderCarInStudioWithGemini,
} from '@/lib/gemini-studio';
import { getBuiltinBackgroundById } from '@/lib/backgrounds';
import { checkRateLimit, isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

async function fetchStoredBuffer(url) {
  if (!url) return null;
  if (url.startsWith('/api/uploads/')) {
    const cleanRel = decodeURIComponent(url.replace(/^\/api\/uploads\//, '').split('?')[0]);
    const uploadRoot = path.resolve(process.cwd(), process.env.LOCAL_UPLOAD_DIR || 'uploads');
    const filePath = path.resolve(uploadRoot, cleanRel);
    if (!filePath.startsWith(uploadRoot + path.sep)) return null;
    return fs.readFile(filePath);
  }
  if (/^https?:\/\//i.test(url)) {
    const res = await fetch(url);
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  }
  return null;
}

/**
 * 1-Click Photorealistic Gemini AI Studio Render:
 * Sends the project's original car photo + selected showroom background to `gemini-2.5-flash-image`
 * so glass, interior transparency, studio paint reflections, and perspective tyre shadows render
 * photorealistically in ~16s with zero distortion, then persists the result to `project.finalUrl`.
 */
export async function POST(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isGeminiStudioConfigured()) {
    return NextResponse.json(
      { error: 'AI Studio (Gemini) is not configured on this server. Add GEMINI_API_KEY in environment.' },
      { status: 503 }
    );
  }

  const rl = checkRateLimit(request, { key: 'ai_studio_render', limit: 25, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many AI Studio requests. Please wait a few minutes.' },
      { status: 429, headers: rl.headers }
    );
  }

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid project ID.' }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    await connectDB();
    const project = await Project.findOne({ _id: id, userId: auth.user.id });
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }
    if (!project.originalUrl) {
      return NextResponse.json({ error: 'Please upload a vehicle photo first.' }, { status: 400 });
    }

    const backgroundType = body.backgroundType || project.backgroundType || 'preset';
    const effectiveBgType = backgroundType === 'transparent' ? 'preset' : backgroundType;
    const backgroundId = body.backgroundId || project.backgroundId || 'kia-lallier-vimont';
    const backgroundColor = body.backgroundColor || '#FFFFFF';
    const customBackgroundUrl = body.customBackgroundUrl || project.customBackgroundUrl || '';
    const removeRoofExtras = body.removeRoofExtras !== false;
    const floorReflection = Boolean(body.floorReflection);
    const glassStyle = ['clear', 'factory', 'privacy'].includes(body.glassStyle) ? body.glassStyle : 'factory';

    const presetMeta = effectiveBgType === 'preset' ? getBuiltinBackgroundById(backgroundId) : null;
    const hasBottomBanner = presetMeta?.category === 'Dealership';

    const [origBuf, bgBuf] = await Promise.all([
      fetchStoredBuffer(project.originalUrl),
      resolveBackgroundBufferForGemini({
        backgroundType: effectiveBgType,
        backgroundId,
        backgroundColor,
        customBackgroundUrl,
      }),
    ]);

    if (!origBuf) {
      return NextResponse.json({ error: 'Could not read stored original car photo.' }, { status: 502 });
    }

    const rendered = await renderCarInStudioWithGemini({
      originalCarBuffer: origBuf,
      backgroundBuffer: bgBuf,
      options: {
        removeRoofExtras,
        floorReflection,
        glassStyle,
        hasBottomBanner,
      },
    });

    const stored = await persistFileBuffer({
      buffer: rendered.buffer,
      originalName: `ai_studio_${id}.png`,
      mimeType: 'image/png',
      folder: 'autocut-renders',
    });

    project.finalUrl = stored.url;
    project.backgroundType = effectiveBgType;
    project.backgroundId = effectiveBgType === 'preset' ? backgroundId : '';
    if (effectiveBgType === 'custom' && customBackgroundUrl) {
      project.customBackgroundUrl = customBackgroundUrl;
    }
    await project.save();

    return NextResponse.json({
      ok: true,
      finalUrl: stored.url,
      width: rendered.width,
      height: rendered.height,
      processingMs: rendered.processingMs,
      modelUsed: rendered.modelUsed,
    });
  } catch (err) {
    console.error('Gemini AI Studio render error:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'AI Studio render failed. Please try again.') },
      { status: 500 }
    );
  }
}
