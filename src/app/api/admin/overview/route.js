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
      },
      statusBreakdown,
      recentOrders,
      recentTrials,
      recentEnquiries,
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
