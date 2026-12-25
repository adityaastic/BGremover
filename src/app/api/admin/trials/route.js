import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { TrialRequest } from '@/models';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAdmin('trials:read');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const query = status && status !== 'all' ? { status } : {};

    const trials = await TrialRequest.find(query)
      .populate('uploadedFiles')
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({ trials });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
