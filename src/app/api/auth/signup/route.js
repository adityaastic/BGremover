import { NextResponse } from 'next/server';
import { z } from 'zod';
import connectDB from '@/lib/db';
import { User } from '@/models';
import {
  hashPassword,
  signCustomerToken,
  attachCustomerCookie,
  serializeUser,
} from '@/lib/customer-auth';
import { checkRateLimit, verifySameOrigin, safeErrorMessage } from '@/lib/security';

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  company: z.string().trim().max(160).optional().default(''),
});

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const rl = checkRateLimit(request, { key: 'customer_signup', limit: 20, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many signup attempts. Please try again later.' },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    await connectDB();
    const body = await request.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid signup input.' },
        { status: 400, headers: rl.headers }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email already exists. Please sign in.' },
        { status: 409, headers: rl.headers }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await User.create({
      name: parsed.data.name,
      email,
      passwordHash,
      company: parsed.data.company || '',
      status: 'active',
      lastLoginAt: new Date(),
    });

    const token = await signCustomerToken(user);
    const res = NextResponse.json(
      { ok: true, user: serializeUser(user) },
      { status: 201, headers: rl.headers }
    );
    attachCustomerCookie(res, token);
    return res;
  } catch (err) {
    console.error('Signup error:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Unable to create account.') },
      { status: 500 }
    );
  }
}
