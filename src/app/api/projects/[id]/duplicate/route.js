import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { requireCustomer } from '@/lib/customer-auth';
import { isValidObjectId, verifySameOrigin } from '@/lib/security';

export const dynamic = 'force-dynamic';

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
    const src = await Project.findOne({ _id: id, userId: auth.user.id }).lean();
    if (!src) return NextResponse.json({ error: 'Project not found.' }, { status: 404 });

    const copy = await Project.create({
      userId: auth.user.id,
      name: `${src.name.slice(0, 120)} (Copy)`,
      status: 'working',
      vehicleType: src.vehicleType,
      originalUrl: src.originalUrl || '',
      cutoutUrl: src.cutoutUrl || '',
      finalUrl: src.finalUrl || '',
      backgroundType: src.backgroundType || 'transparent',
      backgroundId: src.backgroundId || '',
      bgColor: src.bgColor || '#FFFFFF',
      bgTransform: src.bgTransform || { x: 0, y: 0, scale: 1 },
      customBackgroundUrl: src.customBackgroundUrl || '',
      transform: src.transform || { x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 },
      realism: src.realism || undefined,
      material: src.material || undefined,
      branding: src.branding || undefined,
      width: src.width || 0,
      height: src.height || 0,
      isFreeQuota: Boolean(src.isFreeQuota),
      unitCostUsd: '0.00',
      modelUsed: src.modelUsed || '',
    });

    return NextResponse.json(
      {
        ok: true,
        project: {
          id: String(copy._id),
          name: copy.name,
          status: copy.status,
          vehicleType: copy.vehicleType,
          originalUrl: copy.originalUrl,
          cutoutUrl: copy.cutoutUrl,
          finalUrl: copy.finalUrl,
          backgroundType: copy.backgroundType,
          backgroundId: copy.backgroundId,
          isFreeQuota: Boolean(copy.isFreeQuota),
          unitCostUsd: copy.unitCostUsd,
          createdAt: copy.createdAt,
          updatedAt: copy.updatedAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Duplicate project error:', err);
    return NextResponse.json({ error: 'Failed to duplicate project.' }, { status: 500 });
  }
}
