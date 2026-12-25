import { NextResponse } from 'next/server';
import { clearCustomerCookie } from '@/lib/customer-auth';
import { verifySameOrigin } from '@/lib/security';

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const res = NextResponse.json({ ok: true });
  clearCustomerCookie(res);
  return res;
}
