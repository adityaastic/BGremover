import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { requireCustomer } from '@/lib/customer-auth';
import { persistFileBuffer, deletePersistedFile } from '@/lib/storage';
import { isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';
import sharp from 'sharp';

export const dynamic = 'force-dynamic';

/**
 * Saves a manually refined transparent PNG cutout created by the user's
 * optional Restore/Erase Mask Correction brush in the Editor.
 */
export async function POST(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid project ID.' }, { status: 400 });
  }

  try {
    await connectDB();
    const project = await Project.findOne({ _id: id, userId: auth.user.id });
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get('image') || formData.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Refined PNG cutout is required.' }, { status: 400 });
    }

    if (file.size <= 0 || file.size > 30 * 1024 * 1024) {
      return NextResponse.json({ error: 'Refined PNG must be under 30 MB.' }, { status: 400 });
    }

    const rawBuf = Buffer.from(await file.arrayBuffer());
    const meta = await sharp(rawBuf).metadata();
    if (meta.format !== 'png' || !meta.hasAlpha) {
      return NextResponse.json(
        { error: 'Refined mask output must be a valid transparent PNG.' },
        { status: 400 }
      );
    }

    const cleanPng = await sharp(rawBuf).png({ compressionLevel: 7 }).toBuffer();

    const stored = await persistFileBuffer({
      buffer: cleanPng,
      originalName: `refined_${id}.png`,
      mimeType: 'image/png',
      folder: 'autocut-cutouts',
    });

    const oldStoredName = project.cutoutStoredName;
    const oldProvider = project.cutoutStorageProvider;

    project.cutoutUrl = stored.url;
    project.cutoutStoredName = stored.storedName;
    project.cutoutStorageProvider = stored.provider;
    project.width = meta.width || project.width;
    project.height = meta.height || project.height;
    project.finalUrl = '';
    await project.save();

    if (oldStoredName && oldStoredName !== stored.storedName) {
      await deletePersistedFile({ storageProvider: oldProvider, storedName: oldStoredName }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      cutoutUrl: stored.url,
      width: project.width,
      height: project.height,
    });
  } catch (err) {
    console.error('Save refined mask error:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Failed to save refined mask.') },
      { status: 500 }
    );
  }
}
