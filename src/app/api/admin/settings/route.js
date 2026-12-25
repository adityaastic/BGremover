import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { WebsiteSetting } from '@/models';
import { stripMongoOperators, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

const ALLOWED_TOP_KEYS = [
  'brandName',
  'legalName',
  'tagline',
  'contactEmail',
  'whatsappNumber',
  'location',
  'foundedYear',
  'trustpilotRating',
  'trustpilotUrl',
  'socialLinks',
  'homepage',
  'orderSlaNotice',
  'seo',
];

export async function GET() {
  const auth = await requireAdmin('settings:read');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const settings = await WebsiteSetting.findOne({ key: 'global' }).lean();
    return NextResponse.json({ settings });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}

export async function PUT(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('settings:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const raw = stripMongoOperators(await request.json());
    const safeUpdate = {};
    for (const k of ALLOWED_TOP_KEYS) {
      if (raw[k] !== undefined) safeUpdate[k] = raw[k];
    }

    const updated = await WebsiteSetting.findOneAndUpdate(
      { key: 'global' },
      { $set: safeUpdate },
      { upsert: true, new: true }
    ).lean();
    return NextResponse.json({ settings: updated });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}
