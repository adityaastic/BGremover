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
  generateTransparentGlassCutoutWithGemini,
  renderAiShadowAndReflectionWithGemini,
} from '@/lib/gemini-studio';
import { compositeVehicleImage } from '@/lib/compositor';
import { DEFAULT_MATERIAL, DEFAULT_REALISM } from '@/lib/studio-presets';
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

    const mode =
      body.mode === 'ai-shadow-reflection'
        ? 'ai-shadow-reflection'
        : body.mode === 'flat-relight'
          ? 'flat-relight'
          : 'layered-cutout';
    const backgroundType = body.backgroundType || project.backgroundType || 'preset';
    const effectiveBgType = backgroundType === 'transparent' ? 'preset' : backgroundType;
    const backgroundId = body.backgroundId || project.backgroundId || 'kia-lallier-vimont';
    const backgroundColor = body.backgroundColor || body.bgColor || '#FFFFFF';
    const customBackgroundUrl = body.customBackgroundUrl || project.customBackgroundUrl || '';
    const removeRoofExtras = body.removeRoofExtras !== false;
    const floorReflection = Boolean(body.floorReflection);
    const floorStyle = ['auto', 'epoxy', 'dark-gloss', 'matte'].includes(body.floorStyle)
      ? body.floorStyle
      : 'auto';
    const glassStyle = ['clear', 'factory', 'privacy'].includes(body.glassStyle) ? body.glassStyle : 'factory';

    // MODE 1 ('ai-shadow-reflection'):
    // Renders photorealistic AI studio floor shadow + glossy reflection (~9s) directly on the user's
    // EXACT current resized, moved, rotated, flipped transparent-glass car on their chosen backdrop!
    if (mode === 'ai-shadow-reflection') {
      if (!project.cutoutUrl) {
        return NextResponse.json({ error: 'Vehicle cutout not ready yet.' }, { status: 400 });
      }
      const presetMeta = effectiveBgType === 'preset' ? getBuiltinBackgroundById(backgroundId) : null;
      const curBranding = body.branding || project.branding || null;
      const hasBottomBanner =
        presetMeta?.category === 'Dealership' || Boolean(curBranding?.enabled && curBranding?.bannerEnabled);
      const curMaterial = {
        ...DEFAULT_MATERIAL,
        ...(project.material?.toObject ? project.material.toObject() : project.material || {}),
        ...(body.material || {}),
      };
      const curTransform = body.transform || project.transform || { x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 };
      const curBgTransform = body.bgTransform || project.bgTransform || { x: 0, y: 0, scale: 1 };

      // Build clean shadowless staged composite at user's EXACT size/position/flip/backdrop
      const staged = await compositeVehicleImage({
        cutoutUrl: project.cutoutUrl,
        backgroundType: effectiveBgType,
        backgroundId,
        bgColor: backgroundColor,
        bgTransform: curBgTransform,
        customBackgroundUrl,
        transform: curTransform,
        realism: {
          ...DEFAULT_REALISM,
          shadowIntensity: 0,
          reflectionIntensity: 0,
          colorReflectionIntensity: 0,
          lightReflectionIntensity: 0,
        },
        material: curMaterial,
        branding: curBranding,
        quality: 'hd',
        format: 'jpeg',
        qualityPct: 94,
      });

      const rendered = await renderAiShadowAndReflectionWithGemini({
        stagedCompositeBuffer: staged.buffer,
        floorStyle,
        hasBottomBanner,
      });

      const stored = await persistFileBuffer({
        buffer: rendered.buffer,
        originalName: `ai_shadow_refl_${id}.png`,
        mimeType: 'image/png',
        folder: 'autocut-renders',
      });

      project.finalUrl = stored.url;
      project.backgroundType = effectiveBgType;
      project.backgroundId = effectiveBgType === 'preset' ? backgroundId : '';
      project.bgColor = backgroundColor;
      project.transform = curTransform;
      if (effectiveBgType === 'custom' && customBackgroundUrl) {
        project.customBackgroundUrl = customBackgroundUrl;
      }
      await project.save();

      return NextResponse.json({
        ok: true,
        mode: 'ai-shadow-reflection',
        finalUrl: stored.url,
        floorStyle: rendered.floorStyle,
        width: rendered.width,
        height: rendered.height,
        processingMs: rendered.processingMs,
        modelUsed: rendered.modelUsed,
      });
    }

    const origBuf = await fetchStoredBuffer(project.originalUrl);
    if (!origBuf) {
      return NextResponse.json({ error: 'Could not read stored original car photo.' }, { status: 502 });
    }

    // DEFAULT MODE ('layered-cutout'):
    // Upgrades the vehicle layer itself into a true Transparent-Glass Master PNG via Gemini Chroma-Glass + BiRefNet
    // so Car & Background NEVER get merged — Size, Move, Rotate, Flip, Shadow, Reflection, Tint & BG Switch stay 100% live!
    if (mode === 'layered-cutout') {
      const cutRes = await generateTransparentGlassCutoutWithGemini(origBuf, {
        removeRoofExtras,
      });

      const cutoutStored = await persistFileBuffer({
        buffer: cutRes.pngBuffer,
        originalName: `ai_glass_cutout_${id}.png`,
        mimeType: 'image/png',
        folder: 'autocut-cutouts',
      });

      let glassMaskUrl = '';
      if (cutRes.glassMaskPngBuffer) {
        const maskStored = await persistFileBuffer({
          buffer: cutRes.glassMaskPngBuffer,
          originalName: `ai_glass_mask_${id}.png`,
          mimeType: 'image/png',
          folder: 'autocut-masks',
        });
        glassMaskUrl = maskStored.url;
      }

      const curMat = project.material?.toObject ? project.material.toObject() : project.material || {};
      project.cutoutUrl = cutoutStored.url;
      project.cutoutStoredName = cutoutStored.storedName;
      project.cutoutStorageProvider = cutoutStored.provider;
      project.width = cutRes.width;
      project.height = cutRes.height;
      project.modelUsed = cutRes.modelId;
      project.material = {
        ...DEFAULT_MATERIAL,
        ...curMat,
        glassEnabled: true,
        glassMaskUrl: glassMaskUrl || curMat.glassMaskUrl || '',
        glassSource: 'chroma-cutout',
        frontGlassTint: 42,
        rearGlassTint: 58,
      };
      await project.save();

      return NextResponse.json({
        ok: true,
        mode: 'layered-cutout',
        cutoutUrl: cutoutStored.url,
        glassMaskUrl: project.material.glassMaskUrl,
        glassSource: 'chroma-cutout',
        width: cutRes.width,
        height: cutRes.height,
        processingMs: cutRes.processingMs,
        modelUsed: cutRes.modelId,
      });
    }

    const presetMeta = effectiveBgType === 'preset' ? getBuiltinBackgroundById(backgroundId) : null;
    const hasBottomBanner = presetMeta?.category === 'Dealership';

    const bgBuf = await resolveBackgroundBufferForGemini({
      backgroundType: effectiveBgType,
      backgroundId,
      backgroundColor,
      customBackgroundUrl,
    });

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
      mode: 'flat-relight',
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
