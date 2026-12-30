import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { requireCustomer } from '@/lib/customer-auth';
import { isValidObjectId } from '@/lib/security';

export const dynamic = 'force-dynamic';

/**
 * Same-origin authenticated asset proxy for the Canvas-based Manual Mask Correction tool.
 * Avoids cross-origin canvas tainting when assets are stored on Cloudflare R2 / S3 without CORS headers.
 */
export async function GET(request, context) {
  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid project ID.' }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const rawKind = searchParams.get('kind');
  const kind =
    rawKind === 'original'
      ? 'original'
      : rawKind === 'background'
        ? 'background'
        : rawKind === 'glassmask'
          ? 'glassmask'
          : rawKind === 'final'
            ? 'final'
            : 'cutout';

  await connectDB();
  const project = await Project.findOne({ _id: id, userId: auth.user.id }).lean();
  if (!project) {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }

  const url =
    kind === 'original'
      ? project.originalUrl
      : kind === 'background'
        ? project.customBackgroundUrl
        : kind === 'glassmask'
          ? project.material?.glassMaskUrl || project.material?.materialMaskUrl || ''
          : kind === 'final'
            ? project.finalUrl || ''
            : project.cutoutUrl;
  if (!url) {
    return NextResponse.json({ error: 'Asset not available.' }, { status: 404 });
  }

  try {
    let buffer;
    let contentType = kind === 'cutout' || kind === 'glassmask' ? 'image/png' : 'image/jpeg';

    if (url.startsWith('/api/uploads/')) {
      const cleanRel = decodeURIComponent(url.replace(/^\/api\/uploads\//, '').split('?')[0]);
      const uploadRoot = path.resolve(process.cwd(), process.env.LOCAL_UPLOAD_DIR || 'uploads');
      const filePath = path.resolve(uploadRoot, cleanRel);
      if (!filePath.startsWith(uploadRoot + path.sep)) {
        return NextResponse.json({ error: 'Invalid path.' }, { status: 400 });
      }
      buffer = await fs.readFile(filePath);
    } else if (/^https?:\/\//i.test(url)) {
      const res = await fetch(url);
      if (!res.ok) {
        return NextResponse.json({ error: 'Upstream image fetch failed.' }, { status: 502 });
      }
      contentType = res.headers.get('content-type') || contentType;
      buffer = Buffer.from(await res.arrayBuffer());
    } else {
      return NextResponse.json({ error: 'Unsupported asset URL.' }, { status: 400 });
    }

    const hasVersionToken = Boolean(searchParams.get('v'));
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': hasVersionToken
          ? 'private, max-age=3600, immutable'
          : 'private, max-age=60',
      },
    });
  } catch (err) {
    console.error('Asset proxy error:', err);
    return NextResponse.json({ error: 'Failed to load asset.' }, { status: 500 });
  }
}
