'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MessageCircle, ChevronRight, Cookie, X } from 'lucide-react';

export default function FloatingWidgets({ settings }) {
  const pathname = usePathname();
  const [showSticky, setShowSticky] = useState(false);
  const [cookieDismissed, setCookieDismissed] = useState(true);

  useEffect(() => {
    const onScroll = () => setShowSticky(window.scrollY > 520);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('digi5_cookie_consent');
      if (!saved) setCookieDismissed(false);
    } catch {
      setCookieDismissed(true);
    }
  }, []);

  const acceptCookies = (choice) => {
    try {
      localStorage.setItem('digi5_cookie_consent', choice);
    } catch {}
    setCookieDismissed(true);
  };

  if (pathname?.startsWith('/admin')) return null;

  const hideStickyOnRoutes = ['/pricing-order', '/free-trial'];
  const allowSticky =
    settings?.homepage?.showStickyBar !== false && !hideStickyOnRoutes.includes(pathname);
  const whatsappNumber = settings?.whatsappNumber || '919718915322';
  const promoText =
    settings?.homepage?.stickyPromoText ||
    'Try us free — send 3 images, get retouched samples in 24 hours';

  return (
    <>
      {/* Desktop Sticky Bottom Promo Bar (>900px) */}
      {allowSticky ? (
        <div
          className={`hidden lg:block fixed bottom-0 left-0 right-0 z-[80] bg-[#0C1220]/95 backdrop-blur-xl border-t border-accent/20 transition-transform duration-300 ${
            showSticky ? 'translate-y-0' : 'translate-y-full'
          }`}
        >
          <div className="max-w-container mx-auto px-6 py-3 flex items-center justify-between gap-4">
            <p className="text-sm text-text-primary font-medium flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
              {promoText}
            </p>
            <div className="flex items-center gap-3">
              <Link
                href="/pricing-order"
                className="px-4 py-2 rounded-lg border border-slate-400/20 text-xs font-display font-semibold text-text-primary hover:border-accent hover:text-accent transition-colors"
              >
                See pricing
              </Link>
              <Link
                href="/free-trial"
                className="px-4 py-2 rounded-lg bg-accent text-[#06090F] text-xs font-display font-semibold hover:bg-[#14E5BC] transition-colors inline-flex items-center gap-1"
              >
                Start your free trial <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      {/* WhatsApp FAB — lifted cleanly above sticky promo bar when active */}
      {settings?.homepage?.showWhatsappFab !== false ? (
        <a
          id="whatsapp"
          href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
            "Hi Digi5 Studios, I'd like to discuss photo editing services."
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with Digi5 Studios on WhatsApp"
          className={`fixed right-5 z-[90] w-12 h-12 rounded-full bg-whatsapp text-white shadow-xl shadow-black/40 flex items-center justify-center hover:scale-110 transition-all duration-300 ${
            allowSticky && showSticky ? 'bottom-5 lg:bottom-[76px]' : 'bottom-5'
          }`}
        >
          <MessageCircle className="w-6 h-6 fill-current" />
        </a>
      ) : null}

      {/* Cookie & Privacy Consent Control */}
      {!cookieDismissed ? (
        <div className="fixed bottom-5 left-5 z-[92] max-w-sm w-[calc(100vw-5.5rem)] rounded-2xl bg-[#0C1220]/98 border border-slate-400/20 p-4 shadow-2xl backdrop-blur-xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-accent">
              <Cookie className="w-4 h-4" /> Privacy &amp; Cookies
            </div>
            <button
              type="button"
              onClick={() => acceptCookies('essential')}
              aria-label="Dismiss cookie banner"
              className="text-text-muted hover:text-text-primary"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-text-secondary mt-2 leading-relaxed">
            We use essential cookies for order session persistence and security. Read our{' '}
            <Link href="/privacy-policy" className="text-accent underline">
              Privacy Policy
            </Link>
            .
          </p>
          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              onClick={() => acceptCookies('all')}
              className="px-3 py-1.5 rounded-lg bg-accent text-[#06090F] text-xs font-display font-semibold hover:bg-[#14E5BC]"
            >
              Accept all
            </button>
            <button
              type="button"
              onClick={() => acceptCookies('essential')}
              className="px-3 py-1.5 rounded-lg border border-slate-400/20 text-xs text-text-secondary hover:text-text-primary"
            >
              Essential only
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
