#!/usr/bin/env node
/**
 * Secure Production Admin Provisioning CLI
 * Usage:
 *   ADMIN_EMAIL=owner@yourdomain.com ADMIN_PASSWORD="StrongPassword!2026" ADMIN_NAME="Studio Owner" ADMIN_ROLE=super_admin node scripts/create-admin.mjs
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import AdminUser from '../src/models/AdminUser.js';

const MONGODB_URI = process.env.MONGODB_URI;
const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || '';
const name = (process.env.ADMIN_NAME || 'Super Administrator').trim();
const role = process.env.ADMIN_ROLE || 'super_admin';

function validatePassword(pw) {
  if (pw.length < 12) return 'ADMIN_PASSWORD must be at least 12 characters.';
  if (!/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) {
    return 'ADMIN_PASSWORD must contain uppercase, lowercase, a digit, and a special character.';
  }
  return null;
}

async function run() {
  if (!MONGODB_URI) {
    console.error('Error: MONGODB_URI environment variable is required.');
    process.exit(1);
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('Error: Valid ADMIN_EMAIL environment variable is required.');
    process.exit(1);
  }
  const pwErr = validatePassword(password);
  if (pwErr) {
    console.error(`Error: ${pwErr}`);
    process.exit(1);
  }
  if (!['super_admin', 'order_manager', 'editor'].includes(role)) {
    console.error('Error: ADMIN_ROLE must be super_admin, order_manager, or editor.');
    process.exit(1);
  }

  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const passwordHash = await bcrypt.hash(password, 12);

  const existing = await AdminUser.findOne({ email });
  if (existing) {
    existing.name = name;
    existing.role = role;
    existing.passwordHash = passwordHash;
    existing.isActive = true;
    await existing.save();
    console.log(`Updated admin account "${email}" with role "${role}".`);
  } else {
    await AdminUser.create({ name, email, passwordHash, role, isActive: true });
    console.log(`Created new admin account "${email}" with role "${role}".`);
  }

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Admin provisioning failed:', err.message);
  process.exit(1);
});
