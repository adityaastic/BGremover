import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { getAdminSession } from '@/lib/auth';
import { verifyUploadSignature } from '@/lib/security';

// Raster images safe for sandboxed preview; SVG explicitly excluded to prevent Stored XSS
const RASTER_MIME_MAP = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const ATTACHMENT_MIME_MAP = {
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.psd': 'image/vnd.adobe.photoshop',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
};

export async function GET(request, context) {
  try {
    const params = await context.params;
    const segments = params?.path || [];
    if (!Array.isArray(segments) || segments.length === 0 || segments.length > 3) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    // Reject path traversal segments upfront
    for (const seg of segments) {
      if (!seg || seg.includes('..') || seg.includes('\\') || seg.includes('\0')) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    const relativeStored = segments.join('/');
    const { searchParams } = new URL(request.url);
    const sig = searchParams.get('sig');
    const exp = searchParams.get('exp');

    // Require either a valid HMAC signed URL token OR an authenticated Admin session
    const hasValidSig = verifyUploadSignature(relativeStored, sig, exp);
    if (!hasValidSig) {
      const session = await getAdminSession({ verifyInDb: true });
      if (!session) {
        return NextResponse.json(
          { error: 'Unauthorized: signed access token or admin session required.' },
          { status: 401 }
        );
      }
    }

    const uploadRoot = path.resolve(process.cwd(), process.env.LOCAL_UPLOAD_DIR || 'uploads');
    const resolvedPath = path.resolve(uploadRoot, ...segments);

    if (!resolvedPath.startsWith(uploadRoot + path.sep)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const buffer = await fs.readFile(resolvedPath);
    const ext = path.extname(resolvedPath).toLowerCase();
    const isSafeRaster = Boolean(RASTER_MIME_MAP[ext]);
    const contentType = RASTER_MIME_MAP[ext] || ATTACHMENT_MIME_MAP[ext] || 'application/octet-stream';
    const filename = path.basename(resolvedPath).replace(/[^a-zA-Z0-9._-]/g, '_');

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': isSafeRaster
          ? `inline; filename="${filename}"`
          : `attachment; filename="${filename}"`,
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }
}
