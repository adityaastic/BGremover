import { NextResponse } from 'next/server';
import { z } from 'zod';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { requireCustomer } from '@/lib/customer-auth';
import { compositeVehicleImage } from '@/lib/compositor';
import { DEFAULT_REALISM } from '@/lib/studio-presets';
import { persistFileBuffer, deletePersistedFile } from '@/lib/storage';
import { isValidObjectId, verifySameOrigin } from '@/lib/security';

export const dynamic = 'force-dynamic';

const patchProjectSchema = z.object({
  name: z.string().trim().min(1).max(140).optional(),
  status: z.enum(['working', 'completed']).optional(),
  vehicleType: z.enum(['car', 'bike']).optional(),
  backgroundType: z.enum(['transparent', 'preset', 'solid', 'custom']).optional(),
  backgroundId: z.string().max(80).optional(),
  bgColor: z.string().max(16).optional(),
  bgTransform: z
    .object({
      x: z.coerce.number().min(-0.35).max(0.35).default(0),
      y: z.coerce.number().min(-0.35).max(0.35).default(0),
      scale: z.coerce.number().min(1).max(2).default(1),
    })
    .optional(),
  customBackgroundUrl: z.string().max(1000).optional(),
  transform: z
    .object({
      x: z.coerce.number().min(-0.5).max(0.5),
      y: z.coerce.number().min(-0.5).max(0.5),
      scale: z.coerce.number().min(0.25).max(1.6),
      flipX: z.boolean().optional().default(false),
      rotate: z.coerce.number().min(-180).max(180).optional().default(0),
    })
    .optional(),
  realism: z.record(z.any()).optional(),
  material: z.record(z.any()).optional(),
  branding: z.record(z.any()).optional(),
  renderFinal: z.boolean().optional(),
});

function serializeProject(p) {
  return {
    id: String(p._id),
    name: p.name,
    status: p.status,
    vehicleType: p.vehicleType,
    originalUrl: p.originalUrl || '',
    cutoutUrl: p.cutoutUrl || '',
    finalUrl: p.finalUrl || '',
    backgroundType: p.backgroundType || 'transparent',
    backgroundId: p.backgroundId || '',
    bgColor: p.bgColor || '#FFFFFF',
    bgTransform: p.bgTransform || { x: 0, y: 0, scale: 1 },
    customBackgroundUrl: p.customBackgroundUrl || '',
    transform: p.transform || { x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 },
    realism: p.realism || { ...DEFAULT_REALISM },
    material: p.material || null,
    branding: p.branding || null,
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

export async function GET(_request, context) {
  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid project ID.' }, { status: 400 });
  }

  await connectDB();
  const project = await Project.findOne({ _id: id, userId: auth.user.id }).lean();
  if (!project) {
    return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, project: serializeProject(project), usage: auth.user.usage });
}

export async function PATCH(request, context) {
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

    const body = await request.json();
    const parsed = patchProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid update payload.' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.name !== undefined) project.name = data.name;
    if (data.vehicleType !== undefined) project.vehicleType = data.vehicleType;
    if (data.backgroundType !== undefined) project.backgroundType = data.backgroundType;
    if (data.backgroundId !== undefined) project.backgroundId = data.backgroundId;
    if (data.bgColor !== undefined) project.bgColor = data.bgColor;
    if (data.bgTransform !== undefined) project.bgTransform = data.bgTransform;
    if (data.customBackgroundUrl !== undefined) project.customBackgroundUrl = data.customBackgroundUrl;
    if (data.transform !== undefined) project.transform = data.transform;
    if (data.realism !== undefined) project.realism = data.realism;
    if (data.material !== undefined) {
      project.material = {
        ...(project.material?.toObject ? project.material.toObject() : project.material || {}),
        ...data.material,
        glassMaskUrl: data.material.glassMaskUrl || project.material?.glassMaskUrl || '',
        glassSource: data.material.glassSource || project.material?.glassSource || 'local',
      };
    }
    if (data.branding !== undefined) project.branding = data.branding;

    if (data.status !== undefined) {
      project.status = data.status;
      project.completedAt = data.status === 'completed' ? new Date() : null;
    }

    // Optionally render and persist a preview/final composite snapshot
    if ((data.renderFinal || data.status === 'completed') && project.cutoutUrl) {
      const rendered = await compositeVehicleImage({
        cutoutUrl: project.cutoutUrl,
        backgroundType: project.backgroundType,
        backgroundId: project.backgroundId,
        bgColor: project.bgColor || '#FFFFFF',
        bgTransform: project.bgTransform || { x: 0, y: 0, scale: 1 },
        customBackgroundUrl: project.customBackgroundUrl,
        transform: project.transform,
        realism: project.realism || { ...DEFAULT_REALISM },
        material: project.material || null,
        branding: project.branding || auth.user.branding || null,
        quality: auth.user.usage?.isUnlimited || !project.isFreeQuota ? 'hd' : '500kb',
        format: project.backgroundType === 'transparent' ? 'png' : 'jpeg',
      });

      const storedFinal = await persistFileBuffer({
        buffer: rendered.buffer,
        originalName: `project_${id}.${rendered.ext}`,
        mimeType: rendered.mimeType,
        folder: 'autocut-finals',
      });

      project.finalUrl = storedFinal.url;
      project.finalStoredName = storedFinal.storedName;
      project.finalStorageProvider = storedFinal.provider;
    }

    await project.save();
    return NextResponse.json({ ok: true, project: serializeProject(project) });
  } catch (err) {
    console.error('Update project error:', err);
    return NextResponse.json({ error: 'Failed to update project.' }, { status: 500 });
  }
}

export async function DELETE(request, context) {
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
    const project = await Project.findOneAndDelete({ _id: id, userId: auth.user.id });
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    // Best-effort cleanup of stored objects
    await Promise.allSettled([
      project.originalStoredName &&
        deletePersistedFile({
          storageProvider: project.originalStorageProvider,
          storedName: project.originalStoredName,
        }),
      project.cutoutStoredName &&
        deletePersistedFile({
          storageProvider: project.cutoutStorageProvider,
          storedName: project.cutoutStoredName,
        }),
      project.finalStoredName &&
        deletePersistedFile({
          storageProvider: project.finalStorageProvider,
          storedName: project.finalStoredName,
        }),
    ]);

    return NextResponse.json({ ok: true, deletedId: id });
  } catch (err) {
    console.error('Delete project error:', err);
    return NextResponse.json({ error: 'Failed to delete project.' }, { status: 500 });
  }
}
