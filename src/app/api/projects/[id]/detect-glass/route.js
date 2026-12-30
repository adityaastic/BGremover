import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { requireCustomer } from '@/lib/customer-auth';
import { persistFileBuffer } from '@/lib/storage';
import { segmentCarGlassMask } from '@/lib/car-glass-segmenter';
import { DEFAULT_MATERIAL } from '@/lib/studio-presets';
import { isValidObjectId, verifySameOrigin } from '@/lib/security';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function fetchStoredBuffer(url) {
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

/**
 * On-demand & automatic AI glass mask generation/repair for any existing car project.
 * Called automatically when opening an older car project missing `glassMaskUrl`,
 * or manually via "Re-detect AI Glass" in the Glass tool panel.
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
    if (!project.originalUrl || !project.cutoutUrl) {
      return NextResponse.json({ error: 'Project has no uploaded vehicle image yet.' }, { status: 400 });
    }

    const [origBuf, cutBuf] = await Promise.all([
      fetchStoredBuffer(project.originalUrl),
      fetchStoredBuffer(project.cutoutUrl),
    ]);

    if (!origBuf || !cutBuf) {
      return NextResponse.json({ error: 'Could not read stored project images.' }, { status: 502 });
    }

    const glassRes = await segmentCarGlassMask(origBuf, cutBuf);
    if (!glassRes?.maskPngBuffer || glassRes.glassCoveragePct <= 0.05) {
      return NextResponse.json(
        { ok: false, error: 'No car glass windows were detected in this image.' },
        { status: 422 }
      );
    }

    const stored = await persistFileBuffer({
      buffer: glassRes.maskPngBuffer,
      originalName: `glass_ai_${id}.png`,
      mimeType: 'image/png',
      folder: 'autocut-masks',
    });

    const curMat = project.material?.toObject ? project.material.toObject() : project.material || {};
    project.material = {
      ...DEFAULT_MATERIAL,
      ...curMat,
      glassEnabled: true,
      glassMaskUrl: stored.url,
    };
    await project.save();

    return NextResponse.json({
      ok: true,
      glassMaskUrl: stored.url,
      glassCoveragePct: glassRes.glassCoveragePct,
      processingMs: glassRes.processingMs,
    });
  } catch (err) {
    console.error('Detect car glass error:', err);
    return NextResponse.json(
      { error: err?.message || 'Could not detect car glass mask.' },
      { status: 500 }
    );
  }
}
