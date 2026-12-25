'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, AlertCircle, LogIn } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed.');
      toast({ title: `Welcome back, ${data.user.name}` });
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-bg-subtle flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-3">
          <span className="inline-flex items-center bg-[#070B14] px-3 py-1.5 rounded-xl">
            <img src="/images/tsw-logo.png" alt="TSW Auto AI" className="h-9 w-auto object-contain" />
          </span>
          <div className="space-y-1">
            <h1 className="font-display font-bold text-3xl text-text-primary">Sign in</h1>
            <p className="text-sm text-text-secondary">
              Access your TSW Auto AI vehicle editor and saved projects.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="studio-panel p-6 sm:p-7 space-y-4">
          {error ? (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          ) : null}

          <div>
            <label htmlFor="loginEmail" className="block text-xs text-text-secondary mb-1.5">
              Email address
            </label>
            <input
              id="loginEmail"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="studio-input"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="loginPassword" className="text-xs text-text-secondary">
                Password
              </label>
              <Link href="/forgot-password" className="text-xs text-accent hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              id="loginPassword"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="studio-input"
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
            {loading ? 'Signing in...' : 'Sign In'}
          </button>

          <p className="text-center text-xs text-text-secondary pt-2">
            Don&apos;t have an account?{' '}
            <Link href="/signup" className="text-accent hover:underline font-medium">
              Create free account
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
