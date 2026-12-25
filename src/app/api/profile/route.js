import { NextResponse } from 'next/server';
import { z } from 'zod';
import connectDB from '@/lib/db';
import { User } from '@/models';
import { requireCustomer, serializeUser } from '@/lib/customer-auth';
import { verifySameOrigin } from '@/lib/security';

export const dynamic = 'force-dynamic';

const profilePatchSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(120),
  company: z.string().trim().max(160).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  country: z.string().trim().max(80).optional().default(''),
});

export async function GET() {
  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  return NextResponse.json({ ok: true, user: auth.user });
}

export async function PATCH(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    await connectDB();
    const body = await request.json();
    const parsed = profilePatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid profile data.' },
        { status: 400 }
      );
    }

    const updated = await User.findByIdAndUpdate(
      auth.user.id,
      {
        $set: {
          name: parsed.data.name,
          company: parsed.data.company,
          phone: parsed.data.phone,
          country: parsed.data.country,
        },
      },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, user: serializeUser(updated) });
  } catch (err) {
    console.error('Profile update error:', err);
    return NextResponse.json({ error: 'Failed to update profile.' }, { status: 500 });
  }
}
