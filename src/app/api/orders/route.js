import { NextResponse } from 'next/server';
import crypto from 'crypto';
import connectDB from '@/lib/db';
import { Customer, Order, OrderItem, Pricing, UploadedFile } from '@/models';
import { createOrderSchema } from '@/lib/validators';
import { computeOrderTotals, toDecimal } from '@/lib/money';
import { checkRateLimit, verifySameOrigin, safeErrorMessage } from '@/lib/security';
import { sendTransactionalEmail } from '@/lib/mailer';

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const rl = checkRateLimit(request, { key: 'orders', limit: 20, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many order submissions. Please wait a few minutes.' },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    await connectDB();
    const body = await request.json();
    const parsed = createOrderSchema.safeParse(body);

    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message || 'Invalid order details.';
      return NextResponse.json(
        { error: firstErr, issues: parsed.error.issues },
        { status: 400, headers: rl.headers }
      );
    }

    const data = parsed.data;

    // Duplicate order submission protection via idempotencyKey
    if (data.idempotencyKey) {
      const existing = await Order.findOne({ idempotencyKey: data.idempotencyKey }).lean();
      if (existing) {
        return NextResponse.json(
          {
            ok: true,
            duplicate: true,
            order: {
              id: String(existing._id),
              orderNumber: existing.orderNumber,
              totalImages: existing.totalImages,
              estimatedTotal: existing.estimatedTotal,
              status: existing.status,
              createdAt: existing.createdAt,
            },
          },
          { status: 200, headers: rl.headers }
        );
      }
    }

    // Verify any attached reference files exist and are unattached
    if (data.referenceFileIds?.length) {
      const validFiles = await UploadedFile.countDocuments({
        _id: { $in: data.referenceFileIds },
        entityType: 'order_reference',
        entityId: null,
      });
      if (validFiles !== data.referenceFileIds.length) {
        return NextResponse.json(
          { error: 'One or more attached reference files are invalid or already linked.' },
          { status: 400, headers: rl.headers }
        );
      }
    }

    const pricingIds = data.items.map((i) => i.pricingId);
    const dbPricingRows = await Pricing.find({
      _id: { $in: pricingIds },
      isActive: true,
    })
      .populate('categoryId', 'name')
      .lean();

    if (dbPricingRows.length === 0) {
      return NextResponse.json(
        { error: 'None of the selected services are currently active.' },
        { status: 400, headers: rl.headers }
      );
    }

    const pricingById = new Map(dbPricingRows.map((p) => [String(p._id), p]));
    const resolvedItems = [];

    for (const item of data.items) {
      const dbItem = pricingById.get(String(item.pricingId));
      if (!dbItem) {
        return NextResponse.json(
          { error: 'One of the selected services was not found or is inactive.' },
          { status: 400, headers: rl.headers }
        );
      }
      resolvedItems.push({
        pricingId: dbItem._id,
        categoryName: dbItem.categoryId?.name || 'Photo Editing',
        serviceName: dbItem.name,
        unitPrice: dbItem.unitPrice,
        quantity: item.quantity,
      });
    }

    // Server-side decimal-safe recalculation (never trusts client totals)
    const totals = computeOrderTotals(resolvedItems);

    const email = data.customer.email.toLowerCase();
    let customer = await Customer.findOne({ email });
    if (!customer) {
      customer = await Customer.create({
        name: data.customer.name,
        email,
        company: data.customer.company || '',
        phone: data.customer.phone || '',
        totalOrders: 1,
        estimatedLifetimeValue: totals.estimatedTotal,
        lastActivityAt: new Date(),
      });
    } else {
      customer.name = data.customer.name || customer.name;
      if (data.customer.company) customer.company = data.customer.company;
      if (data.customer.phone) customer.phone = data.customer.phone;
      customer.totalOrders += 1;
      customer.estimatedLifetimeValue = toDecimal(customer.estimatedLifetimeValue)
        .plus(totals.estimatedTotal)
        .toFixed(2);
      customer.lastActivityAt = new Date();
      await customer.save();
    }

    const orderNumber = `D5-${new Date().getFullYear()}-${crypto
      .randomInt(10000, 99999)
      .toString()}`;

    const order = await Order.create({
      orderNumber,
      ...(data.idempotencyKey ? { idempotencyKey: data.idempotencyKey } : {}),
      customerId: customer._id,
      customerSnapshot: {
        name: data.customer.name,
        email,
        company: data.customer.company || '',
        phone: data.customer.phone || '',
        specialInstructions: data.customer.specialInstructions || '',
      },
      specifications: data.specifications,
      imageLinks: data.imageLinks || [],
      referenceFiles: data.referenceFileIds || [],
      totalImages: totals.totalImages,
      subtotal: totals.subtotal,
      estimatedTotal: totals.estimatedTotal,
      currency: 'USD',
      status: 'new',
    });

    await OrderItem.insertMany(
      totals.items.map((item) => ({
        orderId: order._id,
        pricingId: item.pricingId,
        categoryName: item.categoryName,
        serviceName: item.serviceName,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        lineTotal: item.lineTotal,
      }))
    );

    if (data.referenceFileIds?.length) {
      await UploadedFile.updateMany(
        { _id: { $in: data.referenceFileIds } },
        { $set: { entityId: order._id, entityType: 'order_reference', uploadedByEmail: email } }
      );
    }

    // Attempt real transactional email notification if configured (non-blocking)
    const emailStatus = await sendTransactionalEmail({
      to: email,
      subject: `Digi5 Studios Order Confirmation — ${order.orderNumber}`,
      html: `<p>Hi ${data.customer.name},</p><p>We received your custom editing order <strong>${order.orderNumber}</strong> (${order.totalImages} images, estimated $${order.estimatedTotal} USD).</p>`,
    });

    return NextResponse.json(
      {
        ok: true,
        order: {
          id: String(order._id),
          orderNumber: order.orderNumber,
          totalImages: order.totalImages,
          estimatedTotal: order.estimatedTotal,
          status: order.status,
          createdAt: order.createdAt,
        },
        emailNotification: emailStatus,
      },
      { status: 201, headers: rl.headers }
    );
  } catch (err) {
    console.error('Create order error:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Failed to submit order.') },
      { status: 500, headers: rl.headers }
    );
  }
}
