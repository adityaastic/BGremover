import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { getCustomerSession } from '@/lib/customer-auth';
import ProjectsClient from '@/components/ProjectsClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'My Projects',
};

export default async function ProjectsPage() {
  const user = await getCustomerSession();
  if (!user) {
    redirect('/login');
  }

  await connectDB();
  const docs = await Project.find({ userId: user.id }).sort({ updatedAt: -1 }).limit(100).lean();
  const projects = docs.map((p) => ({
    id: String(p._id),
    name: p.name,
    status: p.status,
    vehicleType: p.vehicleType,
    originalUrl: p.originalUrl || '',
    cutoutUrl: p.cutoutUrl || '',
    finalUrl: p.finalUrl || '',
    backgroundType: p.backgroundType || 'transparent',
    backgroundId: p.backgroundId || '',
    isFreeQuota: Boolean(p.isFreeQuota),
    unitCostUsd: p.unitCostUsd || '0.00',
    updatedAt: p.updatedAt?.toISOString() || '',
  }));

  return (
    <Suspense fallback={<div className="p-10 text-sm text-text-muted">Loading projects...</div>}>
      <ProjectsClient initialProjects={projects} isUnlimited={Boolean(user.usage?.isUnlimited)} />
    </Suspense>
  );
}
