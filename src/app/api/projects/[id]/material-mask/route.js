import { NextResponse } from 'next/server';
import sharp from 'sharp';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { requireCustomer } from '@/lib/customer-auth';
import { persistFileBuffer } from '@/lib/storage';
import { isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

const MAX_MASK_BYTES = 15 * 1024 * 1024;

/**
 * Non-destructive Transparency (Glass) / Reflection (Chrome) Mask Persistence:
 * Saves the painted mask PNG separately from the original and cutout images.
 */
export async function POST(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireCustomer();
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid project ID.' }, { status: 400 });
  }

  try {
    await connectDB();
    const project = await Project.findOne({ _id: id, userId: auth.user.id });
    if (!project) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

    const formData = await request.formData();
    const file = formData.get('mask') || formData.get('image');
    const mode = String(formData.get('mode') || 'glass');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Missing mask PNG.' }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_MASK_BYTES) {
      return NextResponse.json({ error: 'Mask file must be under 15 MB.' }, { status: 400 });
    }

    const rawBuf = Buffer.from(await file.arrayBuffer());
    const cleanPng = await sharp(rawBuf).ensureAlpha().png({ compressionLevel: 7 }).toBuffer();

    const stored = await persistFileBuffer({
      buffer: cleanPng,
      originalName: `material_mask_${id}.png`,
      mimeType: 'image/png',
      folder: 'autocut-masks',
    });

    const prevMat = project.material?.toObject ? project.material.toObject() : project.material || {};
    const nextMode = ['opaque', 'glass', 'chrome'].includes(mode) ? mode : 'glass';

    project.material = {
      ...prevMat,
      ...(nextMode === 'glass'
        ? {
            glassEnabled: true,
            glassMaskUrl: stored.url,
          }
        : {
            mode: nextMode,
            materialMaskUrl: stored.url,
          }),
    };
    await project.save();

    return NextResponse.json({
      ok: true,
      materialMaskUrl: stored.url,
      glassMaskUrl: nextMode === 'glass' ? stored.url : prevMat.glassMaskUrl || '',
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Failed to save transparency/reflection mask.') },
      { status: 500 }
    );
  }
}
