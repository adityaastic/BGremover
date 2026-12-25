import { NextResponse } from 'next/server';
import { z } from 'zod';
import connectDB from '@/lib/db';
import { User } from '@/models';
import { generateResetToken } from '@/lib/customer-auth';
import { sendTransactionalEmail } from '@/lib/mailer';
import { checkRateLimit, verifySameOrigin } from '@/lib/security';

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(180),
});

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const rl = checkRateLimit(request, { key: 'forgot_pw', limit: 10, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many password reset requests. Please try again later.' },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    await connectDB();
    const body = await request.json();
    const parsed = forgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Valid email required.' },
        { status: 400, headers: rl.headers }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const user = await User.findOne({ email, status: 'active' });

    if (user) {
      const { raw, hash } = generateResetToken();
      user.resetPasswordTokenHash = hash;
      user.resetPasswordExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();

      const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
      const resetUrl = `${siteUrl}/reset-password?token=${raw}`;

      await sendTransactionalEmail({
        to: email,
        subject: 'AutoCut Studio — Reset Your Password',
        html: `<p>Hi ${user.name},</p><p>Click the link below to reset your AutoCut Studio password (valid for 1 hour):</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        message:
          'If an account exists for that email, password reset instructions have been sent.',
      },
      { headers: rl.headers }
    );
  } catch (err) {
    console.error('Forgot password error:', err);
    return NextResponse.json({ error: 'Unable to process request.' }, { status: 500 });
  }
}
