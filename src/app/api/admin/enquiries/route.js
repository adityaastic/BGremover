import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { ContactEnquiry } from '@/models';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdmin('enquiries:read');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const enquiries = await ContactEnquiry.find().sort({ createdAt: -1 }).lean();
    return NextResponse.json({ enquiries });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
