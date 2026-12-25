import connectDB from '@/lib/db';
import { WebsiteSetting } from '@/models';

export const DEFAULT_HOMEPAGE_CONTENT = {
  showStoryBanner: true,
  storyLabel: 'TEAM SQUAREWORK · Serving the Automotive Industry Since 2015',
  storyText:
    'TEAM SQUAREWORK has been serving the automotive industry since 2015, providing car image editing services and working with multiple car dealerships. Building on that experience, we created TSW Auto AI—an AI-powered platform designed to help dealerships save time, improve marketing, and unlock more profit potential. With smarter AI car image editing, faster turnaround, and professional visuals, TSW Auto AI helps automotive businesses showcase vehicles better, attract attention, and create more opportunities for sales.',
  storyQuote: '“Better Images. Less Time. Lower Costs. Higher Profit Potential.”',

  heroEyebrow: 'TSW Auto AI · Remove. Replace. Transform.',
  heroTitle: 'Transform Your Vehicle Photos with AI',
  heroSubtitle:
    'Turn messy dealership service-bay or lot photos into grounded, branded LED showroom visuals with realistic floor shadows and glossy reflections in seconds.',
  heroPrimaryCta: 'Start Editing Free',
  heroSecondaryCta: 'Explore Examples',
  heroBeforeImage: '/images/showcase/dealer-bmw-before.webp',
  heroAfterImage: '/images/showcase/dealer-bmw-after.webp',
  heroBeforeLabel: 'ORIGINAL',
  heroAfterLabel: 'TSW AUTO AI',
  heroCaption: 'BMW X1 SUV — Service Bay to Kia Lallier Vimont LED Showroom',

  howItWorksLabel: 'How It Works',
  howItWorksTitle: 'Three steps from raw photo to showroom-ready image.',
  steps: [
    {
      title: 'Upload Car or Bike',
      description: 'Select Car or Bike and drop any JPG, PNG, or WEBP photo directly into the studio.',
    },
    {
      title: 'Automatic Local AI Cutout',
      description:
        'Our local neural segmentation model removes the background cleanly and creates a transparent PNG with sharp wheel and mirror edges.',
    },
    {
      title: 'Replace Backdrop & Export',
      description:
        'Place your vehicle onto a studio showroom or custom background, adjust scale and position, and download instantly.',
    },
  ],

  showcaseLabel: 'Before & After Showcase',
  showcaseTitle: 'Real cutouts. Real studio replacements.',
  showcaseSubtitle:
    'Inspect both transparent PNG isolation and full studio/outdoor backdrop compositing across cars and motorcycles.',
  showcaseExamples: [
    {
      id: 'car-transparent',
      tab: 'Car → Transparent',
      title: 'Original Dealership Bay Photo → Transparent PNG',
      subtitle:
        'White BMW X1 isolated cleanly from a busy service bay with crisp edges around tires, mirrors, and glass.',
      before: '/images/showcase/dealer-bmw-before.webp',
      after: '/images/showcase/dealer-bmw-cutout.webp',
      beforeLabel: 'ORIGINAL CAR',
      afterLabel: 'TRANSPARENT PNG',
      beforeCheckerboard: false,
      afterCheckerboard: true,
    },
    {
      id: 'car-studio',
      tab: 'Transparent → Dealership Showroom',
      title: 'Transparent Car → Branded LED Showroom',
      subtitle:
        'Honda Civic composited onto Lallier Honda Chambly LED showroom with realistic tire shadow and glossy floor reflection.',
      before: '/images/showcase/dealer-civic-cutout.webp',
      after: '/images/showcase/dealer-civic-after.webp',
      beforeLabel: 'TRANSPARENT PNG',
      afterLabel: 'DEALERSHIP SHOWROOM',
      beforeCheckerboard: true,
      afterCheckerboard: false,
    },
    {
      id: 'bike-transparent',
      tab: 'Bike → Transparent',
      title: 'Original Bike Photo → Transparent PNG',
      subtitle:
        'Ducati SuperSport lifted cleanly from a dim garage with sharp spokes, mirrors, and fairings.',
      before: '/images/showcase/bike-ducati-before.webp',
      after: '/images/showcase/bike-ducati-cutout.webp',
      beforeLabel: 'ORIGINAL BIKE',
      afterLabel: 'TRANSPARENT PNG',
      beforeCheckerboard: false,
      afterCheckerboard: true,
    },
    {
      id: 'bike-outdoor',
      tab: 'Bike → Cinematic',
      title: 'Transparent Bike → Cinematic Outdoor Background',
      subtitle: 'Harley-Davidson LiveWire placed directly onto a red-rock canyon sunset highway.',
      before: '/images/showcase/bike-livewire-cutout.webp',
      after: '/images/showcase/bike-livewire-after.webp',
      beforeLabel: 'TRANSPARENT PNG',
      afterLabel: 'CINEMATIC OUTDOOR',
      beforeCheckerboard: true,
      afterCheckerboard: false,
    },
  ],

  carsLabel: 'Cars & SUVs',
  carsTitle: 'Car Photo Transformations',
  carsSubtitle:
    'Consistent dealership photography across sports coupes, performance sedans, and modern SUVs from any angle.',
  carItems: [
    {
      model: 'BMW X1 xDrive SUV',
      title: 'Service Bay → Kia Lallier Vimont Showroom',
      before: '/images/showcase/dealer-bmw-before.webp',
      after: '/images/showcase/dealer-bmw-after.webp',
      beforeLabel: 'SERVICE BAY',
      afterLabel: 'KIA LALLIER VIMONT',
    },
    {
      model: 'Honda Civic Sport',
      title: 'Service Bay → Lallier Honda Chambly Showroom',
      before: '/images/showcase/dealer-civic-before.webp',
      after: '/images/showcase/dealer-civic-after.webp',
      beforeLabel: 'SERVICE BAY',
      afterLabel: 'HONDA CHAMBLY',
    },
    {
      model: 'Subaru WRX Performance',
      title: 'Service Bay → Honda Lallier Montreal Showroom',
      before: '/images/showcase/dealer-wrx-before.webp',
      after: '/images/showcase/dealer-wrx-after.webp',
      beforeLabel: 'SERVICE BAY',
      afterLabel: 'HONDA MONTREAL',
    },
  ],

  bikesLabel: 'Motorcycles & Superbikes',
  bikesTitle: 'Motorcycle Photo Transformations',
  bikesSubtitle:
    'Clean isolation around spoked wheels, handlebars, mirrors, and exhausts for commercial bike listings.',
  bikeItems: [
    {
      model: 'Ducati SuperSport',
      title: 'Superbike → Pure White Studio',
      before: '/images/showcase/bike-ducati-before.webp',
      after: '/images/showcase/bike-ducati-after.webp',
      beforeLabel: 'GARAGE',
      afterLabel: 'WHITE STUDIO',
    },
    {
      model: 'Harley-Davidson LiveWire',
      title: 'Electric Street Bike → Canyon Highway',
      before: '/images/showcase/bike-livewire-before.webp',
      after: '/images/showcase/bike-livewire-after.webp',
      beforeLabel: 'WALL',
      afterLabel: 'CANYON SUNSET',
    },
    {
      model: 'Matte Black Cruiser',
      title: 'Cruiser Motorcycle → Obsidian Showroom',
      before: '/images/showcase/bike-cruiser-before.webp',
      after: '/images/showcase/bike-cruiser-after.webp',
      beforeLabel: 'ROAD',
      afterLabel: 'OBSIDIAN STUDIO',
    },
  ],

  whyLabel: 'Why TSW Auto AI',
  whyTitle: 'Purpose-built for automotive photography.',
  whyItems: [
    {
      title: 'Real Local AI Engine',
      description:
        'Neural segmentation runs directly on our server without sending your inventory to external third-party AI APIs.',
    },
    {
      title: 'Showroom Backdrops',
      description:
        'Switch between studio cycloramas, dealership LED showrooms, outdoor roads, or upload your own branded backdrop.',
    },
    {
      title: 'Fast Project Workflow',
      description:
        'Organize edits cleanly into Working Projects and Completed Projects, and resume or re-download anytime.',
    },
    {
      title: 'Accurate Proportions',
      description:
        'Reposition and scale cars and bikes cleanly with aspect-ratio locking so wheels and body lines never distort.',
    },
  ],

  pricingLabel: 'Pricing',
  pricingTitle: 'Start free. Simple per-image pricing after.',
  freePlanTitle: 'Free Trial',
  freePlanPrice: '$0',
  freePlanUnit: 'first 2 images',
  freePlanDesc:
    'Try real AI vehicle cutouts and backdrop replacement on your own car or bike photos.',
  freePlanBullets: [
    '2 free processed images per account',
    'Transparent PNG & built-in studio gallery',
    'Web-ready downloads up to 500 KB',
  ],
  paidPlanTitle: 'Pay-As-You-Go',
  paidPlanPrice: '$0.29',
  paidPlanUnit: 'per image',
  paidPlanDesc:
    'No monthly subscription required. Track usage per processed vehicle with full HD export unlocked.',
  paidPlanBullets: [
    'Full HD PNG & JPG downloads unlocked',
    'Custom background uploads & saved projects',
    'Working & Completed project folders',
  ],
};

