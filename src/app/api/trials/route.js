import { NextResponse } from 'next/server';
import crypto from 'crypto';
import connectDB from '@/lib/db';
import { Customer, TrialRequest, UploadedFile } from '@/models';
import { createTrialSchema } from '@/lib/validators';
import { checkRateLimit, verifySameOrigin, safeErrorMessage } from '@/lib/security';
import { sendTransactionalEmail } from '@/lib/mailer';

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const rl = checkRateLimit(request, { key: 'trials', limit: 15, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many trial submissions. Please wait a few minutes.' },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    await connectDB();
    const body = await request.json();
    const parsed = createTrialSchema.safeParse(body);

    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message || 'Please check your trial details.';
      return NextResponse.json(
        { error: firstErr, issues: parsed.error.issues },
        { status: 400, headers: rl.headers }
      );
    }

    const data = parsed.data;
    const hasFiles = data.uploadedFileIds && data.uploadedFileIds.length > 0;
    const hasLinks = data.pastedLinks && data.pastedLinks.length > 0;

    if (!hasFiles && !hasLinks && data.sourcePage === '/free-trial') {
      return NextResponse.json(
        { error: 'Please upload at least 1 image (up to 3) or paste at least 1 valid link.' },
        { status: 400, headers: rl.headers }
      );
    }

    // Verify uploaded file IDs exist and are unattached
    if (hasFiles) {
      const validFiles = await UploadedFile.countDocuments({
        _id: { $in: data.uploadedFileIds },
        entityType: 'trial',
        entityId: null,
      });
      if (validFiles !== data.uploadedFileIds.length) {
        return NextResponse.json(
          { error: 'One or more uploaded files are invalid or already submitted.' },
          { status: 400, headers: rl.headers }
        );
      }
    }

    const email = data.email.toLowerCase();
    let customer = await Customer.findOne({ email });
    if (!customer) {
      customer = await Customer.create({
        name: data.customerName,
        email,
        company: data.company || '',
        monthlyVolume: data.monthlyVolume || '',
        totalTrials: 1,
        lastActivityAt: new Date(),
      });
    } else {
      customer.name = data.customerName || customer.name;
      if (data.company) customer.company = data.company;
      if (data.monthlyVolume) customer.monthlyVolume = data.monthlyVolume;
      customer.totalTrials += 1;
      customer.lastActivityAt = new Date();
      await customer.save();
    }

    const trialNumber = `TRL-${new Date().getFullYear()}-${crypto
      .randomInt(10000, 99999)
      .toString()}`;
    const estimatedDeliveryAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const trial = await TrialRequest.create({
      trialNumber,
      customerId: customer._id,
      customerName: data.customerName,
      email,
      company: data.company || '',
      monthlyVolume: data.monthlyVolume || '',
      serviceInterest: data.serviceInterest || 'General Photo Editing',
      instructions: data.instructions || '',
      uploadedFiles: data.uploadedFileIds || [],
      pastedLinks: data.pastedLinks || [],
      sourcePage: data.sourcePage || '/free-trial',
      status: 'pending',
      estimatedDeliveryAt,
    });

    if (hasFiles) {
      await UploadedFile.updateMany(
        { _id: { $in: data.uploadedFileIds } },
        { $set: { entityId: trial._id, entityType: 'trial', uploadedByEmail: email } }
      );
    }

    const emailStatus = await sendTransactionalEmail({
      to: email,
      subject: `Digi5 Studios Free Trial Received — ${trial.trialNumber}`,
      html: `<p>Hi ${data.customerName},</p><p>We received your free trial request <strong>${trial.trialNumber}</strong>. Your retouched samples will be ready within 24 hours.</p>`,
    });

    return NextResponse.json(
      {
        ok: true,
        trial: {
          id: String(trial._id),
          trialNumber: trial.trialNumber,
          estimatedDeliveryAt: trial.estimatedDeliveryAt,
          filesCount: data.uploadedFileIds?.length || 0,
          linksCount: data.pastedLinks?.length || 0,
          status: trial.status,
        },
        emailNotification: emailStatus,
      },
      { status: 201, headers: rl.headers }
    );
  } catch (err) {
    console.error('Trial submission error:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'Failed to submit free trial request.') },
      { status: 500, headers: rl.headers }
    );
  }
}
