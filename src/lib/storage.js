import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { signUploadUrl } from './security';

export const ALLOWED_TRIAL_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.psd',
  '.tif',
  '.tiff',
  '.raw',
  '.nef',
  '.cr2',
  '.dng',
];

// Removed .svg to prevent Stored XSS via inline SVG uploads
export const ALLOWED_REF_EXTENSIONS = [
  ...ALLOWED_TRIAL_EXTENSIONS,
  '.pdf',
  '.zip',
  '.atn',
];

export const MAX_TRIAL_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_REF_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

export function getExtension(filename = '') {
  return path.extname(filename).toLowerCase();
}

export function sanitizeFilename(originalName = 'file') {
  const ext = getExtension(originalName);
  const base = path
    .basename(originalName, ext)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48);
  // 16 bytes (128-bit) unguessable random prefix prevents enumeration
  const unique = `${Date.now()}_${crypto.randomBytes(16).toString('hex')}`;
  return `${unique}_${base || 'upload'}${ext}`;
}

// Verify actual file magic bytes to defeat MIME-type and extension spoofing
export function verifyFileMagicBytes(buffer, ext) {
  if (!buffer || buffer.length < 4) return false;
  const b0 = buffer[0];
  const b1 = buffer[1];
  const b2 = buffer[2];
  const b3 = buffer[3];

  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return b0 === 0xff && b1 === 0xd8 && b2 === 0xff;
    case '.png':
      return (
        buffer.length >= 8 &&
        b0 === 0x89 &&
        b1 === 0x50 &&
        b2 === 0x4e &&
        b3 === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case '.webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case '.psd':
      return buffer.subarray(0, 4).toString('ascii') === '8BPS';
    case '.tif':
    case '.tiff':
    case '.nef':
    case '.dng':
    case '.cr2':
    case '.raw':
      // Little-endian TIFF (II*\0), Big-endian TIFF (MM\0*), or BigTIFF
      return (
        (b0 === 0x49 && b1 === 0x49 && (b2 === 0x2a || b2 === 0x2b) && b3 === 0x00) ||
        (b0 === 0x4d && b1 === 0x4d && b2 === 0x00 && (b3 === 0x2a || b3 === 0x2b))
      );
    case '.pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    case '.zip':
      return b0 === 0x50 && b1 === 0x4b && (b2 === 0x03 || b2 === 0x05 || b2 === 0x07);
    case '.atn':
      // Photoshop Action binary header starts with big-endian version 0x00000010 (v16)
      return b0 === 0x00 && b1 === 0x00 && b2 === 0x00 && b3 === 0x10;
    default:
      return false;
  }
}

export function validateUploadFile(file, kind = 'trial') {
  const ext = getExtension(file.name);
  const allowed = kind === 'reference' ? ALLOWED_REF_EXTENSIONS : ALLOWED_TRIAL_EXTENSIONS;
  const maxBytes = kind === 'reference' ? MAX_REF_FILE_BYTES : MAX_TRIAL_FILE_BYTES;

  if (!allowed.includes(ext)) {
    return {
      valid: false,
      error: `Unsupported file format "${ext || 'unknown'}" for ${file.name}. Allowed: ${allowed.join(', ')}`,
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: `File "${file.name}" is empty.` };
  }
  if (file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    return {
      valid: false,
      error: `File "${file.name}" exceeds the ${mb}MB size limit.`,
    };
  }
  return { valid: true, error: null, ext };
}

export function getStorageConfigStatus() {
  const provider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
  if (provider === 'cloudinary') {
    const configured = Boolean(
      process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET
    );
    return { provider, configured };
  }
  if (provider === 's3') {
    const configured = Boolean(
      process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
    );
    return { provider, configured };
  }
  return { provider: 'local', configured: true };
}

