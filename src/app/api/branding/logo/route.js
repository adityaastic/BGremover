import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { User } from '@/models';
import { requireCustomer, normalizeBranding } from '@/lib/customer-auth';
import { getExtension, persistFileBuffer } from '@/lib/storage';
import { verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

const ALLOWED_EXTS = ['.png', '.webp', '.jpg', '.jpeg'];
const MAX_LOGO_BYTES = 5 * 1024 * 1024;

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireCustomer();
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const formData = await request.formData();
    const file = formData.get('logo') || formData.get('image') || formData.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return NextResponse.json({ error: 'Please select a logo image.' }, { status: 400 });
    }

    const ext = getExtension(file.name);
    if (!ALLOWED_EXTS.includes(ext)) {
      return NextResponse.json(
        { error: 'Logo must be PNG, WEBP, or JPG (transparent PNG recommended).' },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_LOGO_BYTES) {
      return NextResponse.json({ error: 'Logo file must be under 5 MB.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const stored = await persistFileBuffer({
      buffer,
      originalName: file.name,
      mimeType: file.type || 'image/png',
      folder: 'dealership-logos',
    });

    await connectDB();
    const userDoc = await User.findByIdAndUpdate(
      auth.user.id,
      {
        $set: {
          'branding.enabled': true,
          'branding.logoUrl': stored.url,
          'branding.logoStoredName': stored.storedName,
          'branding.logoStorageProvider': stored.provider,
        },
      },
      { new: true }
    ).lean();

    return NextResponse.json(
      {
        ok: true,
        logoUrl: stored.url,
        branding: normalizeBranding(userDoc?.branding),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Logo upload failed.') },
      { status: 500 }
    );
  }
}
