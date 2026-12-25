import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { getExtension, persistFileBuffer } from '@/lib/storage';
import { verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

const ALLOWED_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_BYTES = 15 * 1024 * 1024;

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('content:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const formData = await request.formData();
    const file = formData.get('image') || formData.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Please select an image file.' }, { status: 400 });
    }

    const ext = getExtension(file.name);
    if (!ALLOWED_EXTS.includes(ext)) {
      return NextResponse.json({ error: 'Only JPG, PNG, and WEBP images are supported.' }, { status: 400 });
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Image must be under 15 MB.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const stored = await persistFileBuffer({
      buffer,
      originalName: file.name,
      mimeType: file.type || 'image/webp',
      folder: 'homepage-cms',
    });

    return NextResponse.json({ ok: true, url: stored.url }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Failed to upload image.') },
      { status: 500 }
    );
  }
}
