import { NextResponse } from 'next/server';
import { z } from 'zod';
import connectDB from '@/lib/db';
import { User } from '@/models';
import {
  verifyPassword,
  signCustomerToken,
  attachCustomerCookie,
  serializeUser,
} from '@/lib/customer-auth';
import { checkRateLimit, verifySameOrigin } from '@/lib/security';

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required.').max(180),
  password: z.string().min(6, 'Password is required.').max(128),
});

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const rl = checkRateLimit(request, { key: 'customer_login', limit: 25, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many login attempts. Please wait a few minutes.' },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    await connectDB();
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid credentials.' },
        { status: 400, headers: rl.headers }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const user = await User.findOne({ email, status: 'active' });
    if (!user || !user.passwordHash) {
      return NextResponse.json(
        { error: 'Invalid email or password.' },
        { status: 401, headers: rl.headers }
      );
    }

    const ok = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!ok) {
      return NextResponse.json(
        { error: 'Invalid email or password.' },
        { status: 401, headers: rl.headers }
      );
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = await signCustomerToken(user);
    const res = NextResponse.json(
      { ok: true, user: serializeUser(user) },
      { headers: rl.headers }
    );
    attachCustomerCookie(res, token);
    return res;
  } catch (err) {
    console.error('Customer login error:', err);
    return NextResponse.json({ error: 'Authentication failed.' }, { status: 500 });
  }
}
