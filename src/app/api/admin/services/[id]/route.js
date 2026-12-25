import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { Service } from '@/models';
import { toMoneyString } from '@/lib/money';
import { adminServicePatchSchema } from '@/lib/validators';
import { isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export async function PATCH(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('services:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid service ID.' }, { status: 400 });
    }
    const body = await request.json();
    const parsed = adminServicePatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid service data.' }, { status: 400 });
    }

    const update = { ...parsed.data };
    if (update.startingPrice !== undefined) {
      update.startingPrice = toMoneyString(update.startingPrice);
    }

    await connectDB();
    const updated = await Service.findByIdAndUpdate(id, { $set: update }, { new: true }).lean();
    if (!updated) return NextResponse.json({ error: 'Service not found' }, { status: 404 });
    return NextResponse.json({ service: updated });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}

export async function DELETE(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('services:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid service ID.' }, { status: 400 });
    }
    await connectDB();
    await Service.findByIdAndDelete(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}
