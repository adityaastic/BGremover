import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import mongoose from 'mongoose';
import { getStorageConfigStatus } from '@/lib/storage';
import { getEmailConfigStatus } from '@/lib/mailer';
import { getAiModelStatus } from '@/lib/bg-remover';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();
    const storage = getStorageConfigStatus();
    const email = getEmailConfigStatus();
    const ai = getAiModelStatus();
    return NextResponse.json({
      ok: true,
      brand: 'AutoCut Studio',
      dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      storage,
      email,
      ai,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Database health check failed.' },
      { status: 503 }
    );
  }
}
