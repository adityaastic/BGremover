import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { Pricing, ServiceCategory } from '@/models';
import { toMoneyString } from '@/lib/money';
import { isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdmin('pricing:read');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const [categories, items] = await Promise.all([
      ServiceCategory.find().sort({ sortOrder: 1 }).lean(),
      Pricing.find().populate('categoryId', 'name slug').sort({ sortOrder: 1 }).lean(),
    ]);
    return NextResponse.json({ categories, items });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const auth = await requireAdmin('pricing:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const body = await request.json();
    if (!body.name || !isValidObjectId(body.categoryId) || body.unitPrice === undefined) {
      return NextResponse.json({ error: 'Name, valid category, and unitPrice are required.' }, { status: 400 });
    }
    const priceNum = Number(body.unitPrice);
    if (!Number.isFinite(priceNum) || priceNum <= 0 || priceNum > 100000) {
      return NextResponse.json({ error: 'Unit price must be between $0.01 and $100,000.' }, { status: 400 });
    }
    const slug =
      (body.slug ? String(body.slug) : String(body.name))
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') + `-${Date.now().toString(36)}`;

    const created = await Pricing.create({
      categoryId: body.categoryId,
      name: String(body.name).trim().slice(0, 140),
      slug,
      description: String(body.description || '').trim().slice(0, 400),
      unitPrice: toMoneyString(priceNum),
      unitLabel: String(body.unitLabel || '/ image').trim().slice(0, 40),
      defaultQuantity: Number(body.defaultQuantity) || 10,
      sortOrder: Number(body.sortOrder) || 99,
      isActive: body.isActive !== false,
    });
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}
