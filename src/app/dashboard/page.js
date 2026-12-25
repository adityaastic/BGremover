import { redirect } from 'next/navigation';
import connectDB from '@/lib/db';
import { Project } from '@/models';
import { getCustomerSession } from '@/lib/customer-auth';
import { getHomepageContent } from '@/lib/homepage-content';
import DashboardClient from '@/components/DashboardClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Dashboard',
};

export default async function DashboardPage() {
  const user = await getCustomerSession();
  if (!user) {
    redirect('/login');
  }

  await connectDB();
  const [docs, homepageContent] = await Promise.all([
    Project.find({ userId: user.id }).sort({ updatedAt: -1 }).limit(30).lean(),
    getHomepageContent(),
  ]);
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
    <DashboardClient
      initialUser={user}
      initialProjects={projects}
      storyBanner={{
        show: homepageContent.showStoryBanner,
        label: homepageContent.storyLabel,
        text: homepageContent.storyText,
        quote: homepageContent.storyQuote,
      }}
    />
  );
}
