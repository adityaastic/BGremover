import { NextResponse } from 'next/server';
import { z } from 'zod';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { requireCustomer } from '@/lib/customer-auth';
import { compositeVehicleImage } from '@/lib/compositor';
import { persistFileBuffer } from '@/lib/storage';
import { isValidObjectId, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export const dynamic = 'force-dynamic';

const exportSchema = z.object({
  backgroundType: z.enum(['transparent', 'preset', 'custom']).optional(),
  backgroundId: z.string().max(80).optional(),
  customBackgroundUrl: z.string().max(1000).optional(),
  transform: z
    .object({
      x: z.coerce.number().min(-0.5).max(0.5),
      y: z.coerce.number().min(-0.5).max(0.5),
      scale: z.coerce.number().min(0.25).max(1.6),
      flipX: z.boolean().optional().default(false),
    })
    .optional(),
  realism: z
    .object({
      shadowIntensity: z.coerce.number().min(0).max(100).default(75),
      reflectionIntensity: z.coerce.number().min(0).max(100).default(35),
      matchLighting: z.boolean().default(true),
    })
    .optional(),
  branding: z
    .object({
      enabled: z.boolean().default(false),
      logoUrl: z.string().max(600).optional().default(''),
      logoPosition: z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right']).optional().default('top-left'),
      logoScale: z.coerce.number().min(8).max(35).optional().default(18),
      logoOpacity: z.coerce.number().min(30).max(100).optional().default(95),
      bannerEnabled: z.boolean().optional().default(false),
      dealershipName: z.string().max(80).optional().default(''),
      website: z.string().max(100).optional().default(''),
      phone: z.string().max(40).optional().default(''),
      accentColor: z.string().max(16).optional().default('#0F172A'),
    })
    .optional(),
  quality: z.enum(['500kb', 'hd']).default('500kb'),
  format: z.enum(['png', 'jpeg']).default('png'),
  saveFinal: z.boolean().optional().default(true),
});

export async function POST(request, context) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const auth = await requireCustomer();
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid project ID.' }, { status: 400 });
  }

  try {
    await connectDB();
    const project = await Project.findOne({ _id: id, userId: auth.user.id });
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }
    if (!project.cutoutUrl) {
      return NextResponse.json(
        { error: 'Please upload and process a vehicle image before downloading.' },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = exportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid export options.' },
        { status: 400 }
      );
    }

    const opts = parsed.data;

    // Enforce free-tier 500 KB download restriction strictly for regular accounts:
    // Unlimited free accounts (e.g. adityapwskill@gmail.com) and billable ($0.29) images unlock full HD export.
    if (opts.quality === 'hd' && project.isFreeQuota && !auth.user.usage?.isUnlimited) {
      return NextResponse.json(
        {
          error:
            'Free trial downloads are limited to 500 KB. Billable ($0.29/image) images include full HD export.',
          code: 'FREE_TIER_500KB_ONLY',
        },
        { status: 403 }
      );
    }

    const bgType = opts.backgroundType ?? project.backgroundType ?? 'transparent';
    const bgId = opts.backgroundId ?? project.backgroundId ?? '';
    const customBg = opts.customBackgroundUrl ?? project.customBackgroundUrl ?? '';
    const transform = opts.transform ?? project.transform ?? { x: 0, y: 0, scale: 0.85, flipX: false };
    const realism = opts.realism ?? project.realism ?? {
      shadowIntensity: 75,
      reflectionIntensity: 35,
      matchLighting: true,
    };
    const branding = opts.branding ?? project.branding ?? auth.user.branding ?? null;

    const rendered = await compositeVehicleImage({
      cutoutUrl: project.cutoutUrl,
      backgroundType: bgType,
      backgroundId: bgId,
      customBackgroundUrl: customBg,
      transform,
      realism,
      branding,
      quality: opts.quality,
      format: bgType === 'transparent' ? 'png' : opts.format,
    });

    if (opts.saveFinal) {
      project.backgroundType = bgType;
      project.backgroundId = bgId;
      project.customBackgroundUrl = customBg;
      project.transform = transform;
      project.realism = realism;
      if (branding) project.branding = branding;
      const storedFinal = await persistFileBuffer({
        buffer: rendered.buffer,
        originalName: `export_${id}.${rendered.ext}`,
        mimeType: rendered.mimeType,
        folder: 'autocut-finals',
      });
      project.finalUrl = storedFinal.url;
      project.finalStoredName = storedFinal.storedName;
      project.finalStorageProvider = storedFinal.provider;
      await project.save();
    }

    const safeFileName = (project.name || 'autocut-vehicle')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 48);

    return new NextResponse(rendered.buffer, {
      status: 200,
      headers: {
        'Content-Type': rendered.mimeType,
        'Content-Length': String(rendered.buffer.length),
        'Content-Disposition': `attachment; filename="${safeFileName}_${opts.quality}.${rendered.ext}"`,
        'X-Export-Quality': opts.quality,
        'X-File-Bytes': String(rendered.buffer.length),
        'X-Width': String(rendered.width),
        'X-Height': String(rendered.height),
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Export composite error:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Failed to export image.') },
      { status: 500 }
    );
  }
}
