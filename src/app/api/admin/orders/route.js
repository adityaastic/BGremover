import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { Order, OrderItem } from '@/models';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAdmin('orders:read');
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const query = status && status !== 'all' ? { status } : {};

    const orders = await Order.find(query)
      .populate('referenceFiles')
      .sort({ createdAt: -1 })
      .lean();

    const orderIds = orders.map((o) => o._id);
    const allItems = await OrderItem.find({ orderId: { $in: orderIds } }).lean();
    const itemsByOrder = new Map();
    for (const item of allItems) {
      const key = String(item.orderId);
      if (!itemsByOrder.has(key)) itemsByOrder.set(key, []);
      itemsByOrder.get(key).push(item);
    }

    const enriched = orders.map((o) => ({
      ...o,
      items: itemsByOrder.get(String(o._id)) || [],
    }));

    return NextResponse.json({ orders: enriched });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
