import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { Customer } from '@/models';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdmin('customers:read');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const customers = await Customer.find().sort({ lastActivityAt: -1 }).lean();
    return NextResponse.json({ customers });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
