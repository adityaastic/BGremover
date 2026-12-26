import crypto from 'crypto';
import Decimal from 'decimal.js';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import connectDB from './db';
import User from '@/models/User';
import { hashPassword, verifyPassword } from './auth';

export const CUSTOMER_COOKIE_NAME = 'autocut_session';
export const FREE_IMAGE_LIMIT = 2;
export const PRICE_PER_IMAGE_USD = '0.29';
export const FREE_MAX_DOWNLOAD_BYTES = 500 * 1024; // 500 KB

const DEFAULT_UNLIMITED_EMAILS = ['adityapwskill@gmail.com', 'akrjun37@gmail.com'];

export function isUnlimitedFreeEmail(email = '') {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;
  const extra = (process.env.UNLIMITED_FREE_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return DEFAULT_UNLIMITED_EMAILS.includes(normalized) || extra.includes(normalized);
}

const JWT_ISSUER = 'autocut-studio';
const JWT_AUDIENCE = 'autocut-customer';

function getSecretKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('FATAL SECURITY CONFIG: JWT_SECRET must be set (>= 32 chars) in production.');
    }
    return new TextEncoder().encode('dev_only_local_secret_never_used_in_production_32chars');
  }
  return new TextEncoder().encode(secret);
}

export function formatUsageSummary(user) {
  const totalImagesProcessed = Number(user?.totalImagesProcessed || 0);
  const unlimited = isUnlimitedFreeEmail(user?.email);

  if (unlimited) {
    return {
      isUnlimited: true,
      freeLimit: null,
      freeImagesUsed: totalImagesProcessed,
      remainingFreeImages: null,
      totalImagesProcessed,
      billableImagesCount: 0,
      pricePerImageUsd: '0.00',
      billableAmountUsd: '0.00',
      freeMaxDownloadKb: null,
      paymentBypassActive: false,
    };
  }

  const freeImagesUsed = Math.min(FREE_IMAGE_LIMIT, Number(user?.freeImagesUsed || 0));
  const remainingFreeImages = Math.max(0, FREE_IMAGE_LIMIT - freeImagesUsed);
  const billableImagesCount = Number(user?.billableImagesCount || 0);
  const billableAmountUsd = new Decimal(billableImagesCount)
    .mul(PRICE_PER_IMAGE_USD)
    .toFixed(2);

  return {
    isUnlimited: false,
    freeLimit: FREE_IMAGE_LIMIT,
    freeImagesUsed,
    remainingFreeImages,
    totalImagesProcessed,
    billableImagesCount,
    pricePerImageUsd: PRICE_PER_IMAGE_USD,
    billableAmountUsd,
    freeMaxDownloadKb: 500,
    paymentBypassActive: true,
  };
}

export function normalizeBranding(b = null) {
  const src = b && typeof b === 'object' ? b : {};
  const validPos = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'];
  const hex = typeof src.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(src.accentColor.trim())
    ? src.accentColor.trim()
    : '#0F172A';
  return {
    enabled: Boolean(src.enabled),
    logoUrl: typeof src.logoUrl === 'string' ? src.logoUrl.trim().slice(0, 600) : '',
    logoPosition: validPos.includes(src.logoPosition) ? src.logoPosition : 'top-left',
    logoScale: Math.max(8, Math.min(35, Number(src.logoScale ?? 18))),
    logoOpacity: Math.max(25, Math.min(100, Number(src.logoOpacity ?? 95))),
    customText: typeof src.customText === 'string' ? src.customText.trim().slice(0, 80) : '',
    bannerEnabled: Boolean(src.bannerEnabled),
    dealershipName: typeof src.dealershipName === 'string' ? src.dealershipName.trim().slice(0, 80) : '',
    website: typeof src.website === 'string' ? src.website.trim().slice(0, 100) : '',
    phone: typeof src.phone === 'string' ? src.phone.trim().slice(0, 40) : '',
    accentColor: hex,
  };
}

export function serializeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    company: user.company || '',
    phone: user.phone || '',
    country: user.country || '',
    branding: normalizeBranding(user.branding),
    createdAt: user.createdAt,
    usage: formatUsageSummary(user),
  };
}

export async function signCustomerToken(user) {
  return new SignJWT({
    sub: String(user._id),
    email: user.email,
    name: user.name,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey());
}

export async function verifyCustomerToken(token) {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    return payload;
  } catch {
    return null;
  }
}

export function attachCustomerCookie(response, token) {
  response.cookies.set(CUSTOMER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.ALLOW_INSECURE_COOKIE !== 'true',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearCustomerCookie(response) {
  response.cookies.set(CUSTOMER_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.ALLOW_INSECURE_COOKIE !== 'true',
    path: '/',
    maxAge: 0,
  });
}

export async function getCustomerSession() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(CUSTOMER_COOKIE_NAME)?.value;
    if (!token) return null;

    const payload = await verifyCustomerToken(token);
    if (!payload?.sub) return null;

    await connectDB();
    const user = await User.findById(payload.sub).lean();
    if (!user || user.status !== 'active') return null;

    return serializeUser(user);
  } catch {
    return null;
  }
}

export async function requireCustomer() {
  const session = await getCustomerSession();
  if (!session) {
    return { error: 'Please sign in to continue.', status: 401, user: null };
  }
  return { error: null, status: 200, user: session };
}

export function generateResetToken() {
  const raw = crypto.randomBytes(24).toString('hex');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  return { raw, hash };
}

export function hashResetToken(raw) {
  return crypto.createHash('sha256').update(String(raw || '')).digest('hex');
}

export { hashPassword, verifyPassword };
