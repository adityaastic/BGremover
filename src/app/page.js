import Link from 'next/link';
import {
  ArrowRight,
  Car,
  Bike,
  Check,
  Upload,
  Scissors,
  Download,
  Cpu,
  Layers,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import BeforeAfterSlider from '@/components/BeforeAfterSlider';
import LandingShowcase from '@/components/LandingShowcase';
import { getCustomerSession } from '@/lib/customer-auth';

export const dynamic = 'force-dynamic';

const CAR_TRANSFORMATIONS = [
  {
    title: 'Service Bay → Kia Lallier Vimont Showroom',
    model: 'BMW X1 xDrive SUV',
    before: '/images/showcase/dealer-bmw-before.webp',
    after: '/images/showcase/dealer-bmw-after.webp',
    beforeLabel: 'SERVICE BAY',
    afterLabel: 'KIA LALLIER VIMONT',
  },
  {
    title: 'Service Bay → Lallier Honda Chambly Showroom',
    model: 'Honda Civic Sport',
    before: '/images/showcase/dealer-civic-before.webp',
    after: '/images/showcase/dealer-civic-after.webp',
    beforeLabel: 'SERVICE BAY',
    afterLabel: 'HONDA CHAMBLY',
  },
  {
    title: 'Service Bay → Honda Lallier Montreal Showroom',
    model: 'Subaru WRX Performance',
    before: '/images/showcase/dealer-wrx-before.webp',
    after: '/images/showcase/dealer-wrx-after.webp',
    beforeLabel: 'SERVICE BAY',
    afterLabel: 'HONDA MONTREAL',
  },
];

const BIKE_TRANSFORMATIONS = [
  {
    title: 'Superbike → Pure White Studio',
    model: 'Ducati SuperSport',
    before: '/images/showcase/bike-ducati-before.webp',
    after: '/images/showcase/bike-ducati-after.webp',
    beforeLabel: 'GARAGE',
    afterLabel: 'WHITE STUDIO',
  },
  {
    title: 'Electric Street Bike → Canyon Highway',
    model: 'Harley-Davidson LiveWire',
    before: '/images/showcase/bike-livewire-before.webp',
    after: '/images/showcase/bike-livewire-after.webp',
    beforeLabel: 'WALL',
    afterLabel: 'CANYON SUNSET',
  },
  {
    title: 'Cruiser Motorcycle → Obsidian Showroom',
    model: 'Matte Black Cruiser',
    before: '/images/showcase/bike-cruiser-before.webp',
    after: '/images/showcase/bike-cruiser-after.webp',
    beforeLabel: 'ROAD',
    afterLabel: 'OBSIDIAN STUDIO',
  },
];

export default async function HomePage() {
  const user = await getCustomerSession().catch(() => null);

  return (
    <div className="bg-white text-text-primary">
      {/* 1. HERO SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-20 lg:pt-14 lg:pb-24">
        {/* Top TEAM SQUAREWORK Story Banner */}
        <div className="mb-10 rounded-2xl border border-gray-200 bg-bg-subtle p-6 sm:p-8 space-y-3">
          <p className="section-label">TEAM SQUAREWORK · Serving the Automotive Industry Since 2015</p>
          <p className="text-sm sm:text-base text-text-secondary leading-relaxed max-w-5xl">
            <strong className="text-text-primary font-semibold">TEAM SQUAREWORK</strong> has been
            serving the automotive industry since 2015, providing car image editing services and
            working with multiple car dealerships. Building on that experience, we created{' '}
            <strong className="text-text-primary font-semibold">TSW Auto AI</strong>—an AI-powered
            platform designed to help dealerships save time, improve marketing, and unlock more
            profit potential. With smarter AI car image editing, faster turnaround, and professional
            visuals, TSW Auto AI helps automotive businesses showcase vehicles better, attract
            attention, and create more opportunities for sales.
          </p>
          <p className="font-display font-bold text-base sm:text-lg text-text-primary pt-1">
            “Better Images. Less Time. Lower Costs. Higher Profit Potential.”
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-6">
            <p className="section-label">TSW Auto AI · Remove. Replace. Transform.</p>
            <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[52px] leading-[1.06] text-text-primary">
              Transform Your Vehicle Photos with AI
            </h1>
            <p className="text-base text-text-secondary leading-relaxed max-w-md">
              Turn messy dealership service-bay or lot photos into grounded, branded LED showroom
              visuals with realistic floor shadows and glossy reflections in seconds.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href={user ? '/dashboard' : '/signup'} className="btn-primary">
                {user ? 'Open Dashboard' : 'Start Editing Free'}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a href="#showcase" className="btn-outline">
                Explore Examples
              </a>
            </div>

            <div className="pt-5 border-t border-gray-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-text-muted font-mono">
              <span className="inline-flex items-center gap-1.5 text-text-secondary">
                <Car className="w-3.5 h-3.5 text-accent" /> Cars &amp; SUVs
              </span>
              <span className="inline-flex items-center gap-1.5 text-text-secondary">
                <Bike className="w-3.5 h-3.5 text-accent" /> Motorcycles
              </span>
              <span>First 2 Free</span>
              <span>$0.29 / image after</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <BeforeAfterSlider
              beforeImage="/images/showcase/dealer-bmw-before.webp"
              afterImage="/images/showcase/dealer-bmw-after.webp"
              beforeLabel="ORIGINAL"
              afterLabel="TSW AUTO AI"
              caption="BMW X1 SUV — Service Bay to Kia Lallier Vimont LED Showroom"
              alt="BMW X1 SUV before and after AI dealership showroom background replacement"
              aspectClass="aspect-[4/3]"
              initialPosition={46}
              priority
            />
          </div>
        </div>
      </section>

      {/* 2. HOW IT WORKS (3 Simple Steps) */}
      <section id="how-it-works" className="bg-bg-subtle border-y border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
          <div className="max-w-xl mb-12">
            <p className="section-label mb-2">How It Works</p>
            <h2 className="font-display font-bold text-3xl text-text-primary">
              Three steps from raw photo to showroom-ready image.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-accent">
                <Upload className="w-4 h-4" />
              </div>
              <p className="font-mono text-xs text-text-muted">STEP 01</p>
              <h3 className="font-display font-semibold text-lg text-text-primary">
                Upload Car or Bike
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Select Car or Bike and drop any JPG, PNG, or WEBP photo directly into the studio.
              </p>
            </div>

            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-accent">
                <Scissors className="w-4 h-4" />
              </div>
              <p className="font-mono text-xs text-text-muted">STEP 02</p>
              <h3 className="font-display font-semibold text-lg text-text-primary">
                Automatic Local AI Cutout
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Our local neural segmentation model removes the background cleanly and creates a
                transparent PNG with sharp wheel and mirror edges.
              </p>
            </div>

            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-accent">
                <Download className="w-4 h-4" />
              </div>
              <p className="font-mono text-xs text-text-muted">STEP 03</p>
              <h3 className="font-display font-semibold text-lg text-text-primary">
                Replace Backdrop &amp; Export
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Place your vehicle onto a studio showroom or custom background, adjust scale and
                position, and download instantly.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. BEFORE & AFTER SHOWCASE (4 Distinct Vehicles & Workflows) */}
      <section id="showcase" className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="max-w-xl mb-10">
          <p className="section-label mb-2">Before &amp; After Showcase</p>
          <h2 className="font-display font-bold text-3xl text-text-primary">
            Real cutouts. Real studio replacements.
          </h2>
          <p className="text-sm text-text-secondary mt-2">
            Inspect both transparent PNG isolation and full studio/outdoor backdrop compositing
            across cars and motorcycles.
          </p>
        </div>

        <LandingShowcase />
      </section>

      {/* 4. CAR PHOTO TRANSFORMATIONS */}
      <section className="bg-bg-subtle border-y border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-xl">
              <p className="section-label mb-2">Cars &amp; SUVs</p>
              <h2 className="font-display font-bold text-3xl text-text-primary">
                Car Photo Transformations
              </h2>
              <p className="text-sm text-text-secondary mt-2">
                Consistent dealership photography across sports coupes, performance sedans, and
                modern SUVs from any angle.
              </p>
            </div>
            <Link
              href={user ? '/editor?vehicle=car' : '/signup'}
              className="btn-outline self-start sm:self-auto"
            >
              Edit a Car Photo <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {CAR_TRANSFORMATIONS.map((item) => (
              <div key={item.model} className="space-y-3">
                <BeforeAfterSlider
                  beforeImage={item.before}
                  afterImage={item.after}
                  beforeLabel={item.beforeLabel}
                  afterLabel={item.afterLabel}
                  alt={item.title}
                  aspectClass="aspect-[4/3]"
                  initialPosition={44}
                />
                <div>
                  <p className="font-display font-semibold text-sm text-text-primary">{item.model}</p>
                  <p className="text-xs text-text-muted">{item.title}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. MOTORCYCLE PHOTO TRANSFORMATIONS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="section-label mb-2">Motorcycles &amp; Superbikes</p>
            <h2 className="font-display font-bold text-3xl text-text-primary">
              Motorcycle Photo Transformations
            </h2>
            <p className="text-sm text-text-secondary mt-2">
              Clean isolation around spoked wheels, handlebars, mirrors, and exhausts for commercial
              bike listings.
            </p>
          </div>
          <Link
            href={user ? '/editor?vehicle=bike' : '/signup'}
            className="btn-outline self-start sm:self-auto"
          >
            Edit a Bike Photo <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {BIKE_TRANSFORMATIONS.map((item) => (
            <div key={item.model} className="space-y-3">
              <BeforeAfterSlider
                beforeImage={item.before}
                afterImage={item.after}
                beforeLabel={item.beforeLabel}
                afterLabel={item.afterLabel}
                alt={item.title}
                aspectClass="aspect-[16/10]"
                initialPosition={44}
              />
              <div>
                <p className="font-display font-semibold text-sm text-text-primary">{item.model}</p>
                <p className="text-xs text-text-muted">{item.title}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. WHY CHOOSE TSW AUTO AI */}
      <section className="bg-bg-subtle border-y border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
          <div className="max-w-xl mb-12">
            <p className="section-label mb-2">Why TSW Auto AI</p>
            <h2 className="font-display font-bold text-3xl text-text-primary">
              Purpose-built for automotive photography.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-2.5">
              <Cpu className="w-5 h-5 text-accent" />
              <h3 className="font-display font-semibold text-base text-text-primary">
                Real Local AI Engine
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Neural segmentation runs directly on our server without sending your inventory to
                external third-party AI APIs.
              </p>
            </div>

            <div className="space-y-2.5">
              <Layers className="w-5 h-5 text-accent" />
              <h3 className="font-display font-semibold text-base text-text-primary">
                Showroom Backdrops
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Switch between studio cycloramas, concrete galleries, outdoor roads, or upload your
                own branded dealership backdrop.
              </p>
            </div>

            <div className="space-y-2.5">
              <Zap className="w-5 h-5 text-accent" />
              <h3 className="font-display font-semibold text-base text-text-primary">
                Fast Project Workflow
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Organize edits cleanly into Working Projects and Completed Projects, and resume or
                re-download anytime.
              </p>
            </div>

            <div className="space-y-2.5">
              <ShieldCheck className="w-5 h-5 text-accent" />
              <h3 className="font-display font-semibold text-base text-text-primary">
                Accurate Proportions
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Reposition and scale cars and bikes cleanly with aspect-ratio locking so wheels and
                body lines never distort.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 7. SIMPLE PRICING */}
      <section id="pricing" className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="max-w-xl mb-12">
          <p className="section-label mb-2">Pricing</p>
          <h2 className="font-display font-bold text-3xl text-text-primary">
            Start free. Simple per-image pricing after.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
          <div className="studio-panel p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <p className="font-mono text-xs uppercase tracking-wider text-text-muted">
                Free Trial
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-display font-bold text-4xl text-text-primary">$0</span>
                <span className="text-sm text-text-secondary">first 2 images</span>
              </div>
              <p className="text-sm text-text-secondary">
                Try real AI vehicle cutouts and backdrop replacement on your own car or bike photos.
              </p>
              <ul className="pt-3 space-y-2.5 text-sm text-text-secondary">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-accent shrink-0" />2 free processed images per
                  account
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-accent shrink-0" />
                  Transparent PNG &amp; built-in studio gallery
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-accent shrink-0" />
                  Web-ready downloads up to 500 KB
                </li>
              </ul>
            </div>
            <Link href={user ? '/dashboard' : '/signup'} className="btn-outline w-full">
              {user ? 'Open Dashboard' : 'Start Editing Free'}
            </Link>
          </div>

          <div className="studio-panel p-8 border-gray-900 bg-bg-subtle flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <p className="font-mono text-xs uppercase tracking-wider text-accent">
                Pay-As-You-Go
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-display font-bold text-4xl text-text-primary">$0.29</span>
                <span className="text-sm text-text-secondary">per image</span>
              </div>
              <p className="text-sm text-text-secondary">
                No monthly subscription required. Track usage per processed vehicle with full HD
                export unlocked.
              </p>
              <ul className="pt-3 space-y-2.5 text-sm text-text-secondary">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-accent shrink-0" />
                  Full HD PNG &amp; JPG downloads unlocked
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-accent shrink-0" />
                  Custom background uploads &amp; saved projects
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-accent shrink-0" />
                  Working &amp; Completed project folders
                </li>
              </ul>
            </div>
            <Link href={user ? '/editor' : '/signup'} className="btn-primary w-full">
              {user ? 'Open Image Editor' : 'Create Free Account'}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
