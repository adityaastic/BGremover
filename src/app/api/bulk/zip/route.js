import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { requireCustomer } from '@/lib/customer-auth';
import { compositeVehicleImage } from '@/lib/compositor';
import { buildZipBuffer } from '@/lib/zip-builder';
import { isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

async function fetchStoredAsset(url) {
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

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireCustomer();
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await request.json();
    const rawIds = Array.isArray(body?.projectIds) ? body.projectIds : [];
    const validIds = rawIds.filter((id) => isValidObjectId(String(id))).slice(0, 25);
    if (validIds.length === 0) {
      return NextResponse.json({ error: 'No valid projects selected for ZIP download.' }, { status: 400 });
    }

    await connectDB();
    const projects = await Project.find({ _id: { $in: validIds }, userId: auth.user.id }).lean();
    if (projects.length === 0) {
      return NextResponse.json({ error: 'No matching projects found.' }, { status: 404 });
    }

    const entries = [];
    const usedNames = new Set();

    for (const p of projects) {
      let buf = await fetchStoredAsset(p.finalUrl);
      let ext = p.backgroundType === 'transparent' ? 'png' : 'jpg';

      if (!buf && p.cutoutUrl) {
        const rendered = await compositeVehicleImage({
          cutoutUrl: p.cutoutUrl,
          backgroundType: p.backgroundType || 'transparent',
          backgroundId: p.backgroundId || '',
          customBackgroundUrl: p.customBackgroundUrl || '',
          transform: p.transform || { x: 0, y: 0, scale: 0.85, flipX: false },
          realism: p.realism || { shadowIntensity: 75, reflectionIntensity: 35, matchLighting: true },
          branding: p.branding || null,
          quality: auth.user.usage?.isUnlimited || !p.isFreeQuota ? 'hd' : '500kb',
          format: p.backgroundType === 'transparent' ? 'png' : 'jpeg',
        });
        buf = rendered.buffer;
        ext = rendered.ext;
      } else if (buf && p.finalUrl?.toLowerCase().endsWith('.png')) {
        ext = 'png';
      }

      if (!buf) continue;

      let base = (p.name || `vehicle_${String(p._id).slice(-6)}`)
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 48);
      let fileName = `${base}.${ext}`;
      let suffix = 2;
      while (usedNames.has(fileName)) {
        fileName = `${base}_${suffix++}.${ext}`;
      }
      usedNames.add(fileName);
      entries.push({ name: fileName, data: buf });
    }

    if (entries.length === 0) {
      return NextResponse.json({ error: 'No exportable images found in batch.' }, { status: 400 });
    }

    const zipBuf = buildZipBuffer(entries);
    const stamp = new Date().toISOString().slice(0, 10);

    return new NextResponse(zipBuf, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Length': String(zipBuf.length),
        'Content-Disposition': `attachment; filename="tsw_auto_ai_batch_${stamp}.zip"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Bulk ZIP export error:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Failed to build ZIP archive.') },
      { status: 500 }
    );
  }
}
