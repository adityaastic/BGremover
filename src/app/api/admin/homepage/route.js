import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { WebsiteSetting } from '@/models';
import {
  DEFAULT_HOMEPAGE_CONTENT,
  mergeHomepageContent,
} from '@/lib/homepage-content';
import { stripMongoOperators, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdmin('content:read');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const doc = await WebsiteSetting.findOne({ key: 'global' })
      .select('homepageContent updatedAt')
      .lean();
    return NextResponse.json({
      ok: true,
      content: mergeHomepageContent(doc?.homepageContent || null),
      defaults: DEFAULT_HOMEPAGE_CONTENT,
      updatedAt: doc?.updatedAt || null,
    });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}

export async function PUT(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('content:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const body = stripMongoOperators(await request.json());
    const incoming = body?.content || body;
    const merged = mergeHomepageContent(incoming);

    const updated = await WebsiteSetting.findOneAndUpdate(
      { key: 'global' },
      { $set: { homepageContent: merged } },
      { upsert: true, new: true }
    ).lean();

    return NextResponse.json({
      ok: true,
      content: mergeHomepageContent(updated?.homepageContent || merged),
      updatedAt: updated?.updatedAt || new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}

export async function DELETE(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('content:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    await WebsiteSetting.findOneAndUpdate(
      { key: 'global' },
      { $set: { homepageContent: null } },
      { upsert: true }
    );
    return NextResponse.json({
      ok: true,
      content: DEFAULT_HOMEPAGE_CONTENT,
    });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}
