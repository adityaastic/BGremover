'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Save, KeyRound, LogOut, CheckCircle2, AlertCircle } from 'lucide-react';
import { useToast } from './ToastProvider';

export default function ProfileClient({ initialUser }) {
  const router = useRouter();
  const { toast } = useToast();

  const [user, setUser] = useState(initialUser);
  const [name, setName] = useState(initialUser.name || '');
  const [company, setCompany] = useState(initialUser.company || '');
  const [phone, setPhone] = useState(initialUser.phone || '');
  const [country, setCountry] = useState(initialUser.country || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, company, phone, country }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed.');
      setUser(data.user);
      toast({ title: 'Profile updated' });
      router.refresh();
    } catch (err) {
      toast({ title: 'Error', description: err.message, variant: 'error' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch('/api/profile/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update password.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess('Password updated successfully.');
      toast({ title: 'Password updated' });
    } catch (err) {
      setPwError(err.message);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  };

  const usage = user.usage;

  return (
    <div className="bg-bg-subtle min-h-[calc(100vh-4rem)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="section-label">Account</p>
            <h1 className="font-display font-bold text-3xl text-text-primary">User Profile</h1>
          </div>
          <button type="button" onClick={handleLogout} className="btn-outline">
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>

        {/* Usage & Pricing Summary */}
        <div className="studio-panel p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-semibold text-base text-text-primary">
              Usage &amp; Billing Tracker
            </h2>
            <span className="text-xs font-mono text-text-muted">
              {usage.isUnlimited ? 'Unlimited Free Account (Full HD)' : 'Payment Disabled (Preview Mode)'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-3.5 rounded-xl bg-bg-subtle border border-gray-200">
              <p className="text-[11px] text-text-muted">Free Remaining</p>
              <p className="font-mono text-xl font-semibold text-text-primary mt-1">
                {usage.isUnlimited ? 'Unlimited' : `${usage.remainingFreeImages} / ${usage.freeLimit}`}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-bg-subtle border border-gray-200">
              <p className="text-[11px] text-text-muted">Total Processed</p>
              <p className="font-mono text-xl font-semibold text-text-primary mt-1">
                {usage.totalImagesProcessed}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-bg-subtle border border-gray-200">
              <p className="text-[11px] text-text-muted">Billable ($0.29)</p>
              <p className="font-mono text-xl font-semibold text-text-primary mt-1">
                {usage.billableImagesCount}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-bg-subtle border border-gray-200">
              <p className="text-[11px] text-text-muted">Tracked Balance</p>
              <p className="font-mono text-xl font-semibold text-accent mt-1">
                ${usage.billableAmountUsd}
              </p>
            </div>
          </div>
        </div>

        {/* Profile Details Form */}
        <form onSubmit={handleProfileSave} className="studio-panel p-6 space-y-5">
          <h2 className="font-display font-semibold text-base text-text-primary">Profile Details</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profileName" className="block text-xs text-text-secondary mb-1.5">
                Full Name
              </label>
              <input
                id="profileName"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="studio-input"
              />
            </div>
            <div>
              <label htmlFor="profileEmail" className="block text-xs text-text-secondary mb-1.5">
                Email Address
              </label>
              <input
                id="profileEmail"
                type="email"
                disabled
                value={user.email}
                className="studio-input bg-gray-100 text-text-muted cursor-not-allowed"
              />
            </div>
            <div>
              <label htmlFor="profileCompany" className="block text-xs text-text-secondary mb-1.5">
                Dealership / Company
              </label>
              <input
                id="profileCompany"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="studio-input"
              />
            </div>
            <div>
              <label htmlFor="profilePhone" className="block text-xs text-text-secondary mb-1.5">
                Phone
              </label>
              <input
                id="profilePhone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="studio-input"
              />
            </div>
          </div>

          <div className="max-w-xs">
            <label htmlFor="profileCountry" className="block text-xs text-text-secondary mb-1.5">
              Country
            </label>
            <input
              id="profileCountry"
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="studio-input"
            />
          </div>

          <button type="submit" disabled={savingProfile} className="btn-primary">
            {savingProfile ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        {/* Change Password Form */}
        <form onSubmit={handlePasswordChange} className="studio-panel p-6 space-y-4">
          <h2 className="font-display font-semibold text-base text-text-primary">Change Password</h2>

          {pwError ? (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {pwError}
            </div>
          ) : null}

          {pwSuccess ? (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {pwSuccess}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="curPass" className="block text-xs text-text-secondary mb-1.5">
                Current Password
              </label>
              <input
                id="curPass"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="studio-input"
              />
            </div>
            <div>
              <label htmlFor="newPassInput" className="block text-xs text-text-secondary mb-1.5">
                New Password
              </label>
              <input
                id="newPassInput"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="studio-input"
              />
            </div>
            <div>
              <label htmlFor="confirmPassInput" className="block text-xs text-text-secondary mb-1.5">
                Confirm Password
              </label>
              <input
                id="confirmPassInput"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="studio-input"
              />
            </div>
          </div>

          <button type="submit" disabled={savingPassword} className="btn-outline">
            {savingPassword ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            {savingPassword ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
