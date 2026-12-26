import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { User } from '@/models';
import { requireCustomer, normalizeBranding } from '@/lib/customer-auth';
import { verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireCustomer();
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  return NextResponse.json({
    ok: true,
    branding: auth.user.branding || normalizeBranding(),
  });
}

export async function PUT(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireCustomer();
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await request.json();
    const cleaned = normalizeBranding(body?.branding || body);

    await connectDB();
    const userDoc = await User.findByIdAndUpdate(
      auth.user.id,
      {
        $set: {
          'branding.enabled': cleaned.enabled,
          'branding.logoUrl': cleaned.logoUrl,
          'branding.logoPosition': cleaned.logoPosition,
          'branding.logoScale': cleaned.logoScale,
          'branding.logoOpacity': cleaned.logoOpacity,
          'branding.customText': cleaned.customText,
          'branding.bannerEnabled': cleaned.bannerEnabled,
          'branding.dealershipName': cleaned.dealershipName,
          'branding.website': cleaned.website,
          'branding.phone': cleaned.phone,
          'branding.accentColor': cleaned.accentColor,
        },
      },
      { new: true }
    ).lean();

    return NextResponse.json({
      ok: true,
      branding: normalizeBranding(userDoc?.branding || cleaned),
    });
  } catch (err) {
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Could not save branding settings.') },
      { status: 500 }
    );
  }
}
