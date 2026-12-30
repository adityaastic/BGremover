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
  backgroundType: z.enum(['transparent', 'preset', 'solid', 'custom']).optional(),
  backgroundId: z.string().max(80).optional(),
  bgColor: z.string().max(16).optional(),
  bgTransform: z
    .object({
      x: z.coerce.number().min(-0.35).max(0.35).default(0),
      y: z.coerce.number().min(-0.35).max(0.35).default(0),
      scale: z.coerce.number().min(1).max(2).default(1),
    })
    .optional(),
  customBackgroundUrl: z.string().max(1000).optional(),
  transform: z
    .object({
      x: z.coerce.number().min(-0.5).max(0.5),
      y: z.coerce.number().min(-0.5).max(0.5),
      scale: z.coerce.number().min(0.25).max(1.6),
      flipX: z.boolean().optional().default(false),
      rotate: z.coerce.number().min(-180).max(180).optional().default(0),
    })
    .optional(),
  realism: z
    .object({
      shadowPreset: z.string().max(24).optional(),
      shadowIntensity: z.coerce.number().min(0).max(100).optional(),
      shadowBlur: z.coerce.number().min(0).max(40).optional(),
      shadowSize: z.coerce.number().min(60).max(150).optional(),
      shadowDistance: z.coerce.number().min(-15).max(25).optional(),
      shadowDirection: z.coerce.number().min(-60).max(60).optional(),
      reflectionPreset: z.string().max(24).optional(),
      reflectionIntensity: z.coerce.number().min(0).max(100).optional(),
      reflectionBlur: z.coerce.number().min(1).max(12).optional(),
      reflectionFade: z.coerce.number().min(20).max(100).optional(),
      reflectionOffset: z.coerce.number().min(-15).max(20).optional(),
      colorReflectionIntensity: z.coerce.number().min(0).max(100).optional(),
      lightReflectionIntensity: z.coerce.number().min(0).max(100).optional(),
      matchLighting: z.boolean().optional(),
    })
    .optional(),
  material: z
    .object({
      mode: z.enum(['opaque', 'glass', 'chrome']).optional().default('opaque'),
      glassEnabled: z.boolean().optional(),
      frontGlassTint: z.coerce.number().min(0).max(92).optional(),
      rearGlassTint: z.coerce.number().min(0).max(95).optional(),
      glassGlarePreserve: z.coerce.number().min(0).max(100).optional(),
      glassMaskUrl: z.string().max(800).optional(),
      transparencyStrength: z.coerce.number().min(0).max(85).optional(),
      backgroundVisibility: z.coerce.number().min(0).max(90).optional(),
      reflectionStrength: z.coerce.number().min(0).max(100).optional(),
      backgroundBlending: z.coerce.number().min(0).max(70).optional(),
      preserveOriginalReflections: z.boolean().optional(),
      edgeFeather: z.coerce.number().min(0).max(6).optional(),
      maskShift: z.coerce.number().min(-3).max(3).optional(),
      haloRemoval: z.coerce.number().min(0).max(100).optional(),
      materialMaskUrl: z.string().max(800).optional(),
    })
    .optional(),
  branding: z
    .object({
      enabled: z.boolean().default(false),
      logoUrl: z.string().max(600).optional().default(''),
      logoPosition: z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center']).optional().default('top-left'),
      logoScale: z.coerce.number().min(8).max(35).optional().default(18),
      logoOpacity: z.coerce.number().min(25).max(100).optional().default(95),
      customText: z.string().max(80).optional().default(''),
      bannerEnabled: z.boolean().optional().default(false),
      dealershipName: z.string().max(80).optional().default(''),
      website: z.string().max(100).optional().default(''),
      phone: z.string().max(40).optional().default(''),
      accentColor: z.string().max(16).optional().default('#0F172A'),
    })
    .optional(),
  quality: z.enum(['500kb', 'hd']).default('500kb'),
  format: z.enum(['png', 'jpeg', 'webp']).default('png'),
  outputWidth: z.coerce.number().min(0).max(4096).optional().default(0),
  outputHeight: z.coerce.number().min(0).max(4096).optional().default(0),
  qualityPct: z.coerce.number().min(50).max(100).optional().default(92),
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
    const bgColor = opts.bgColor ?? project.bgColor ?? '#FFFFFF';
    const bgTransform = opts.bgTransform ?? project.bgTransform ?? { x: 0, y: 0, scale: 1 };
    const customBg = opts.customBackgroundUrl ?? project.customBackgroundUrl ?? '';
    const transform = opts.transform ?? project.transform ?? { x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 };
    const realism = opts.realism ?? project.realism ?? {
      shadowIntensity: 88,
      shadowBlur: 14,
      reflectionIntensity: 0,
      colorReflectionIntensity: 0,
      lightReflectionIntensity: 0,
      matchLighting: false,
    };
    const savedMaterial = project.material?.toObject ? project.material.toObject() : project.material || {};
    const material = opts.material
      ? {
          ...savedMaterial,
          ...opts.material,
          glassMaskUrl: opts.material.glassMaskUrl || savedMaterial.glassMaskUrl || '',
        }
      : savedMaterial;
    const branding = opts.branding ?? project.branding ?? auth.user.branding ?? null;

    const rendered = await compositeVehicleImage({
      cutoutUrl: project.cutoutUrl,
      backgroundType: bgType,
      backgroundId: bgId,
      bgColor,
      bgTransform,
      customBackgroundUrl: customBg,
      transform,
      realism,
      material,
      branding,
      quality: opts.quality,
      format: bgType === 'transparent' ? (opts.format === 'webp' ? 'webp' : 'png') : opts.format,
      outputWidth: opts.outputWidth,
      outputHeight: opts.outputHeight,
      qualityPct: opts.qualityPct,
    });

    if (opts.saveFinal) {
      project.backgroundType = bgType;
      project.backgroundId = bgId;
      project.bgColor = bgColor;
      project.bgTransform = bgTransform;
      project.customBackgroundUrl = customBg;
      project.transform = transform;
      project.realism = realism;
      if (material) project.material = material;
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
