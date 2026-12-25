import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { TrialRequest } from '@/models';
import { adminTrialPatchSchema } from '@/lib/validators';
import { isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export async function PATCH(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('trials:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid trial ID.' }, { status: 400 });
    }
    const body = await request.json();
    const parsed = adminTrialPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid input.' }, { status: 400 });
    }

    await connectDB();
    const updated = await TrialRequest.findByIdAndUpdate(id, { $set: parsed.data }, { new: true })
      .populate('uploadedFiles')
      .lean();
    if (!updated) return NextResponse.json({ error: 'Trial request not found' }, { status: 404 });
    return NextResponse.json({ trial: updated });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}

export async function DELETE(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('trials:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid trial ID.' }, { status: 400 });
    }
    await connectDB();
    await TrialRequest.findByIdAndDelete(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}
