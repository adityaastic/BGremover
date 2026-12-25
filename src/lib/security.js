import crypto from 'crypto';
import mongoose from 'mongoose';

// Sliding-window in-memory rate limiter (for multi-instance prod, back with Redis/Upstash)
const buckets = global._digi5RateLimitBuckets || new Map();
global._digi5RateLimitBuckets = buckets;

let lastPrune = Date.now();

function pruneExpired(now) {
  if (now - lastPrune < 60_000) return;
  lastPrune = now;
  for (const [k, entry] of buckets.entries()) {
    if (entry.resetAt <= now) buckets.delete(k);
  }
}

export function getClientIp(request) {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return request.headers.get('x-real-ip') || '127.0.0.1';
}

export function checkRateLimit(request, { key, limit = 20, windowMs = 15 * 60 * 1000 }) {
  const now = Date.now();
  pruneExpired(now);
  const ip = getClientIp(request);
  const bucketKey = `${key}:${ip}`;
  let entry = buckets.get(bucketKey);

  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
  }

  entry.count += 1;
  buckets.set(bucketKey, entry);

  const remaining = Math.max(0, limit - entry.count);
  const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  const allowed = entry.count <= limit;

  return {
    allowed,
    remaining,
    retryAfterSec,
    headers: {
      'X-RateLimit-Limit': String(limit),
      'X-RateLimit-Remaining': String(remaining),
      'X-RateLimit-Reset': String(Math.ceil(entry.resetAt / 1000)),
      ...(allowed ? {} : { 'Retry-After': String(retryAfterSec) }),
    },
  };
}

// Defense-in-depth CSRF Same-Origin Check for cookie-authenticated or mutating endpoints
export function verifySameOrigin(request) {
  const method = request.method?.toUpperCase();
  if (!method || ['GET', 'HEAD', 'OPTIONS'].includes(method)) return true;

  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');
  const host = request.headers.get('host');
  const allowedSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  const allowedHosts = new Set();
  if (host) allowedHosts.add(host.toLowerCase());
  if (allowedSiteUrl) {
    try {
      allowedHosts.add(new URL(allowedSiteUrl).host.toLowerCase());
    } catch {}
  }

  // Non-browser API clients (e.g. curl/Playwright request context) may omit Origin/Referer;
  // browsers always send Origin on cross-origin POST/PUT/PATCH/DELETE.
  if (!origin && !referer) return true;

  const checkUrl = (val) => {
    try {
      return allowedHosts.has(new URL(val).host.toLowerCase());
    } catch {
      return false;
    }
  };

  if (origin) return checkUrl(origin);
  if (referer) return checkUrl(referer);
  return false;
}

export function isValidObjectId(id) {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
}

export function stripMongoOperators(input) {
  if (Array.isArray(input)) return input.map(stripMongoOperators);
  if (input && typeof input === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(input)) {
      if (k.startsWith('$') || k === '__proto__' || k === 'constructor' || k === 'prototype') {
        continue;
      }
      clean[k] = stripMongoOperators(v);
    }
    return clean;
  }
  return input;
}

export function escapeRegex(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function safeErrorMessage(err, fallback = 'An unexpected error occurred.') {
  if (process.env.NODE_ENV !== 'production') {
    return err?.message || fallback;
  }
  // Never expose raw MongoDB/stack internals in production
  if (err?.name === 'ValidationError' || err?.name === 'CastError') {
    return 'Invalid request payload.';
  }
  return fallback;
}

function getUploadSigningSecret() {
  const secret = process.env.UPLOAD_SIGNING_SECRET || process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET (min 32 chars) must be set in production.');
    }
    return 'dev_only_upload_signing_secret_minimum_32_characters_long';
  }
  return secret;
}

export function signUploadUrl(storedName, ttlMs = 24 * 60 * 60 * 1000) {
  const exp = String(Date.now() + ttlMs);
  const sig = crypto
    .createHmac('sha256', getUploadSigningSecret())
    .update(`${storedName}:${exp}`)
    .digest('hex');
  return `/api/uploads/${storedName}?exp=${exp}&sig=${sig}`;
}

export function verifyUploadSignature(storedName, sig, exp) {
  if (!sig || !exp) return false;
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum < Date.now()) return false;
  const expected = crypto
    .createHmac('sha256', getUploadSigningSecret())
    .update(`${storedName}:${exp}`)
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}
