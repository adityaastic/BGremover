import { NextResponse } from 'next/server';
import { BUILTIN_BACKGROUNDS } from '@/lib/backgrounds';

export async function GET() {
  return NextResponse.json({ backgrounds: BUILTIN_BACKGROUNDS });
}