function cleanStr(val, fallback, maxLen = 1200) {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

function cleanImageUrl(val, fallback) {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed)) {
    return trimmed.slice(0, 600);
  }
  return fallback;
}

export function mergeHomepageContent(saved = null) {
  const d = DEFAULT_HOMEPAGE_CONTENT;
  if (!saved || typeof saved !== 'object') return d;

  const steps =
    Array.isArray(saved.steps) && saved.steps.length === 3
      ? saved.steps.map((s, idx) => ({
          title: cleanStr(s?.title, d.steps[idx].title, 120),
          description: cleanStr(s?.description, d.steps[idx].description, 400),
        }))
      : d.steps;

  const whyItems =
    Array.isArray(saved.whyItems) && saved.whyItems.length === 4
      ? saved.whyItems.map((w, idx) => ({
          title: cleanStr(w?.title, d.whyItems[idx].title, 120),
          description: cleanStr(w?.description, d.whyItems[idx].description, 400),
        }))
      : d.whyItems;

  const showcaseExamples =
    Array.isArray(saved.showcaseExamples) && saved.showcaseExamples.length > 0
      ? saved.showcaseExamples.slice(0, 6).map((ex, idx) => {
          const fb = d.showcaseExamples[idx] || d.showcaseExamples[0];
          return {
            id: cleanStr(ex?.id, fb.id || `ex-${idx + 1}`, 48),
            tab: cleanStr(ex?.tab, fb.tab, 60),
            title: cleanStr(ex?.title, fb.title, 140),
            subtitle: cleanStr(ex?.subtitle, fb.subtitle, 400),
            before: cleanImageUrl(ex?.before, fb.before),
            after: cleanImageUrl(ex?.after, fb.after),
            beforeLabel: cleanStr(ex?.beforeLabel, fb.beforeLabel, 40),
            afterLabel: cleanStr(ex?.afterLabel, fb.afterLabel, 40),
            beforeCheckerboard:
              typeof ex?.beforeCheckerboard === 'boolean'
                ? ex.beforeCheckerboard
                : fb.beforeCheckerboard,
            afterCheckerboard:
              typeof ex?.afterCheckerboard === 'boolean'
                ? ex.afterCheckerboard
                : fb.afterCheckerboard,
          };
        })
      : d.showcaseExamples;

  const cleanTransformList = (list, fallbackList) => {
    if (!Array.isArray(list) || list.length === 0) return fallbackList;
    return list.slice(0, 9).map((item, idx) => {
      const fb = fallbackList[idx] || fallbackList[0];
      return {
        model: cleanStr(item?.model, fb.model, 100),
        title: cleanStr(item?.title, fb.title, 140),
        before: cleanImageUrl(item?.before, fb.before),
        after: cleanImageUrl(item?.after, fb.after),
        beforeLabel: cleanStr(item?.beforeLabel, fb.beforeLabel, 40),
        afterLabel: cleanStr(item?.afterLabel, fb.afterLabel, 40),
      };
    });
  };

  const cleanBullets = (arr, fallbackArr) => {
    if (!Array.isArray(arr)) return fallbackArr;
    const cleaned = arr
      .map((s) => (typeof s === 'string' ? s.trim().slice(0, 160) : ''))
      .filter(Boolean)
      .slice(0, 8);
    return cleaned.length > 0 ? cleaned : fallbackArr;
  };

  return {
    showStoryBanner:
      typeof saved.showStoryBanner === 'boolean' ? saved.showStoryBanner : d.showStoryBanner,
    storyLabel: cleanStr(saved.storyLabel, d.storyLabel, 140),
    storyText: cleanStr(saved.storyText, d.storyText, 1600),
    storyQuote: cleanStr(saved.storyQuote, d.storyQuote, 240),

    heroEyebrow: cleanStr(saved.heroEyebrow, d.heroEyebrow, 140),
    heroTitle: cleanStr(saved.heroTitle, d.heroTitle, 160),
    heroSubtitle: cleanStr(saved.heroSubtitle, d.heroSubtitle, 600),
    heroPrimaryCta: cleanStr(saved.heroPrimaryCta, d.heroPrimaryCta, 60),
    heroSecondaryCta: cleanStr(saved.heroSecondaryCta, d.heroSecondaryCta, 60),
    heroBeforeImage: cleanImageUrl(saved.heroBeforeImage, d.heroBeforeImage),
    heroAfterImage: cleanImageUrl(saved.heroAfterImage, d.heroAfterImage),
    heroBeforeLabel: cleanStr(saved.heroBeforeLabel, d.heroBeforeLabel, 40),
    heroAfterLabel: cleanStr(saved.heroAfterLabel, d.heroAfterLabel, 40),
    heroCaption: cleanStr(saved.heroCaption, d.heroCaption, 180),

    howItWorksLabel: cleanStr(saved.howItWorksLabel, d.howItWorksLabel, 80),
    howItWorksTitle: cleanStr(saved.howItWorksTitle, d.howItWorksTitle, 180),
    steps,

    showcaseLabel: cleanStr(saved.showcaseLabel, d.showcaseLabel, 80),
    showcaseTitle: cleanStr(saved.showcaseTitle, d.showcaseTitle, 180),
    showcaseSubtitle: cleanStr(saved.showcaseSubtitle, d.showcaseSubtitle, 400),
    showcaseExamples,

    carsLabel: cleanStr(saved.carsLabel, d.carsLabel, 80),
    carsTitle: cleanStr(saved.carsTitle, d.carsTitle, 180),
    carsSubtitle: cleanStr(saved.carsSubtitle, d.carsSubtitle, 400),
    carItems: cleanTransformList(saved.carItems, d.carItems),

    bikesLabel: cleanStr(saved.bikesLabel, d.bikesLabel, 80),
    bikesTitle: cleanStr(saved.bikesTitle, d.bikesTitle, 180),
    bikesSubtitle: cleanStr(saved.bikesSubtitle, d.bikesSubtitle, 400),
    bikeItems: cleanTransformList(saved.bikeItems, d.bikeItems),

    whyLabel: cleanStr(saved.whyLabel, d.whyLabel, 80),
    whyTitle: cleanStr(saved.whyTitle, d.whyTitle, 180),
    whyItems,

    pricingLabel: cleanStr(saved.pricingLabel, d.pricingLabel, 80),
    pricingTitle: cleanStr(saved.pricingTitle, d.pricingTitle, 180),
    freePlanTitle: cleanStr(saved.freePlanTitle, d.freePlanTitle, 80),
    freePlanPrice: cleanStr(saved.freePlanPrice, d.freePlanPrice, 24),
    freePlanUnit: cleanStr(saved.freePlanUnit, d.freePlanUnit, 60),
    freePlanDesc: cleanStr(saved.freePlanDesc, d.freePlanDesc, 300),
    freePlanBullets: cleanBullets(saved.freePlanBullets, d.freePlanBullets),
    paidPlanTitle: cleanStr(saved.paidPlanTitle, d.paidPlanTitle, 80),
    paidPlanPrice: cleanStr(saved.paidPlanPrice, d.paidPlanPrice, 24),
    paidPlanUnit: cleanStr(saved.paidPlanUnit, d.paidPlanUnit, 60),
    paidPlanDesc: cleanStr(saved.paidPlanDesc, d.paidPlanDesc, 300),
    paidPlanBullets: cleanBullets(saved.paidPlanBullets, d.paidPlanBullets),
  };
}

export async function getHomepageContent() {
  try {
    await connectDB();
    const doc = await WebsiteSetting.findOne({ key: 'global' })
      .select('homepageContent')
      .lean();
    return mergeHomepageContent(doc?.homepageContent || null);
  } catch {
    return DEFAULT_HOMEPAGE_CONTENT;
  }
}
