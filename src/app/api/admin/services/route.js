import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { Service } from '@/models';
import { toMoneyString } from '@/lib/money';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdmin('services:read');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const services = await Service.find()
      .populate('categoryId', 'name slug')
      .sort({ sortOrder: 1 })
      .lean();
    return NextResponse.json({ services });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  const auth = await requireAdmin('services:write');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const body = await request.json();
    const slug =
      body.slug ||
      body.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    const created = await Service.create({
      categoryId: body.categoryId,
      title: body.title,
      slug,
      navLabel: body.navLabel || body.title,
      badge: body.badge || '24-HOUR TURNAROUND',
      startingPrice: toMoneyString(body.startingPrice || '0.50'),
      priceRangeLabel: body.priceRangeLabel || `From $${toMoneyString(body.startingPrice || '0.50')}/Image`,
      shortDescription: body.shortDescription || '',
      heroHeadline: body.heroHeadline || body.title,
      heroHighlight: body.heroHighlight || `From $${toMoneyString(body.startingPrice || '0.50')}/Image`,
      heroSubtitle: body.heroSubtitle || body.shortDescription || '',
      beforeImage: body.beforeImage || '/images/showcase/ecommerce-before.jpg',
      afterImage: body.afterImage || '/images/showcase/ecommerce-after.jpg',
      showOnHomepage: Boolean(body.showOnHomepage),
      isActive: body.isActive !== false,
      sortOrder: Number(body.sortOrder) || 99,
      seo: body.seo || {},
    });
    return NextResponse.json({ service: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
