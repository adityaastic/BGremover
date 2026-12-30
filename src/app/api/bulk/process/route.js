import { NextResponse } from 'next/server';
import path from 'path';
import sharp from 'sharp';
import Decimal from 'decimal.js';
import connectDB from '@/lib/db';
import { User, Project, UploadedFile } from '@/models';
import {
  requireCustomer,
  FREE_IMAGE_LIMIT,
  PRICE_PER_IMAGE_USD,
  formatUsageSummary,
  isUnlimitedFreeEmail,
  normalizeBranding,
} from '@/lib/customer-auth';
import { getExtension, persistFileBuffer } from '@/lib/storage';
import { removeBackgroundLocal } from '@/lib/bg-remover';
import { segmentCarGlassMask } from '@/lib/car-glass-segmenter';
import { compositeVehicleImage } from '@/lib/compositor';
import {
  isGeminiStudioConfigured,
  resolveBackgroundBufferForGemini,
  renderCarInStudioWithGemini,
} from '@/lib/gemini-studio';
import { getBuiltinBackgroundById } from '@/lib/backgrounds';
import { DEFAULT_MATERIAL, DEFAULT_REALISM } from '@/lib/studio-presets';
import { checkRateLimit, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const ALLOWED_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_BYTES = 25 * 1024 * 1024;

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const auth = await requireCustomer();
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const rl = checkRateLimit(request, { key: 'bulk_process', limit: 60, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit reached for bulk processing. Please wait a few minutes.' },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get('image') || formData.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Missing vehicle image file.' }, { status: 400 });
    }

    const ext = getExtension(file.name);
    if (!ALLOWED_EXTS.includes(ext)) {
      return NextResponse.json({ error: 'Unsupported format. Use JPG, PNG, or WEBP.' }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'File must be under 25 MB.' }, { status: 400 });
    }

    const vehicleType = String(formData.get('vehicleType') || 'car').toLowerCase() === 'bike' ? 'bike' : 'car';
    const backgroundType = ['transparent', 'preset', 'solid', 'custom'].includes(String(formData.get('backgroundType')))
      ? String(formData.get('backgroundType'))
      : 'preset';
    const backgroundId = String(formData.get('backgroundId') || 'kia-lallier-vimont').slice(0, 80);
    const bgColor = String(formData.get('bgColor') || '#FFFFFF').slice(0, 16);
    const customBackgroundUrl = String(formData.get('customBackgroundUrl') || '').slice(0, 1000);
    const batchId = String(formData.get('batchId') || `batch_${Date.now()}`).slice(0, 64);
    const jobId = String(formData.get('jobId') || '').slice(0, 64);
    const rawFmt = String(formData.get('format') || 'jpeg').toLowerCase();
    const requestedFormat = ['png', 'webp', 'jpeg'].includes(rawFmt) ? rawFmt : 'jpeg';
    const outputWidth = Math.max(0, Math.min(4096, Number(formData.get('outputWidth') || 0)));
    const outputHeight = Math.max(0, Math.min(4096, Number(formData.get('outputHeight') || 0)));
    const qualityPct = Math.max(50, Math.min(100, Number(formData.get('qualityPct') || 92)));
    const engineMode = String(formData.get('engineMode') || 'local').toLowerCase() === 'gemini' ? 'gemini' : 'local';
    const removeRoofExtras = String(formData.get('removeRoofExtras') ?? 'true').toLowerCase() !== 'false';

    let transform = { x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 };
    try {
      const parsedT = JSON.parse(String(formData.get('transform') || '{}'));
      transform = {
        x: Math.max(-0.5, Math.min(0.5, Number(parsedT.x ?? 0))),
        y: Math.max(-0.5, Math.min(0.5, Number(parsedT.y ?? 0))),
        scale: Math.max(0.25, Math.min(1.6, Number(parsedT.scale ?? 0.85))),
        flipX: Boolean(parsedT.flipX),
        rotate: Math.max(-180, Math.min(180, Number(parsedT.rotate ?? 0))),
      };
    } catch {}

    let realism = { ...DEFAULT_REALISM };
    try {
      const parsedR = JSON.parse(String(formData.get('realism') || '{}'));
      realism = { ...realism, ...parsedR };
    } catch {}

    let material = { ...DEFAULT_MATERIAL };
    try {
      const parsedM = JSON.parse(String(formData.get('material') || 'null'));
      if (parsedM && typeof parsedM === 'object') material = { ...material, ...parsedM };
    } catch {}

    let branding = normalizeBranding(auth.user.branding);
    const rawBranding = formData.get('branding');
    if (rawBranding) {
      try {
        branding = normalizeBranding(JSON.parse(String(rawBranding)));
      } catch {}
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer());

    // 1. Persist original
    const originalStored = await persistFileBuffer({
      buffer: inputBuffer,
      originalName: file.name,
      mimeType: file.type || 'image/jpeg',
      folder: 'autocut-originals',
    });

    const baseName =
      path.basename(file.name, ext).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'vehicle';

    // Optional fast-path: Direct Gemini AI Studio Render (skips slow local CPU BiRefNet + glass matting!)
    let geminiRendered = null;
    if (engineMode === 'gemini' && backgroundType !== 'transparent' && isGeminiStudioConfigured()) {
      try {
        const bgBuf = await resolveBackgroundBufferForGemini({
          backgroundType,
          backgroundId,
          backgroundColor: bgColor,
          customBackgroundUrl,
        });
        const presetMeta = backgroundType === 'preset' ? getBuiltinBackgroundById(backgroundId) : null;
        geminiRendered = await renderCarInStudioWithGemini({
          originalCarBuffer: inputBuffer,
          backgroundBuffer: bgBuf,
          options: {
            removeRoofExtras,
            floorReflection: Number(realism?.reflectionIntensity || 0) > 15,
            glassStyle: 'factory',
            hasBottomBanner: presetMeta?.category === 'Dealership',
          },
        });
      } catch (gemErr) {
        console.warn('Bulk Gemini AI Studio failed, falling back to local engine:', gemErr?.message || gemErr);
      }
    }

    let aiResult = null;
    let cutoutStored = null;
    let glassMaskBuffer = null;
    let glassMaskUrl = '';

    if (!geminiRendered) {
      // 2. Run Three-Layer Local AI Background Removal
      aiResult = await removeBackgroundLocal(inputBuffer, { jobId });
      cutoutStored = await persistFileBuffer({
        buffer: aiResult.pngBuffer,
        originalName: `${baseName}_cutout.png`,
        mimeType: 'image/png',
        folder: 'autocut-cutouts',
      });

      // 2B. Dedicated ONNX Automotive Glass Segmentation for see-through windows in bulk mode
      if (vehicleType === 'car' && material?.glassEnabled !== false) {
        try {
          const glassRes = await segmentCarGlassMask(inputBuffer, aiResult.pngBuffer);
          if (glassRes?.maskPngBuffer && glassRes.glassCoveragePct > 0.1) {
            glassMaskBuffer = glassRes.maskPngBuffer;
            const glassStored = await persistFileBuffer({
              buffer: glassRes.maskPngBuffer,
              originalName: `${baseName}_glass_mask.png`,
              mimeType: 'image/png',
              folder: 'autocut-masks',
            });
            glassMaskUrl = glassStored.url;
          }
        } catch (glassErr) {
          console.warn('Bulk auto car-glass segmentation skipped:', glassErr?.message || glassErr);
        }
      }
    }

    const finalMaterial = {
      ...DEFAULT_MATERIAL,
      ...(material || {}),
      glassMaskUrl,
    };

    await connectDB();
    const userDoc = await User.findById(auth.user.id);
    if (!userDoc) return NextResponse.json({ error: 'User not found.' }, { status: 404 });

    const unlimited = isUnlimitedFreeEmail(userDoc.email);
    const isFreeQuota = unlimited || Number(userDoc.freeImagesUsed || 0) < FREE_IMAGE_LIMIT;
    const unitCostUsd = isFreeQuota ? '0.00' : PRICE_PER_IMAGE_USD;

    if (unlimited) {
      userDoc.billableImagesCount = 0;
      userDoc.billableAmountUsd = '0.00';
    } else if (isFreeQuota) {
      userDoc.freeImagesUsed = Number(userDoc.freeImagesUsed || 0) + 1;
    } else {
      userDoc.billableImagesCount = Number(userDoc.billableImagesCount || 0) + 1;
      userDoc.billableAmountUsd = new Decimal(userDoc.billableImagesCount)
        .mul(PRICE_PER_IMAGE_USD)
        .toFixed(2);
    }
    userDoc.totalImagesProcessed = Number(userDoc.totalImagesProcessed || 0) + 1;
    await userDoc.save();

    // 3. Render consistent showroom composite (either Gemini AI Studio or local compositor)
    const exportQuality = unlimited || !isFreeQuota ? 'hd' : '500kb';
    let rendered;
    if (geminiRendered) {
      let pipe = sharp(geminiRendered.buffer);
      if (outputWidth > 0 && outputHeight > 0) {
        pipe = pipe.resize(outputWidth, outputHeight, { fit: 'cover' });
      }
      const fmt = requestedFormat === 'png' ? 'png' : requestedFormat === 'webp' ? 'webp' : 'jpeg';
      let buf =
        fmt === 'png'
          ? await pipe.png({ compressionLevel: 7 }).toBuffer()
          : fmt === 'webp'
            ? await pipe.webp({ quality: qualityPct }).toBuffer()
            : await pipe.jpeg({ quality: qualityPct, mozjpeg: true }).toBuffer();
      if (exportQuality === '500kb' && buf.length > 500 * 1024) {
        buf = await sharp(geminiRendered.buffer)
          .resize(1280, 1280, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 78, mozjpeg: true })
          .toBuffer();
      }
      const m = await sharp(buf).metadata();
      rendered = {
        buffer: buf,
        width: m.width || geminiRendered.width,
        height: m.height || geminiRendered.height,
        mimeType: fmt === 'png' ? 'image/png' : fmt === 'webp' ? 'image/webp' : 'image/jpeg',
        ext: fmt === 'png' ? 'png' : fmt === 'webp' ? 'webp' : 'jpg',
      };
    } else {
      rendered = await compositeVehicleImage({
        cutoutUrl: cutoutStored.url,
        cutoutBuffer: aiResult.pngBuffer,
        glassMaskBuffer,
        backgroundType,
        backgroundId,
        bgColor,
        customBackgroundUrl,
        transform,
        realism,
        material: finalMaterial,
        branding,
        quality: exportQuality,
        format: backgroundType === 'transparent' ? (requestedFormat === 'webp' ? 'webp' : 'png') : requestedFormat,
        outputWidth,
        outputHeight,
        qualityPct,
      });
    }

    const finalStored = await persistFileBuffer({
      buffer: rendered.buffer,
      originalName: `${baseName}_final.${rendered.ext}`,
      mimeType: rendered.mimeType,
      folder: 'autocut-finals',
    });

    await UploadedFile.create({
      originalName: file.name.slice(0, 200),
      storedName: finalStored.storedName,
      mimeType: rendered.mimeType,
      sizeBytes: finalStored.sizeBytes,
      sha256: finalStored.sha256,
      storageProvider: finalStored.provider,
      url: finalStored.url,
      entityType: 'general',
      uploadedByEmail: userDoc.email,
    }).catch(() => {});

    const projectDoc = await Project.create({
      userId: userDoc._id,
      name: `${vehicleType === 'bike' ? 'Bike' : 'Car'} — ${path.basename(file.name, ext).slice(0, 40)}`,
      status: 'working',
      vehicleType,
      batchId,
      originalUrl: originalStored.url,
      originalStoredName: originalStored.storedName,
      originalStorageProvider: originalStored.provider,
      cutoutUrl: cutoutStored?.url || finalStored.url,
      cutoutStoredName: cutoutStored?.storedName || finalStored.storedName,
      cutoutStorageProvider: cutoutStored?.provider || finalStored.provider,
      finalUrl: finalStored.url,
      finalStoredName: finalStored.storedName,
      finalStorageProvider: finalStored.provider,
      backgroundType,
      backgroundId,
      customBackgroundUrl,
      transform,
      realism,
      material: finalMaterial,
      branding,
      width: rendered.width,
      height: rendered.height,
      isFreeQuota,
      unitCostUsd,
      processingMs: geminiRendered?.processingMs || aiResult?.processingMs || 0,
      modelUsed: geminiRendered?.modelUsed || aiResult?.modelId || '',
    });

    return NextResponse.json(
      {
        ok: true,
        project: {
          id: String(projectDoc._id),
          name: projectDoc.name,
          status: projectDoc.status,
          vehicleType: projectDoc.vehicleType,
          batchId: projectDoc.batchId,
          originalUrl: projectDoc.originalUrl,
          cutoutUrl: projectDoc.cutoutUrl,
          finalUrl: projectDoc.finalUrl,
          width: projectDoc.width,
          height: projectDoc.height,
          quality: exportQuality,
          fileBytes: rendered.buffer.length,
          processingMs: projectDoc.processingMs,
          layer2Mode: geminiRendered ? 'gemini-ai-studio' : aiResult?.layer2?.mode || 'hard-edge-refinement',
        },
        usage: formatUsageSummary(userDoc),
      },
      { status: 201, headers: rl.headers }
    );
  } catch (err) {
    console.error('Bulk process error:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Bulk image processing failed.') },
      { status: 500 }
    );
  }
}
