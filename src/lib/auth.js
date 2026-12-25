import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import connectDB from './db';
import AdminUser from '@/models/AdminUser';

export const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME || 'digi5_admin_session';
const JWT_ISSUER = 'digi5-studios';
const JWT_AUDIENCE = 'digi5-admin';

export const ROLE_PERMISSIONS = {
  super_admin: [
    'dashboard:view',
    'orders:read',
    'orders:write',
    'trials:read',
    'trials:write',
    'enquiries:read',
    'enquiries:write',
    'services:read',
    'services:write',
    'pricing:read',
    'pricing:write',
    'customers:read',
    'customers:write',
    'content:read',
    'content:write',
    'settings:read',
    'settings:write',
    'admins:read',
    'admins:write',
  ],
  order_manager: [
    'dashboard:view',
    'orders:read',
    'orders:write',
    'trials:read',
    'trials:write',
    'enquiries:read',
    'enquiries:write',
    'customers:read',
    'customers:write',
    'pricing:read',
    'services:read',
  ],
  editor: [
    'dashboard:view',
    'services:read',
    'services:write',
    'pricing:read',
    'content:read',
    'content:write',
    'settings:read',
  ],
};

function getSecretKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'FATAL SECURITY CONFIG: JWT_SECRET environment variable must be set to at least 32 characters in production.'
      );
    }
    return new TextEncoder().encode('dev_only_local_secret_never_used_in_production_32chars');
  }
  return new TextEncoder().encode(secret);
}

export function validatePasswordStrength(password = '') {
  if (typeof password !== 'string' || password.length < 12) {
    return 'Password must be at least 12 characters long.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include uppercase, lowercase, a number, and a special character.';
  }
  return null;
}

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, 12);
}

export async function verifyPassword(plainPassword, hashedPassword) {
  return bcrypt.compare(plainPassword, hashedPassword);
}

export async function signAdminToken(admin) {
  return new SignJWT({
    sub: String(admin._id),
    email: admin.email,
    name: admin.name,
    role: admin.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(getSecretKey());
}

export async function verifyAdminToken(token) {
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

export async function getAdminSession({ verifyInDb = true } = {}) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const payload = await verifyAdminToken(token);
    if (!payload?.sub) return null;

    if (verifyInDb) {
      await connectDB();
      const dbAdmin = await AdminUser.findById(payload.sub)
        .select('name email role isActive')
        .lean();
      if (!dbAdmin || !dbAdmin.isActive) {
        return null;
      }
      return {
        id: String(dbAdmin._id),
        email: dbAdmin.email,
        name: dbAdmin.name,
        role: dbAdmin.role,
        permissions: ROLE_PERMISSIONS[dbAdmin.role] || [],
      };
    }

    return {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      permissions: ROLE_PERMISSIONS[payload.role] || [],
    };
  } catch {
    return null;
  }
}

export function hasPermission(session, permission) {
  if (!session) return false;
  if (session.role === 'super_admin') return true;
  const perms = ROLE_PERMISSIONS[session.role] || [];
  return perms.includes(permission);
}

export async function requireAdmin(permission) {
  const session = await getAdminSession({ verifyInDb: true });
  if (!session) {
    return { error: 'Unauthorized: please sign in.', status: 401, session: null };
  }
  if (permission && !hasPermission(session, permission)) {
    return {
      error: `Forbidden: role "${session.role}" lacks "${permission}" permission.`,
      status: 403,
      session: null,
    };
  }
  return { error: null, status: 200, session };
}
