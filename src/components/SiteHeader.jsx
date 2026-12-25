'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, Menu, X, ArrowRight, ShieldCheck } from 'lucide-react';
import { BookDemoModal } from './Modals';

const SERVICE_LINKS = [
  { href: '/ecommerce-image-editing', label: 'eCommerce Image Editing', price: 'From $0.20' },
  { href: '/apparel-image-editing', label: 'Apparel Image Editing', price: 'From $2.00' },
  {
    href: '/product-photo-editing-and-enhancement',
    label: 'Product Photo Editing and enhancement',
    price: 'From $0.20',
  },
  {
    href: '/automotive-photo-editing-services',
    label: 'Automotive Photo Editing Services',
    price: 'From $0.30',
  },
  {
    href: '/clipping-path-and-background-removal',
    label: 'Clipping Path and background removal',
    price: 'From $0.25',
  },
  {
    href: '/fashion-and-portrait-editing',
    label: 'Fashion and Portrait Editing',
    price: 'From $0.50',
  },
  { href: '/real-estate-photo-editing', label: 'Real Estate Photo Editing', price: 'From $1.00' },
  { href: '/creative-compositing', label: 'Creative Compositing & Luxury', price: 'From $5.00' },
];

export default function SiteHeader() {
  const pathname = usePathname();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileServicesOpen, setMobileServicesOpen] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setDropdownOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isServiceActive = SERVICE_LINKS.some((s) => pathname === s.href);

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-[100] h-[84px] flex items-center transition-all border-b ${
          scrolled
            ? 'bg-[#06090F]/90 backdrop-blur-xl border-slate-400/15 shadow-lg shadow-black/30'
            : 'bg-[#06090F]/75 backdrop-blur-xl border-slate-400/10'
        }`}
      >
        <div className="w-full max-w-container mx-auto px-6 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <Link href="/" className="flex items-center gap-2.5 group shrink-0" aria-label="Digi5 Studios Home">
            <span className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-accent to-accent-dim text-[#06090F] font-display font-black text-lg shadow-accent">
              5
            </span>
            <div className="leading-none">
              <span className="font-display font-bold tracking-tight text-lg text-text-primary group-hover:text-accent transition-colors">
                DIGI<span className="text-accent">5</span> STUDIOS
              </span>
              <span className="block text-[9px] font-mono tracking-wider uppercase text-text-muted mt-0.5">
                A&amp;M Digi5 Studios Pvt Ltd
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
            <Link
              href="/"
              className={`text-sm font-medium transition-colors ${
                pathname === '/' ? 'text-accent' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Home
            </Link>

            {/* Services Dropdown */}
            <div
              ref={dropdownRef}
              className="relative"
              onMouseEnter={() => setDropdownOpen(true)}
              onMouseLeave={() => setDropdownOpen(false)}
            >
              <button
                type="button"
                onClick={() => setDropdownOpen(true)}
                aria-expanded={dropdownOpen}
                className={`flex items-center gap-1.5 text-sm font-medium py-2 transition-colors ${
                  isServiceActive || dropdownOpen
                    ? 'text-accent'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Services
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${
                    dropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {dropdownOpen ? (
                <div className="absolute top-full left-1/2 -translate-x-1/2 pt-2 w-[340px]">
                  <div className="rounded-2xl bg-[#0C1220]/98 backdrop-blur-xl border border-slate-400/15 shadow-2xl p-2 space-y-0.5">
                    {SERVICE_LINKS.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors ${
                          pathname === item.href
                            ? 'bg-accent/15 text-accent font-medium'
                            : 'text-text-secondary hover:bg-bg-surface hover:text-text-primary'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span className="text-[11px] font-mono text-warm shrink-0">
                          {item.price}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <Link
              href="/pricing-order"
              className={`text-sm font-medium transition-colors ${
                pathname === '/pricing-order'
                  ? 'text-accent'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Pricing
            </Link>

            <Link
              href="/case-studies"
              className={`text-sm font-medium transition-colors ${
                pathname === '/case-studies'
                  ? 'text-accent'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Case Studies
            </Link>

            <Link
              href="/free-trial"
              className={`text-sm font-medium transition-colors ${
                pathname === '/free-trial'
                  ? 'text-accent'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Free Trial
            </Link>

            <button
              type="button"
              id="callBtn"
              onClick={() => setDemoModalOpen(true)}
              className="px-5 py-2.5 rounded-[10px] bg-accent hover:bg-[#14E5BC] text-[#06090F] font-display font-semibold text-sm shadow-accent transition-all hover:-translate-y-0.5"
            >
              Book Demo
            </button>
          </nav>

          {/* Mobile Hamburger Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="md:hidden w-10 h-10 rounded-xl bg-bg-card border border-slate-400/15 flex items-center justify-center text-text-primary hover:border-accent transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-[95] md:hidden">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            id="navMenu"
            className="absolute top-[84px] right-0 bottom-0 w-[300px] max-w-[88vw] bg-[#06090F]/98 backdrop-blur-xl border-l border-slate-400/15 overflow-y-auto p-6 flex flex-col gap-2"
          >
            <Link
              href="/"
              className={`px-3 py-2.5 rounded-xl text-sm font-medium ${
                pathname === '/' ? 'bg-accent/15 text-accent' : 'text-text-primary hover:bg-bg-card'
              }`}
            >
              Home
            </Link>

            <div>
              <button
                type="button"
                onClick={() => setMobileServicesOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium text-text-primary hover:bg-bg-card"
              >
                Services
                <ChevronDown
                  className={`w-4 h-4 text-accent transition-transform ${
                    mobileServicesOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {mobileServicesOpen ? (
                <div className="mt-1 ml-3 pl-3 border-l border-slate-400/15 space-y-1">
                  {SERVICE_LINKS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="block py-2 text-xs text-text-secondary hover:text-accent"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>

            <Link
              href="/pricing-order"
              className="px-3 py-2.5 rounded-xl text-sm font-medium text-text-primary hover:bg-bg-card"
            >
              Pricing &amp; Order Builder
            </Link>
            <Link
              href="/case-studies"
              className="px-3 py-2.5 rounded-xl text-sm font-medium text-text-primary hover:bg-bg-card"
            >
              Case Studies
            </Link>
            <Link
              href="/how-it-works"
              className="px-3 py-2.5 rounded-xl text-sm font-medium text-text-primary hover:bg-bg-card"
            >
              How It Works
            </Link>
            <Link
              href="/about"
              className="px-3 py-2.5 rounded-xl text-sm font-medium text-text-primary hover:bg-bg-card"
            >
              About Us
            </Link>
            <Link
              href="/faq"
              className="px-3 py-2.5 rounded-xl text-sm font-medium text-text-primary hover:bg-bg-card"
            >
              FAQs
            </Link>
            <Link
              href="/blog"
              className="px-3 py-2.5 rounded-xl text-sm font-medium text-text-primary hover:bg-bg-card"
            >
              Blog
            </Link>
            <Link
              href="/contact"
              className="px-3 py-2.5 rounded-xl text-sm font-medium text-text-primary hover:bg-bg-card"
            >
              Contact Us
            </Link>

            <div className="mt-4 pt-4 border-t border-slate-400/15 space-y-3">
              <Link href="/free-trial" className="btn-primary w-full text-sm py-3">
                Start Free Trial <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setDemoModalOpen(true);
                }}
                className="btn-outline w-full text-sm py-3"
              >
                Book 30-Min Demo
              </button>
              <Link
                href="/admin"
                className="flex items-center justify-center gap-2 text-xs text-text-muted hover:text-accent pt-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Admin Dashboard
              </Link>
            </div>
          </aside>
        </div>
      ) : null}

      <BookDemoModal
        open={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        sourcePage={pathname || '/'}
      />
    </>
  );
}
