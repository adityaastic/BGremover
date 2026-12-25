import Link from 'next/link';
import { Mail, Globe, ShieldCheck } from 'lucide-react';

export default function SiteFooter({ settings }) {
  const email = settings?.contactEmail || 'reachus@digi5studios.com';
  const legalName = settings?.legalName || 'A&M Digi5 Studios Pvt Ltd';

  return (
    <footer className="bg-[#05080E] border-t border-slate-400/10 pt-16 pb-24 lg:pb-16">
      <div className="max-w-container mx-auto px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.8fr_1fr_1fr_1fr] gap-10 pb-12 border-b border-slate-400/10">
          {/* Column 1: Brand */}
          <div className="space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-accent to-accent-dim text-[#06090F] font-display font-black text-lg">
                5
              </span>
              <span className="font-display font-bold tracking-tight text-lg text-text-primary">
                DIGI<span className="text-accent">5</span> STUDIOS
              </span>
            </Link>
            <p className="text-[13px] text-text-secondary leading-relaxed max-w-xs">
              Professional photo editing services since 2009. Based in New Delhi, serving 20+
              countries worldwide with 250+ specialist editors and 24-hour turnaround.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <a
                href={settings?.socialLinks?.facebook || 'https://www.facebook.com/digi5studio'}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="w-9 h-9 rounded-lg bg-bg-card border border-slate-400/15 flex items-center justify-center text-text-secondary hover:text-accent hover:border-accent/40 transition-colors text-xs font-mono"
              >
                FB
              </a>
              <a
                href={settings?.socialLinks?.twitter || 'https://twitter.com/digi5studios'}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X Twitter"
                className="w-9 h-9 rounded-lg bg-bg-card border border-slate-400/15 flex items-center justify-center text-text-secondary hover:text-accent hover:border-accent/40 transition-colors text-xs font-mono"
              >
                X
              </a>
              <a
                href={
                  settings?.socialLinks?.linkedin ||
                  'https://www.linkedin.com/company/digi-5-studios-pvt.-ltd'
                }
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                className="w-9 h-9 rounded-lg bg-bg-card border border-slate-400/15 flex items-center justify-center text-text-secondary hover:text-accent hover:border-accent/40 transition-colors text-xs font-mono"
              >
                IN
              </a>
            </div>
          </div>

          {/* Column 2: Services */}
          <div>
            <h4 className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted mb-4">
              Services
            </h4>
            <ul className="space-y-2.5 text-sm text-text-secondary">
              <li>
                <Link href="/ecommerce-image-editing" className="hover:text-accent transition-colors">
                  E-commerce Editing
                </Link>
              </li>
              <li>
                <Link href="/apparel-image-editing" className="hover:text-accent transition-colors">
                  Ghost Mannequin &amp; Apparel
                </Link>
              </li>
              <li>
                <Link
                  href="/product-photo-editing-and-enhancement"
                  className="hover:text-accent transition-colors"
                >
                  Product Photo Retouching
                </Link>
              </li>
              <li>
                <Link
                  href="/clipping-path-and-background-removal"
                  className="hover:text-accent transition-colors"
                >
                  Clipping Path &amp; Masking
                </Link>
              </li>
              <li>
                <Link
                  href="/automotive-photo-editing-services"
                  className="hover:text-accent transition-colors"
                >
                  Automotive Photo Editing
                </Link>
              </li>
              <li>
                <Link
                  href="/fashion-and-portrait-editing"
                  className="hover:text-accent transition-colors"
                >
                  Fashion &amp; Portrait Editing
                </Link>
              </li>
              <li>
                <Link href="/real-estate-photo-editing" className="hover:text-accent transition-colors">
                  Real Estate Photo Editing
                </Link>
              </li>
              <li>
                <Link href="/creative-compositing" className="hover:text-accent transition-colors">
                  Creative Compositing
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Company */}
          <div>
            <h4 className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted mb-4">
              Company
            </h4>
            <ul className="space-y-2.5 text-sm text-text-secondary">
              <li>
                <Link href="/about" className="hover:text-accent transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/case-studies" className="hover:text-accent transition-colors">
                  Case Studies
                </Link>
              </li>
              <li>
                <Link href="/how-it-works" className="hover:text-accent transition-colors">
                  How It Works
                </Link>
              </li>
              <li>
                <Link href="/blog" className="hover:text-accent transition-colors">
                  Blog &amp; Guides
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:text-accent transition-colors">
                  FAQs
                </Link>
              </li>
              <li>
                <Link href="/outsource-photo-editing" className="hover:text-accent transition-colors">
                  Outsource Photo Editing
                </Link>
              </li>
              <li>
                <Link href="/pixelz-alternative" className="hover:text-accent transition-colors">
                  Pixelz Alternative
                </Link>
              </li>
              <li>
                <Link href="/human-vs-ai-editing" className="hover:text-accent transition-colors">
                  Human vs AI Editing
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Get Started */}
          <div>
            <h4 className="font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted mb-4">
              Get Started
            </h4>
            <ul className="space-y-2.5 text-sm text-text-secondary">
              <li>
                <Link href="/free-trial" className="text-accent font-medium hover:underline">
                  Start Free Trial (3 Images)
                </Link>
              </li>
              <li>
                <Link href="/pricing-order" className="hover:text-accent transition-colors">
                  Pricing &amp; Order Builder
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-accent transition-colors">
                  Contact &amp; Book Demo
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-accent transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/privacy-policy" className="hover:text-accent transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 text-text-muted hover:text-accent transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Admin Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-muted">
          <p className="flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-accent" />
            © {new Date().getFullYear()} {legalName}. All rights reserved.
          </p>
          <a
            href={`mailto:${email}`}
            className="inline-flex items-center gap-1.5 text-text-secondary hover:text-accent transition-colors"
          >
            <Mail className="w-3.5 h-3.5 text-accent" />
            Email us: {email}
          </a>
        </div>
      </div>
    </footer>
  );
}
