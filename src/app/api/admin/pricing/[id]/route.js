import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { Pricing } from '@/models';
import { toMoneyString } from '@/lib/money';
import { isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export async function PATCH(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('pricing:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid pricing ID.' }, { status: 400 });
    }
    await connectDB();
    const body = await request.json();
    const update = {};
    if (body.name !== undefined) update.name = String(body.name).trim().slice(0, 140);
    if (body.description !== undefined) update.description = String(body.description).trim().slice(0, 400);
    if (body.unitPrice !== undefined) {
      const price = Number(body.unitPrice);
      if (!Number.isFinite(price) || price <= 0 || price > 100000) {
        return NextResponse.json({ error: 'Unit price must be between $0.01 and $100,000.' }, { status: 400 });
      }
      update.unitPrice = toMoneyString(price);
    }
    if (body.unitLabel !== undefined) update.unitLabel = String(body.unitLabel).trim().slice(0, 40);
    if (body.categoryId !== undefined && isValidObjectId(body.categoryId)) update.categoryId = body.categoryId;
    if (body.sortOrder !== undefined) update.sortOrder = Number(body.sortOrder) || 0;
    if (body.isActive !== undefined) update.isActive = Boolean(body.isActive);

    const updated = await Pricing.findByIdAndUpdate(id, { $set: update }, { new: true }).lean();
    if (!updated) return NextResponse.json({ error: 'Pricing item not found' }, { status: 404 });
    return NextResponse.json({ item: updated });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}

export async function DELETE(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('pricing:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid pricing ID.' }, { status: 400 });
    }
    await connectDB();
    await Pricing.findByIdAndDelete(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}
