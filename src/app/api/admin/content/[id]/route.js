import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin, hashPassword, validatePasswordStrength } from '@/lib/auth';
import {
  Testimonial,
  Faq,
  CaseStudy,
  BlogPost,
  ServiceCategory,
  AdminUser,
} from '@/models';
import { isValidObjectId, stripMongoOperators, verifySameOrigin, safeErrorMessage } from '@/lib/security';

const RESOURCES = {
  testimonials: {
    model: Testimonial,
    writePerm: 'content:write',
    allowedFields: ['authorName', 'role', 'company', 'country', 'rating', 'quote', 'platform', 'featured', 'sortOrder', 'isActive'],
  },
  faqs: {
    model: Faq,
    writePerm: 'content:write',
    allowedFields: ['question', 'answer', 'category', 'serviceSlug', 'sortOrder', 'isActive'],
  },
  'case-studies': {
    model: CaseStudy,
    writePerm: 'content:write',
    allowedFields: ['clientName', 'industry', 'country', 'headline', 'summary', 'challenge', 'solution', 'results', 'metrics', 'quote', 'quoteAuthor', 'beforeImage', 'afterImage', 'sortOrder', 'isActive'],
  },
  'blog-posts': {
    model: BlogPost,
    writePerm: 'content:write',
    allowedFields: ['title', 'excerpt', 'content', 'category', 'tags', 'coverImage', 'authorName', 'readingTimeMinutes', 'status', 'seo'],
  },
  categories: {
    model: ServiceCategory,
    writePerm: 'services:write',
    allowedFields: ['name', 'shortName', 'description', 'icon', 'sortOrder', 'isActive'],
  },
  admins: {
    model: AdminUser,
    writePerm: 'admins:write',
    allowedFields: ['name', 'role', 'isActive', 'password'],
  },
};

export async function PATCH(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const { searchParams } = new URL(request.url);
  const resource = searchParams.get('resource');
  const cfg = RESOURCES[resource];
  if (!cfg) return NextResponse.json({ error: 'Unknown resource' }, { status: 400 });

  const auth = await requireAdmin(cfg.writePerm);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid resource ID.' }, { status: 400 });
    }
    const rawBody = stripMongoOperators(await request.json());
    const update = {};
    for (const k of cfg.allowedFields) {
      if (rawBody[k] !== undefined) update[k] = rawBody[k];
    }

    if (resource === 'admins' && update.password) {
      const pwErr = validatePasswordStrength(update.password);
      if (pwErr) return NextResponse.json({ error: pwErr }, { status: 400 });
      update.passwordHash = await hashPassword(update.password);
      delete update.password;
    }

    await connectDB();
    const updated = await cfg.model.findByIdAndUpdate(id, { $set: update }, { new: true }).lean();
    if (!updated) return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    if (resource === 'admins') delete updated.passwordHash;
    return NextResponse.json({ item: updated });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}

export async function DELETE(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }
  const { searchParams } = new URL(request.url);
  const resource = searchParams.get('resource');
  const cfg = RESOURCES[resource];
  if (!cfg) return NextResponse.json({ error: 'Unknown resource' }, { status: 400 });

  const auth = await requireAdmin(cfg.writePerm);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid resource ID.' }, { status: 400 });
    }
    if (resource === 'admins' && id === auth.session.id) {
      return NextResponse.json({ error: 'Cannot delete your own active admin account.' }, { status: 400 });
    }
    await connectDB();
    await cfg.model.findByIdAndDelete(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}
