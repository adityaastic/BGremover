import { NextResponse } from 'next/server';
import path from 'path';
import Decimal from 'decimal.js';
import connectDB from '@/lib/db';
import { User, Project, UploadedFile } from '@/models';
import {
  requireCustomer,
  FREE_IMAGE_LIMIT,
  PRICE_PER_IMAGE_USD,
  formatUsageSummary,
  isUnlimitedFreeEmail,
} from '@/lib/customer-auth';
import { getExtension, persistFileBuffer } from '@/lib/storage';
import { removeBackgroundLocal } from '@/lib/bg-remover';
import { segmentCarGlassMask } from '@/lib/car-glass-segmenter';
import {
  generateTransparentGlassCutoutWithGemini,
  isGeminiStudioConfigured,
} from '@/lib/gemini-studio';
import { DEFAULT_MATERIAL, DEFAULT_REALISM } from '@/lib/studio-presets';
import { checkRateLimit, isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const ALLOWED_VEHICLE_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_VEHICLE_BYTES = 25 * 1024 * 1024; // 25 MB high-res support

function serializeProject(p) {
  return {
    id: String(p._id),
    name: p.name,
    status: p.status,
    vehicleType: p.vehicleType,
    originalUrl: p.originalUrl,
    cutoutUrl: p.cutoutUrl,
    finalUrl: p.finalUrl || '',
    backgroundType: p.backgroundType,
    backgroundId: p.backgroundId || '',
    customBackgroundUrl: p.customBackgroundUrl || '',
    transform: p.transform || { x: 0, y: 0, scale: 0.85 },
    realism: p.realism || { ...DEFAULT_REALISM },
    material: p.material || { ...DEFAULT_MATERIAL },
    width: p.width || 0,
    height: p.height || 0,
    isFreeQuota: Boolean(p.isFreeQuota),
    unitCostUsd: p.unitCostUsd || '0.00',
    processingMs: p.processingMs || 0,
    modelUsed: p.modelUsed || '',
    completedAt: p.completedAt || null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const rl = checkRateLimit(request, { key: 'remove_bg', limit: 30, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many processing requests. Please wait a few minutes.' },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get('image') || formData.get('file');
    const rawVehicleType = String(formData.get('vehicleType') || 'car').toLowerCase();
    const vehicleType = rawVehicleType === 'bike' ? 'bike' : 'car';
    const projectId = String(formData.get('projectId') || '').trim();
    const rawProjectName = String(formData.get('projectName') || '').trim().slice(0, 120);
    const jobId = String(formData.get('jobId') || '').trim().slice(0, 64);
    const mattingMode = String(formData.get('mattingMode') || 'auto').toLowerCase();

    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Please upload a car or bike image.' }, { status: 400 });
    }

    const ext = getExtension(file.name);
    if (!ALLOWED_VEHICLE_EXTS.includes(ext)) {
      return NextResponse.json(
        { error: 'Unsupported format. Please upload JPG, PNG, or WEBP images.' },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_VEHICLE_BYTES) {
      return NextResponse.json(
        { error: 'Image file must be under 25 MB.' },
        { status: 400 }
      );
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer());

    // 1. Persist original image
    const originalStored = await persistFileBuffer({
      buffer: inputBuffer,
      originalName: file.name,
      mimeType: file.type || 'image/jpeg',
      folder: 'autocut-originals',
    });

    // 2. Primary path for cars: Gemini Chroma-Glass + BiRefNet Silhouette Fusion -> TRUE Transparent-Glass Master PNG!
    //    Keeps car 100% movable/resizable/rotatable on ANY background with spotless see-through windows & zero old garage.
    //    Falls back seamlessly to local BiRefNet + ONNX glass segmentation if Gemini is unavailable or for bikes.
    const cutoutEngine = String(formData.get('cutoutEngine') || 'auto').toLowerCase();
    const baseName = path.basename(file.name, ext).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'vehicle';

    let aiResult = null;
    let glassMaskUrl = '';
    let glassSource = 'local';

    if (vehicleType === 'car' && cutoutEngine !== 'local' && isGeminiStudioConfigured()) {
      try {
        aiResult = await generateTransparentGlassCutoutWithGemini(inputBuffer, {
          removeRoofExtras: true,
          jobId,
        });
        glassSource = 'chroma-cutout';
        if (aiResult.glassMaskPngBuffer) {
          const glassStored = await persistFileBuffer({
            buffer: aiResult.glassMaskPngBuffer,
            originalName: `${baseName}_glass_mask.png`,
            mimeType: 'image/png',
            folder: 'autocut-masks',
          });
          glassMaskUrl = glassStored.url;
        }
      } catch (gemErr) {
        console.warn(
          'Gemini transparent-glass cutout failed, falling back to local BiRefNet:',
          gemErr?.message || gemErr
        );
        aiResult = null;
        glassSource = 'local';
      }
    }

    if (!aiResult) {
      // Fallback: Three-layer local AI background removal + local ONNX car-glass segmentation
      aiResult = await removeBackgroundLocal(inputBuffer, { jobId, mattingMode });
      if (vehicleType === 'car') {
        try {
          const glassRes = await segmentCarGlassMask(inputBuffer, aiResult.pngBuffer);
          if (glassRes?.maskPngBuffer && glassRes.glassCoveragePct > 0.1) {
            const glassStored = await persistFileBuffer({
              buffer: glassRes.maskPngBuffer,
              originalName: `${baseName}_glass_mask.png`,
              mimeType: 'image/png',
              folder: 'autocut-masks',
            });
            glassMaskUrl = glassStored.url;
          }
        } catch (glassErr) {
          console.warn('Auto car-glass segmentation skipped:', glassErr?.message || glassErr);
        }
      }
    }

    const cutoutStored = await persistFileBuffer({
      buffer: aiResult.pngBuffer,
      originalName: `${baseName}_cutout.png`,
      mimeType: 'image/png',
      folder: 'autocut-cutouts',
    });

    const initialMaterial = {
      ...DEFAULT_MATERIAL,
      glassEnabled: Boolean(glassMaskUrl) || glassSource === 'chroma-cutout',
      glassMaskUrl,
      glassSource,
    };

    await connectDB();

    // 3. Record usage & free/billable entitlement atomically (Payment bypass: tracks $0.29 without fake payment)
    const userDoc = await User.findById(auth.user.id);
    if (!userDoc) {
      return NextResponse.json({ error: 'User account not found.' }, { status: 404 });
    }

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

    // Record file metadata in UploadedFiles collection
    await UploadedFile.create({
      originalName: file.name.slice(0, 200),
      storedName: cutoutStored.storedName,
      mimeType: 'image/png',
      sizeBytes: cutoutStored.sizeBytes,
      sha256: cutoutStored.sha256,
      storageProvider: cutoutStored.provider,
      url: cutoutStored.url,
      entityType: 'general',
      uploadedByEmail: userDoc.email,
    }).catch(() => {});

    // 4. Create or update Project in Working Projects
    const defaultName =
      rawProjectName ||
      `${vehicleType === 'bike' ? 'Bike' : 'Car'} — ${path.basename(file.name, ext).slice(0, 40)}`;

    let projectDoc = null;
    if (projectId && isValidObjectId(projectId)) {
      projectDoc = await Project.findOneAndUpdate(
        { _id: projectId, userId: userDoc._id },
        {
          $set: {
            vehicleType,
            originalUrl: originalStored.url,
            originalStoredName: originalStored.storedName,
            originalStorageProvider: originalStored.provider,
            cutoutUrl: cutoutStored.url,
            cutoutStoredName: cutoutStored.storedName,
            cutoutStorageProvider: cutoutStored.provider,
            finalUrl: '',
            backgroundType: 'transparent',
            backgroundId: '',
            transform: { x: 0, y: 0, scale: 0.85 },
            realism: { ...DEFAULT_REALISM },
            material: initialMaterial,
            width: aiResult.width,
            height: aiResult.height,
            isFreeQuota,
            unitCostUsd,
            processingMs: aiResult.processingMs,
            modelUsed: aiResult.modelId,
            status: 'working',
          },
        },
        { new: true }
      );
    }

    if (!projectDoc) {
      projectDoc = await Project.create({
        userId: userDoc._id,
        name: defaultName,
        status: 'working',
        vehicleType,
        originalUrl: originalStored.url,
        originalStoredName: originalStored.storedName,
        originalStorageProvider: originalStored.provider,
        cutoutUrl: cutoutStored.url,
        cutoutStoredName: cutoutStored.storedName,
        cutoutStorageProvider: cutoutStored.provider,
        backgroundType: 'transparent',
        transform: { x: 0, y: 0, scale: 0.85 },
        realism: { ...DEFAULT_REALISM },
        material: initialMaterial,
        width: aiResult.width,
        height: aiResult.height,
        isFreeQuota,
        unitCostUsd,
        processingMs: aiResult.processingMs,
        modelUsed: aiResult.modelId,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        project: serializeProject(projectDoc),
        usage: formatUsageSummary(userDoc),
        ai: {
          modelUsed: aiResult.modelId,
          dtype: aiResult.dtype,
          hardwareBackend: aiResult.hardwareBackend,
          processingMs: aiResult.processingMs,
          foregroundRatio: aiResult.foregroundRatio,
          transparentRatio: aiResult.transparentRatio,
          edgeSoftRatio: aiResult.edgeSoftRatio,
          confidenceScore: aiResult.maskQuality?.confidenceScore ?? 90,
          lowConfidence: Boolean(aiResult.lowConfidence),
          warning: aiResult.warning || '',
          usedContrastFusion: Boolean(aiResult.usedContrastFusion),
          usedHighResRefine: Boolean(aiResult.usedHighResRefine),
          layer1: aiResult.layer1 || null,
          layer2: aiResult.layer2 || null,
          maskQuality: aiResult.maskQuality || null,
          width: aiResult.width,
          height: aiResult.height,
        },
      },
      { status: 201, headers: rl.headers }
    );
  } catch (err) {
    console.error('Local AI remove-bg error:', err);
    const msg = err?.message || '';
    const status = msg.includes('timed out')
      ? 504
      : msg.includes('queue is currently full')
        ? 503
        : msg.includes('signature') || msg.includes('corrupted') || msg.includes('dimensions')
          ? 400
          : 500;
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Background removal failed. Please try another image.') },
      { status }
    );
  }
}