export async function persistFileBuffer({ buffer, originalName, mimeType, folder = 'general' }) {
  const ext = getExtension(originalName);
  if (!verifyFileMagicBytes(buffer, ext)) {
    throw new Error(
      `File content signature does not match "${ext}" format. Spoofed or corrupted file rejected.`
    );
  }

  const provider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
  const storedName = sanitizeFilename(originalName);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  if (provider === 'cloudinary') {
    if (
      !process.env.CLOUDINARY_CLOUD_NAME ||
      !process.env.CLOUDINARY_API_KEY ||
      !process.env.CLOUDINARY_API_SECRET
    ) {
      throw new Error(
        'STORAGE_PROVIDER is set to "cloudinary", but CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET are missing.'
      );
    }
    const { v2: cloudinary } = await import('cloudinary');
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });

    const uploadResult = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `digi5/${folder}`,
          public_id: path.basename(storedName, ext),
          resource_type: 'auto',
        },
        (err, result) => {
          if (err) reject(err);
          else resolve(result);
        }
      );
      stream.end(buffer);
    });

    return {
      provider: 'cloudinary',
      storedName: uploadResult.public_id,
      url: uploadResult.secure_url,
      sha256,
      sizeBytes: buffer.length,
      mimeType: mimeType || 'application/octet-stream',
    };
  }

  if (provider === 's3') {
    if (!process.env.S3_BUCKET || !process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY) {
      throw new Error(
        'STORAGE_PROVIDER is set to "s3", but S3_BUCKET/S3_ACCESS_KEY_ID/S3_SECRET_ACCESS_KEY are missing.'
      );
    }
    const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
    const client = new S3Client({
      region: process.env.S3_REGION || 'auto',
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(process.env.S3_ENDPOINT),
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      },
    });
    const key = `${folder}/${storedName}`;
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: mimeType || 'application/octet-stream',
      })
    );
    const baseUrl =
      process.env.S3_PUBLIC_BASE_URL ||
      `https://${process.env.S3_BUCKET}.s3.${process.env.S3_REGION || 'us-east-1'}.amazonaws.com`;

    return {
      provider: 's3',
      storedName: key,
      url: `${baseUrl.replace(/\/$/, '')}/${key}`,
      sha256,
      sizeBytes: buffer.length,
      mimeType: mimeType || 'application/octet-stream',
    };
  }

  // Real local disk persistence with signed access URL
  const uploadRoot = path.resolve(process.cwd(), process.env.LOCAL_UPLOAD_DIR || 'uploads');
  const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, '');
  const targetDir = path.join(uploadRoot, safeFolder);
  await fs.mkdir(targetDir, { recursive: true });
  const filePath = path.join(targetDir, storedName);
  await fs.writeFile(filePath, buffer);

  const relativeStored = `${safeFolder}/${storedName}`;
  return {
    provider: 'local',
    storedName: relativeStored,
    url: signUploadUrl(relativeStored),
    sha256,
    sizeBytes: buffer.length,
    mimeType: mimeType || 'application/octet-stream',
  };
}

export async function deletePersistedFile(record) {
  if (!record) return;
  if (record.storageProvider === 'local') {
    const uploadRoot = path.resolve(process.cwd(), process.env.LOCAL_UPLOAD_DIR || 'uploads');
    const filePath = path.resolve(uploadRoot, record.storedName);
    if (filePath.startsWith(uploadRoot + path.sep)) {
      await fs.unlink(filePath).catch(() => {});
    }
    return;
  }
  if (
    record.storageProvider === 's3' &&
    record.storedName &&
    process.env.S3_BUCKET &&
    process.env.S3_ACCESS_KEY_ID &&
    process.env.S3_SECRET_ACCESS_KEY
  ) {
    const { S3Client, DeleteObjectCommand } = await import('@aws-sdk/client-s3');
    const client = new S3Client({
      region: process.env.S3_REGION || 'auto',
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(process.env.S3_ENDPOINT),
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      },
    });
    await client
      .send(
        new DeleteObjectCommand({
          Bucket: process.env.S3_BUCKET,
          Key: record.storedName,
        })
      )
      .catch(() => {});
  }
}
