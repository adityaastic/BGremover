import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { ContactEnquiry, Customer } from '@/models';
import { createEnquirySchema } from '@/lib/validators';
import { checkRateLimit, verifySameOrigin, safeErrorMessage } from '@/lib/security';
import { sendTransactionalEmail } from '@/lib/mailer';

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const rl = checkRateLimit(request, { key: 'enquiries', limit: 20, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a few minutes.' },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    await connectDB();
    const body = await request.json();
    const parsed = createEnquirySchema.safeParse(body);

    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message || 'Please check the form fields.';
      return NextResponse.json(
        { error: firstErr, issues: parsed.error.issues },
        { status: 400, headers: rl.headers }
      );
    }

    const data = parsed.data;
    const email = data.email.toLowerCase();

    let customer = await Customer.findOne({ email });
    if (!customer) {
      customer = await Customer.create({
        name: data.name,
        email,
        company: data.company || '',
        phone: data.phone || '',
        totalEnquiries: 1,
        lastActivityAt: new Date(),
      });
    } else {
      customer.totalEnquiries += 1;
      customer.lastActivityAt = new Date();
      await customer.save();
    }

    const enquiry = await ContactEnquiry.create({
      customerId: customer._id,
      type: data.type,
      name: data.name,
      email,
      company: data.company || '',
      phone: data.phone || '',
      service: data.service || '',
      preferredDate: data.preferredDate || '',
      preferredTime: data.preferredTime || '',
      timezone: data.timezone || '',
      message: data.message || '',
      sourcePage: data.sourcePage || '/',
      status: data.type === 'demo_booking' ? 'scheduled' : 'new',
    });

    const emailStatus = await sendTransactionalEmail({
      to: process.env.ADMIN_NOTIFICATION_EMAIL || email,
      replyTo: email,
      subject:
        data.type === 'demo_booking'
          ? `AutoCut Studio Demo Request — ${data.name}`
          : `AutoCut Studio Contact Enquiry — ${data.name}`,
      html: `<p><strong>${data.name}</strong> (${email}) submitted a contact message on AutoCut Studio.</p><p>${data.message || ''}</p>`,
    });

    return NextResponse.json(
      {
        ok: true,
        enquiry: {
          id: String(enquiry._id),
          type: enquiry.type,
          status: enquiry.status,
          createdAt: enquiry.createdAt,
        },
        emailNotification: emailStatus,
      },
      { status: 201, headers: rl.headers }
    );
  } catch (err) {
    console.error('Enquiry error:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Failed to submit enquiry.') },
      { status: 500, headers: rl.headers }
    );
  }
}
