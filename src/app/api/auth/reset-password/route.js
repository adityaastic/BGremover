import { NextResponse } from 'next/server';
import { z } from 'zod';
import connectDB from '@/lib/db';
import { User } from '@/models';
import { hashPassword, hashResetToken } from '@/lib/customer-auth';
import { checkRateLimit, verifySameOrigin } from '@/lib/security';

const resetSchema = z.object({
  token: z.string().trim().min(16, 'Invalid reset token.').max(128),
  password: z.string().min(8, 'New password must be at least 8 characters.').max(128),
});

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const rl = checkRateLimit(request, { key: 'reset_pw', limit: 10, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many attempts.' }, { status: 429, headers: rl.headers });
  }

  try {
    await connectDB();
    const body = await request.json();
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid input.' },
        { status: 400, headers: rl.headers }
      );
    }

    const tokenHash = hashResetToken(parsed.data.token);
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: { $gt: new Date() },
      status: 'active',
    });

    if (!user) {
      return NextResponse.json(
        { error: 'Reset link is invalid or has expired.' },
        { status: 400, headers: rl.headers }
      );
    }

    user.passwordHash = await hashPassword(parsed.data.password);
    user.resetPasswordTokenHash = '';
    user.resetPasswordExpiresAt = null;
    await user.save();

    return NextResponse.json(
      { ok: true, message: 'Password updated successfully. You can now sign in.' },
      { headers: rl.headers }
    );
  } catch (err) {
    console.error('Reset password error:', err);
    return NextResponse.json({ error: 'Failed to reset password.' }, { status: 500 });
  }
}
