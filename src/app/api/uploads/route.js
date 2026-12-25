import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import { UploadedFile } from '@/models';
import { validateUploadFile, persistFileBuffer } from '@/lib/storage';
import { checkRateLimit, verifySameOrigin, safeErrorMessage } from '@/lib/security';

export async function POST(request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const rl = checkRateLimit(request, { key: 'uploads', limit: 25, windowMs: 15 * 60 * 1000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many uploads. Please try again shortly.' },
      { status: 429, headers: rl.headers }
    );
  }

  try {
    await connectDB();
    const formData = await request.formData();
    const kind = String(formData.get('kind') || 'trial');
    const email = String(formData.get('email') || '').trim().toLowerCase().slice(0, 180);
    const files = formData.getAll('files');

    if (!files || files.length === 0) {
      return NextResponse.json({ error: 'No files provided.' }, { status: 400, headers: rl.headers });
    }

    if (kind === 'trial' && files.length > 3) {
      return NextResponse.json(
        { error: 'Free trial supports up to 3 images maximum.' },
        { status: 400, headers: rl.headers }
      );
    }

    if (files.length > 10) {
      return NextResponse.json(
        { error: 'Maximum 10 files per upload request.' },
        { status: 400, headers: rl.headers }
      );
    }

    const savedFiles = [];
    for (const file of files) {
      if (!file || typeof file.arrayBuffer !== 'function') {
        return NextResponse.json(
          { error: 'Invalid file object in upload.' },
          { status: 400, headers: rl.headers }
        );
      }

      const check = validateUploadFile(file, kind === 'reference' ? 'reference' : 'trial');
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400, headers: rl.headers });
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      let stored;
      try {
        stored = await persistFileBuffer({
          buffer,
          originalName: file.name,
          mimeType: file.type || 'application/octet-stream',
          folder: kind === 'reference' ? 'order-refs' : 'trials',
        });
      } catch (storageErr) {
        const isSpoof = storageErr.message?.includes('signature');
        return NextResponse.json(
          { error: storageErr.message },
          { status: isSpoof ? 400 : 503, headers: rl.headers }
        );
      }

      const doc = await UploadedFile.create({
        originalName: file.name.slice(0, 200),
        storedName: stored.storedName,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        sha256: stored.sha256,
        storageProvider: stored.provider,
        url: stored.url,
        entityType: kind === 'reference' ? 'order_reference' : 'trial',
        uploadedByEmail: email,
      });

      savedFiles.push({
        id: String(doc._id),
        originalName: doc.originalName,
        sizeBytes: doc.sizeBytes,
        mimeType: doc.mimeType,
        url: doc.url,
        storageProvider: doc.storageProvider,
      });
    }

    return NextResponse.json({ files: savedFiles }, { status: 201, headers: rl.headers });
  } catch (err) {
    console.error('Upload error:', err);
    return NextResponse.json(
      { error: safeErrorMessage(err, 'File upload failed.') },
      { status: 500, headers: rl.headers }
    );
  }
}
