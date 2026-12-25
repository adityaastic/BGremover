import Link from 'next/link';
import { ArrowRight, Car, Bike, Check, Upload, Scissors, Download } from 'lucide-react';
import LandingShowcase from '@/components/LandingShowcase';
import { getCustomerSession } from '@/lib/customer-auth';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const user = await getCustomerSession().catch(() => null);

  return (
    <div className="bg-bg text-text-primary">
      {/* Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-20 lg:pt-20 lg:pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-6">
            <p className="section-label">TSW Auto AI · Automotive Background Studio</p>
            <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[54px] leading-[1.06] tracking-tight text-white">
              Remove. Replace. Transform.
            </h1>
            <p className="text-base text-text-secondary leading-relaxed max-w-md">
              Upload any car or motorcycle photo. Remove cluttered backgrounds locally with AI, place
              your vehicle into a clean studio backdrop, and export in seconds.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={user ? '/dashboard' : '/signup'}
                className="btn-primary"
              >
                {user ? 'Open Dashboard' : 'Start Free — 2 Images'}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href={user ? '/editor' : '/login'}
                className="btn-outline"
              >
                {user ? 'Open Editor' : 'Log In'}
              </Link>
            </div>

            <div className="pt-4 border-t border-white/[0.07] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-text-muted font-mono">
              <span className="inline-flex items-center gap-1.5 text-text-secondary">
                <Car className="w-3.5 h-3.5 text-accent" /> Cars
              </span>
              <span className="inline-flex items-center gap-1.5 text-text-secondary">
                <Bike className="w-3.5 h-3.5 text-accent" /> Motorcycles
              </span>
              <span>2 Free Images</span>
              <span>Then $0.29 / image</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <LandingShowcase />
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-white/[0.07]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
          <div className="max-w-lg mb-12">
            <p className="section-label mb-2">Workflow</p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">
              Three steps from street photo to showroom listing.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="studio-panel p-6 space-y-3">
              <div className="w-9 h-9 rounded-lg bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-accent">
                <Upload className="w-4 h-4" />
              </div>
              <p className="font-mono text-xs text-text-muted">01</p>
              <h3 className="font-display font-semibold text-lg text-white">Upload Car or Bike</h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Choose Car or Motorcycle and drop your JPG, PNG, or WEBP photo directly from your
                computer or phone.
              </p>
            </div>

            <div className="studio-panel p-6 space-y-3">
              <div className="w-9 h-9 rounded-lg bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-accent">
                <Scissors className="w-4 h-4" />
              </div>
              <p className="font-mono text-xs text-text-muted">02</p>
              <h3 className="font-display font-semibold text-lg text-white">Automatic AI Cutout</h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Our local neural segmentation model cleanly isolates wheels, mirrors, and body lines
                into a crisp transparent PNG.
              </p>
            </div>

            <div className="studio-panel p-6 space-y-3">
              <div className="w-9 h-9 rounded-lg bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-accent">
                <Download className="w-4 h-4" />
              </div>
              <p className="font-mono text-xs text-text-muted">03</p>
              <h3 className="font-display font-semibold text-lg text-white">Replace & Export</h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Pick a studio showroom backdrop or upload your own background, fine-tune scale and
                placement, and download.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Simple Pricing */}
      <section id="pricing" className="border-t border-white/[0.07]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
          <div className="max-w-lg mb-12">
            <p className="section-label mb-2">Simple Pricing</p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">
              Try it free. Pay only per image after that.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
            <div className="studio-panel p-7 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <p className="font-mono text-xs uppercase tracking-wider text-text-muted">
                  Free Trial
                </p>
                <div className="flex items-baseline gap-2">
                  <span className="font-display font-bold text-4xl text-white">$0</span>
                  <span className="text-sm text-text-secondary">first 2 images</span>
                </div>
                <p className="text-sm text-text-secondary">
                  Test real AI vehicle background removal and studio replacement on your own cars or
                  bikes.
                </p>
                <ul className="pt-3 space-y-2 text-sm text-text-secondary">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-accent shrink-0" />2 free processed images per
                    account
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-accent shrink-0" />
                    Transparent PNG & studio backdrop gallery
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-accent shrink-0" />
                    Download up to 500 KB
                  </li>
                </ul>
              </div>
              <Link href={user ? '/dashboard' : '/signup'} className="btn-outline w-full">
                {user ? 'Go to Dashboard' : 'Create Free Account'}
              </Link>
            </div>

            <div className="studio-panel p-7 border-accent/35 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <p className="font-mono text-xs uppercase tracking-wider text-accent">
                  Standard Usage
                </p>
                <div className="flex items-baseline gap-2">
                  <span className="font-display font-bold text-4xl text-white">$0.29</span>
                  <span className="text-sm text-text-secondary">per image</span>
                </div>
                <p className="text-sm text-text-secondary">
                  Transparent per-image pricing after your 2 free images. Usage tracked per account
                  with no subscription lock-in.
                </p>
                <ul className="pt-3 space-y-2 text-sm text-text-secondary">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-accent shrink-0" />
                    Full HD PNG & JPG downloads unlocked
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-accent shrink-0" />
                    Custom background uploads & saved projects
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-accent shrink-0" />
                    Working & Completed project folders
                  </li>
                </ul>
              </div>
              <Link href={user ? '/editor' : '/signup'} className="btn-primary w-full">
                {user ? 'Open Studio Editor' : 'Get Started'}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
