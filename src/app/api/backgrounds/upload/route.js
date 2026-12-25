import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { requireCustomer } from '@/lib/customer-auth';
import { getExtension, persistFileBuffer } from '@/lib/storage';
import { checkRateLimit, isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';

const ALLOWED_BG_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_BG_BYTES = 15 * 1024 * 1024; // 15 MB

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const rl = checkRateLimit(request, { key: 'bg_upload', limit: 40, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many uploads. Please wait.' }, { status: 429, headers: rl.headers });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('image') || formData.get('file');
    const projectId = String(formData.get('projectId') || '').trim();

    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Background image file is required.' }, { status: 400 });
    }

    const ext = getExtension(file.name);
    if (!ALLOWED_BG_EXTS.includes(ext)) {
      return NextResponse.json(
        { error: 'Only JPG, PNG, and WEBP background images are supported.' },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_BG_BYTES) {
      return NextResponse.json(
        { error: 'Background image must be between 1 byte and 15 MB.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const stored = await persistFileBuffer({
      buffer,
      originalName: file.name,
      mimeType: file.type || 'image/jpeg',
      folder: 'autocut-backgrounds',
    });

    if (projectId && isValidObjectId(projectId)) {
      await connectDB();
      await Project.findOneAndUpdate(
        { _id: projectId, userId: auth.user.id },
        {
          $set: {
            backgroundType: 'custom',
            backgroundId: '',
            customBackgroundUrl: stored.url,
            customBackgroundStoredName: stored.storedName,
            customBackgroundStorageProvider: stored.provider,
          },
        }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        background: {
          url: stored.url,
          storedName: stored.storedName,
          provider: stored.provider,
          sizeBytes: stored.sizeBytes,
        },
      },
      { status: 201, headers: rl.headers }
    );
  } catch (err) {
    console.error('Custom background upload error:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Background upload failed.') },
      { status: err.message?.includes('signature') ? 400 : 500 }
    );
  }
}
