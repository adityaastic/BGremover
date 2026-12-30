import { redirect, notFound } from 'next/navigation';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { getCustomerSession } from '@/lib/customer-auth';
import { isValidObjectId } from '@/lib/security';
import { DEFAULT_REALISM } from '@/lib/studio-presets';
import ImageEditorClient from '@/components/ImageEditorClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Edit Vehicle Project',
};

export default async function ProjectEditorPage({ params }) {
  const user = await getCustomerSession();
  if (!user) {
    redirect('/login');
  }

  const { id } = await params;
  if (!isValidObjectId(id)) {
    notFound();
  }

  await connectDB();
  const doc = await Project.findOne({ _id: id, userId: user.id }).lean();
  if (!doc) {
    notFound();
  }

  const project = {
    id: String(doc._id),
    name: doc.name,
    status: doc.status,
    vehicleType: doc.vehicleType,
    originalUrl: doc.originalUrl || '',
    cutoutUrl: doc.cutoutUrl || '',
    finalUrl: doc.finalUrl || '',
    backgroundType: doc.backgroundType || 'transparent',
    backgroundId: doc.backgroundId || '',
    bgColor: doc.bgColor || '#FFFFFF',
    bgTransform: doc.bgTransform || { x: 0, y: 0, scale: 1 },
    customBackgroundUrl: doc.customBackgroundUrl || '',
    transform: doc.transform || { x: 0, y: 0, scale: 0.85, flipX: false, rotate: 0 },
    realism: doc.realism || { ...DEFAULT_REALISM },
    material: doc.material || null,
    branding: doc.branding || null,
    width: doc.width || 0,
    height: doc.height || 0,
    isFreeQuota: Boolean(doc.isFreeQuota),
    unitCostUsd: doc.unitCostUsd || '0.00',
    processingMs: doc.processingMs || 0,
    modelUsed: doc.modelUsed || '',
  };

  return <ImageEditorClient initialUser={user} initialProject={project} />;
}
