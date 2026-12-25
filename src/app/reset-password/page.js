'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Loader2, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not reset password.');
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="studio-panel p-6 sm:p-7 space-y-4">
      {error ? (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      ) : null}

      {done ? (
        <div className="space-y-4">
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Password updated successfully.
          </div>
          <Link href="/login" className="btn-primary w-full">
            Sign In
          </Link>
        </div>
      ) : (
        <>
          <div>
            <label htmlFor="newPass" className="block text-xs text-text-secondary mb-1.5">
              New password
            </label>
            <input
              id="newPass"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="studio-input"
              placeholder="Min 8 characters"
            />
          </div>
          <div>
            <label htmlFor="confirmPass" className="block text-xs text-text-secondary mb-1.5">
              Confirm new password
            </label>
            <input
              id="confirmPass"
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="studio-input"
              placeholder="Re-enter password"
            />
          </div>
          <button type="submit" disabled={loading || !token} className="btn-primary w-full">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            {loading ? 'Updating...' : 'Update Password'}
          </button>
          {!token ? (
            <p className="text-xs text-red-600">
              Missing reset token. Please request a new reset link.
            </p>
          ) : null}
        </>
      )}
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-bg-subtle flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display font-bold text-3xl text-text-primary">Choose a new password</h1>
          <p className="text-sm text-text-secondary">Enter your new password below.</p>
        </div>
        <Suspense fallback={<div className="studio-panel p-6 text-sm text-text-muted">Loading...</div>}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
