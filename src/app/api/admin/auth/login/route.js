import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { AdminUser } from '@/models';
import { loginSchema } from '@/lib/validators';
import { verifyPassword, signAdminToken, SESSION_COOKIE_NAME, ROLE_PERMISSIONS } from '@/lib/auth';
import { checkRateLimit, verifySameOrigin } from '@/lib/security';

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const rl = checkRateLimit(request, { key: 'admin_login', limit: 10, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many login attempts. Please wait 15 minutes before trying again.' },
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
    const admin = await AdminUser.findOne({ email, isActive: true });
    if (!admin) {
      return NextResponse.json(
        { error: 'Invalid email or password.' },
        { status: 401, headers: rl.headers }
      );
    }

    const ok = await verifyPassword(parsed.data.password, admin.passwordHash);
    if (!ok) {
      return NextResponse.json(
        { error: 'Invalid email or password.' },
        { status: 401, headers: rl.headers }
      );
    }

    admin.lastLoginAt = new Date();
    await admin.save();

    const token = await signAdminToken(admin);
    const res = NextResponse.json(
      {
        ok: true,
        admin: {
          id: String(admin._id),
          name: admin.name,
          email: admin.email,
          role: admin.role,
          permissions: ROLE_PERMISSIONS[admin.role] || [],
        },
      },
      { headers: rl.headers }
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production' && process.env.ALLOW_INSECURE_COOKIE !== 'true',
      path: '/',
      maxAge: 60 * 60 * 12,
    });

    return res;
  } catch (err) {
    console.error('Admin login error:', err);
    return NextResponse.json({ error: 'Authentication failed.' }, { status: 500 });
  }
}
