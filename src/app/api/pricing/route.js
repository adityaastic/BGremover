import { NextResponse } from 'next/server';
import { getPricingCatalog } from '@/lib/data';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const categories = await getPricingCatalog();
    return NextResponse.json({ categories });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || 'Failed to load pricing catalog' },
      { status: 500 }
    );
  }
}
