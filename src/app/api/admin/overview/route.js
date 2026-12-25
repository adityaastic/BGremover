import { NextResponse } from 'next/server';
import Decimal from 'decimal.js';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import {
  Order,
  TrialRequest,
  ContactEnquiry,
  Customer,
  Service,
  Pricing,
  BlogPost,
  UploadedFile,
  User,
  Project,
} from '@/models';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdmin('dashboard:view');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const [
      orders,
      trialsCount,
      enquiriesCount,
      customersCount,
      servicesCount,
      pricingCount,
      blogsCount,
      uploadsCount,
      recentOrders,
      recentTrials,
      recentEnquiries,
      autoCutUsers,
      workingProjectsCount,
      completedProjectsCount,
      recentProjects,
    ] = await Promise.all([
      Order.find({}, { estimatedTotal: 1, status: 1, totalImages: 1 }).lean(),
      TrialRequest.countDocuments(),
      ContactEnquiry.countDocuments(),
      Customer.countDocuments(),
      Service.countDocuments(),
      Pricing.countDocuments(),
      BlogPost.countDocuments(),
      UploadedFile.countDocuments(),
      Order.find().sort({ createdAt: -1 }).limit(6).lean(),
      TrialRequest.find().sort({ createdAt: -1 }).limit(6).populate('uploadedFiles').lean(),
      ContactEnquiry.find().sort({ createdAt: -1 }).limit(6).lean(),
      User.find({}, { name: 1, email: 1, totalImagesProcessed: 1, billableImagesCount: 1, billableAmountUsd: 1, createdAt: 1 })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Project.countDocuments({ status: 'working' }),
      Project.countDocuments({ status: 'completed' }),
      Project.find().sort({ updatedAt: -1 }).limit(10).lean(),
    ]);

    let totalRevenue = new Decimal(0);
    let totalOrderedImages = 0;
    const statusBreakdown = {};

    for (const o of orders) {
      if (o.status !== 'cancelled') {
        totalRevenue = totalRevenue.plus(o.estimatedTotal || 0);
        totalOrderedImages += o.totalImages || 0;
      }
      statusBreakdown[o.status] = (statusBreakdown[o.status] || 0) + 1;
    }

    let totalBillableUsd = new Decimal(0);
    let totalProcessedImages = 0;
    for (const u of autoCutUsers) {
      totalBillableUsd = totalBillableUsd.plus(u.billableAmountUsd || 0);
      totalProcessedImages += Number(u.totalImagesProcessed || 0);
    }

    return NextResponse.json({
      kpis: {
        totalOrders: orders.length,
        totalTrials: trialsCount,
        totalEnquiries: enquiriesCount,
        totalCustomers: customersCount,
        estimatedRevenue: totalRevenue.toFixed(2),
        totalOrderedImages,
        servicesCount,
        pricingCount,
        blogsCount,
        uploadsCount,
        autoCutUsersCount: autoCutUsers.length,
        workingProjectsCount,
        completedProjectsCount,
        totalProcessedImages,
        totalBillableUsd: totalBillableUsd.toFixed(2),
      },
      statusBreakdown,
      recentOrders,
      recentTrials,
      recentEnquiries,
      autoCutUsers: autoCutUsers.slice(0, 12),
      recentProjects,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
