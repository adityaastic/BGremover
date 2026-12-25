'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, AlertCircle, UserPlus } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

export default function SignupPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, company, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create account.');
      toast({ title: 'Account created — 2 free images ready' });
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
            <h1 className="font-display font-bold text-3xl text-text-primary">Create account</h1>
            <p className="text-sm text-text-secondary">
              Includes 2 free car or motorcycle background removals on TSW Auto AI.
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
            <label htmlFor="signupName" className="block text-xs text-text-secondary mb-1.5">
              Full name
            </label>
            <input
              id="signupName"
              name="name"
              type="text"
              required
              placeholder="Alex Mercer"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="studio-input"
            />
          </div>

          <div>
            <label htmlFor="signupEmail" className="block text-xs text-text-secondary mb-1.5">
              Email address
            </label>
            <input
              id="signupEmail"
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
            <label htmlFor="signupCompany" className="block text-xs text-text-secondary mb-1.5">
              Dealership or Studio <span className="text-text-muted">(optional)</span>
            </label>
            <input
              id="signupCompany"
              name="company"
              type="text"
              placeholder="Apex Motors"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="studio-input"
            />
          </div>

          <div>
            <label htmlFor="signupPassword" className="block text-xs text-text-secondary mb-1.5">
              Password <span className="text-text-muted">(min 8 characters)</span>
            </label>
            <input
              id="signupPassword"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="studio-input"
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            {loading ? 'Creating account...' : 'Create Free Account'}
          </button>

          <p className="text-center text-xs text-text-secondary pt-2">
            Already have an account?{' '}
            <Link href="/login" className="text-accent hover:underline font-medium">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
