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
import { stripMongoOperators, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

const RESOURCES = {
  testimonials: {
    model: Testimonial,
    readPerm: 'content:read',
    writePerm: 'content:write',
    sort: { sortOrder: 1 },
    allowedFields: ['authorName', 'role', 'company', 'country', 'rating', 'quote', 'platform', 'featured', 'sortOrder', 'isActive'],
  },
  faqs: {
    model: Faq,
    readPerm: 'content:read',
    writePerm: 'content:write',
    sort: { sortOrder: 1 },
    allowedFields: ['question', 'answer', 'category', 'serviceSlug', 'sortOrder', 'isActive'],
  },
  'case-studies': {
    model: CaseStudy,
    readPerm: 'content:read',
    writePerm: 'content:write',
    sort: { sortOrder: 1 },
    allowedFields: ['clientName', 'slug', 'industry', 'country', 'headline', 'summary', 'challenge', 'solution', 'results', 'metrics', 'quote', 'quoteAuthor', 'beforeImage', 'afterImage', 'sortOrder', 'isActive'],
  },
  'blog-posts': {
    model: BlogPost,
    readPerm: 'content:read',
    writePerm: 'content:write',
    sort: { publishedAt: -1 },
    allowedFields: ['title', 'slug', 'excerpt', 'content', 'category', 'tags', 'coverImage', 'authorName', 'readingTimeMinutes', 'status', 'publishedAt', 'seo'],
  },
  categories: {
    model: ServiceCategory,
    readPerm: 'services:read',
    writePerm: 'services:write',
    sort: { sortOrder: 1 },
    allowedFields: ['name', 'slug', 'shortName', 'description', 'icon', 'sortOrder', 'isActive'],
  },
  admins: {
    model: AdminUser,
    readPerm: 'admins:read',
    writePerm: 'admins:write',
    sort: { createdAt: -1 },
    allowedFields: ['name', 'email', 'password', 'role', 'isActive'],
  },
};

function pickAllowed(body, fields) {
  const sanitized = stripMongoOperators(body || {});
  const out = {};
  for (const key of fields) {
    if (sanitized[key] !== undefined) out[key] = sanitized[key];
  }
  return out;
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const resource = searchParams.get('resource');
  const cfg = RESOURCES[resource];
  if (!cfg) return NextResponse.json({ error: 'Unknown resource' }, { status: 400 });

  const auth = await requireAdmin(cfg.readPerm);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const projection = resource === 'admins' ? { passwordHash: 0 } : {};
    const items = await cfg.model.find({}, projection).sort(cfg.sort).lean();
    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 500 });
  }
}

export async function POST(request) {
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
    await connectDB();
    const rawBody = await request.json();
    const body = pickAllowed(rawBody, cfg.allowedFields);

    if (resource === 'admins') {
      if (!body.email || !body.password || !body.name) {
        return NextResponse.json({ error: 'Name, email, and password are required.' }, { status: 400 });
      }
      const pwErr = validatePasswordStrength(body.password);
      if (pwErr) return NextResponse.json({ error: pwErr }, { status: 400 });

      const allowedRoles = ['super_admin', 'order_manager', 'editor'];
      const role = allowedRoles.includes(body.role) ? body.role : 'editor';
      const passwordHash = await hashPassword(body.password);
      const created = await AdminUser.create({
        name: String(body.name).trim(),
        email: String(body.email).toLowerCase().trim(),
        passwordHash,
        role,
        isActive: true,
      });
      const obj = created.toObject();
      delete obj.passwordHash;
      return NextResponse.json({ item: obj }, { status: 201 });
    }

    if ((resource === 'blog-posts' || resource === 'case-studies' || resource === 'categories') && !body.slug) {
      const base = body.title || body.clientName || body.name || 'item';
      body.slug = `${String(base).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;
    }

    const created = await cfg.model.create(body);
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: safeErrorMessage(err) }, { status: 400 });
  }
}
