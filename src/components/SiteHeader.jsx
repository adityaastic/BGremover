'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, X, LogOut, User, Scissors } from 'lucide-react';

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
        { href: '/projects', label: 'My Projects' },
        { href: '/profile', label: 'Profile' },
        { href: '/contact', label: 'Contact' },
      ]
    : [
        { href: '/#how-it-works', label: 'How It Works' },
        { href: '/#pricing', label: 'Pricing' },
        { href: '/contact', label: 'Contact' },
      ];

  return (
    <header className="fixed top-0 inset-x-0 z-40 h-16 bg-bg/92 backdrop-blur-md border-b border-white/[0.07]">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link href={user ? '/dashboard' : '/'} className="flex items-center gap-2.5 shrink-0">
          <span className="w-8 h-8 rounded-lg bg-accent text-[#06090F] flex items-center justify-center">
            <Scissors className="w-4 h-4" strokeWidth={2.5} />
          </span>
          <div className="leading-none">
            <span className="font-display font-bold text-base tracking-tight text-white">
              AutoCut Studio
            </span>
          </div>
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
                    ? 'text-white bg-white/[0.07]'
                    : 'text-text-secondary hover:text-white hover:bg-white/[0.04]'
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
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-text-secondary hover:text-white border border-white/[0.08]"
              >
                <User className="w-3.5 h-3.5 text-accent" />
                <span className="max-w-[120px] truncate">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-text-secondary hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="px-3.5 py-2 rounded-lg text-sm font-medium text-text-secondary hover:text-white"
              >
                Log in
              </Link>
              <Link href="/signup" className="btn-primary !py-2 !px-4 text-sm">
                Start Free
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          aria-label="Toggle navigation"
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden p-2 rounded-lg text-text-secondary hover:text-white hover:bg-white/[0.06]"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="md:hidden bg-bg-card border-b border-white/[0.08] px-4 py-4 space-y-1.5">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2.5 rounded-lg text-sm font-medium text-text-secondary hover:text-white hover:bg-white/[0.05]"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-3 mt-2 border-t border-white/[0.08] flex flex-col gap-2">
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
                  Start Free
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
