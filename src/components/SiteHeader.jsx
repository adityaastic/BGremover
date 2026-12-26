'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, X, LogOut, User } from 'lucide-react';

export default function SiteHeader({ initialUser = null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState(initialUser);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((data) => {
        if (active && data) setUser(data.authenticated ? data.user : null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setMobileOpen(false);
    router.push('/');
    router.refresh();
  };

  const navLinks = user
    ? [
        { href: '/dashboard', label: 'Dashboard' },
        { href: '/editor', label: 'Editor' },
        { href: '/bulk', label: 'Bulk Studio' },
        { href: '/projects', label: 'My Projects' },
        { href: '/profile', label: 'Profile' },
        { href: '/contact', label: 'Contact' },
      ]
    : [
        { href: '/#how-it-works', label: 'How It Works' },
        { href: '/#showcase', label: 'Examples' },
        { href: '/#pricing', label: 'Pricing' },
        { href: '/contact', label: 'Contact' },
      ];

  return (
    <header className="fixed top-0 inset-x-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-gray-200">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Brand Emblem */}
        <Link href={user ? '/dashboard' : '/'} className="flex items-center gap-2.5 shrink-0">
          <span className="inline-flex items-center bg-[#070B14] px-2.5 py-1 rounded-lg">
            <img
              src="/images/tsw-logo.png"
              alt="TSW Auto AI"
              className="h-7 w-auto object-contain"
            />
          </span>
          <span className="font-display font-bold text-[15px] tracking-tight text-text-primary hidden sm:inline">
            TSW Auto AI
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map((item) => {
            const active =
              item.href !== '/' && !item.href.startsWith('/#') && pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'text-text-primary bg-gray-100 font-semibold'
                    : 'text-text-secondary hover:text-text-primary hover:bg-gray-50'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-2.5">
          {user ? (
            <>
              <Link
                href="/profile"
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-text-secondary hover:text-text-primary border border-gray-200 bg-gray-50"
              >
                <User className="w-3.5 h-3.5 text-accent" />
                <span className="max-w-[120px] truncate">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-gray-100 inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="px-3.5 py-2 rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary"
              >
                Log in
              </Link>
              <Link href="/signup" className="btn-primary !py-2 !px-4 text-sm">
                Start Editing Free
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          aria-label="Toggle navigation"
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-gray-100"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="md:hidden bg-white border-b border-gray-200 px-4 py-4 space-y-1.5 shadow-sm">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2.5 rounded-lg text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-gray-50"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-3 mt-2 border-t border-gray-200 flex flex-col gap-2">
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="btn-outline w-full !py-2.5 text-sm"
              >
                <LogOut className="w-4 h-4" /> Logout ({user.name})
              </button>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="btn-outline w-full !py-2.5 text-sm"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="btn-primary w-full !py-2.5 text-sm"
                >
                  Start Editing Free
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
