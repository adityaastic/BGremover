import { NextResponse } from 'next/server';
import { requireCustomer } from '@/lib/customer-auth';
import { getJobProgress } from '@/lib/bg-remover';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const jobId = String(searchParams.get('jobId') || '').trim().slice(0, 64);
  if (!jobId) {
    return NextResponse.json({ error: 'Missing jobId parameter.' }, { status: 400 });
  }

  const progress = getJobProgress(jobId);
  if (!progress) {
    return NextResponse.json({
      ok: true,
      progress: {
        status: 'pending',
        stage: 'uploading',
        percent: 5,
        detail: 'Uploading image for validation...',
      },
    });
  }

  return NextResponse.json({ ok: true, progress });
}
