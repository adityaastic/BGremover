'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, Lock, Loader2, AlertCircle, ArrowLeft } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

export default function AdminLoginPage() {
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
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed.');
      toast({ title: `Welcome back, ${data.admin.name}` });
      router.push('/admin');
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg hero-ambient flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-mono text-text-muted hover:text-accent mb-6">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to website
          </Link>
          <div className="w-14 h-14 mx-auto rounded-2xl bg-accent/15 border border-accent/35 flex items-center justify-center text-accent mb-4">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h1 className="font-display font-bold text-3xl text-text-primary">AutoCut Studio Admin</h1>
          <p className="text-sm text-text-secondary mt-1.5">
            Authorized personnel only. Sign in with your provisioned admin account.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="digi-card p-7 space-y-4">
          {error ? (
            <div role="alert" className="p-3 rounded-xl bg-coral/10 border border-coral/40 text-coral text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          ) : null}

          <div>
            <label htmlFor="adminEmail" className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
              Admin Email
            </label>
            <input
              id="adminEmail"
              required
              autoComplete="email"
              type="email"
              placeholder="admin@autocutstudio.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="digi-input"
            />
          </div>

          <div>
            <label htmlFor="adminPassword" className="block text-xs font-mono uppercase tracking-wider text-text-secondary mb-1.5">
              Password
            </label>
            <input
              id="adminPassword"
              required
              autoComplete="current-password"
              type="password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="digi-input"
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
            {loading ? 'Signing in...' : 'Sign In to Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
}
