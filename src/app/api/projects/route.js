import { NextResponse } from 'next/server';
import { z } from 'zod';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { requireCustomer } from '@/lib/customer-auth';
import { verifySameOrigin } from '@/lib/security';

export const dynamic = 'force-dynamic';

const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required.').max(140),
  vehicleType: z.enum(['car', 'bike']).default('car'),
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
    customBackgroundUrl: p.customBackgroundUrl || '',
    transform: p.transform || { x: 0, y: 0, scale: 0.85 },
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

export async function GET(request) {
  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const vehicleType = searchParams.get('vehicleType');

    const query = { userId: auth.user.id };
    if (status === 'working' || status === 'completed') query.status = status;
    if (vehicleType === 'car' || vehicleType === 'bike') query.vehicleType = vehicleType;

    const docs = await Project.find(query).sort({ updatedAt: -1 }).limit(100).lean();
    const projects = docs.map(serializeProject);

    return NextResponse.json({
      ok: true,
      projects,
      working: projects.filter((p) => p.status === 'working'),
      completed: projects.filter((p) => p.status === 'completed'),
      usage: auth.user.usage,
    });
  } catch (err) {
    console.error('List projects error:', err);
    return NextResponse.json({ error: 'Failed to load projects.' }, { status: 500 });
  }
}

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    await connectDB();
    const body = await request.json();
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid project input.' },
        { status: 400 }
      );
    }

    const doc = await Project.create({
      userId: auth.user.id,
      name: parsed.data.name,
      vehicleType: parsed.data.vehicleType,
      status: 'working',
      backgroundType: 'transparent',
      transform: { x: 0, y: 0, scale: 0.85 },
    });

    return NextResponse.json({ ok: true, project: serializeProject(doc) }, { status: 201 });
  } catch (err) {
    console.error('Create project error:', err);
    return NextResponse.json({ error: 'Failed to create project.' }, { status: 500 });
  }
}
