import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { Customer } from '@/models';
import { isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export async function PATCH(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('customers:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid customer ID.' }, { status: 400 });
    }
    await connectDB();
    const body = await request.json();
    const update = {};
    if (typeof body.notes === 'string') update.notes = body.notes.slice(0, 4000);
    if (Array.isArray(body.tags)) update.tags = body.tags.map((t) => String(t).slice(0, 40)).slice(0, 20);
    if (typeof body.company === 'string') update.company = body.company.slice(0, 160);

    const updated = await Customer.findByIdAndUpdate(id, { $set: update }, { new: true }).lean();
    if (!updated) return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    return NextResponse.json({ customer: updated });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}
