import connectDB from './db';
import { escapeRegex } from './security';
import {
  ServiceCategory,
  Service,
  Pricing,
  Testimonial,
  Faq,
  CaseStudy,
  BlogPost,
  WebsiteSetting,
} from '@/models';

function serialize(doc) {
  return JSON.parse(JSON.stringify(doc));
}

export async function getWebsiteSettings() {
  await connectDB();
  let settings = await WebsiteSetting.findOne({ key: 'global' }).lean();
  if (!settings) {
    settings = {
      brandName: 'Digi5 Studios',
      legalName: 'A&M Digi5 Studios Pvt Ltd',
      tagline: 'Photo editing that sells',
      contactEmail: 'reachus@digi5studios.com',
      whatsappNumber: '919718915322',
      location: 'New Delhi, India',
      foundedYear: 2009,
      trustpilotRating: '4.3',
      trustpilotUrl: 'https://www.trustpilot.com/review/digi5studios.com',
      socialLinks: {
        facebook: 'https://www.facebook.com/digi5studio',
        twitter: 'https://twitter.com/digi5studios',
        linkedin: 'https://www.linkedin.com/company/digi-5-studios-pvt.-ltd',
      },
      homepage: {
        heroBadge: '24-HOUR TURNAROUND',
        heroTitlePrefix: 'Photo editing that',
        heroTitleHighlight: 'sells',
        heroSubtitle:
          '17+ years. 100K images/month. Trusted by e-commerce brands, dealerships, and fashion studios across 20+ countries.',
        ctaHeadline: 'See the quality before you pay',
        ctaSubtitle: 'Send up to 3 images. Free processing, 24-hour delivery. No credit card required.',
        stickyPromoText: 'Try us free — send 3 images, get retouched samples in 24 hours',
        stats: [
          { value: 17, suffix: '+', label: 'Years of experience' },
          { value: 100, suffix: 'K/mo', label: 'Images processed' },
          { value: 250, suffix: '+', label: 'Expert editors' },
          { value: 20, suffix: '+', label: 'Countries served' },
        ],
        showStickyBar: true,
        showWhatsappFab: true,
      },
      orderSlaNotice:
        'Orders sent between 7:00 AM – 10:00 PM IST receive a response within 2 hours. Orders outside these hours are responded to within 6–8 hours.',
      seo: {
        defaultTitle: 'Digi5 Studios — Professional Photo Editing & Post-Production Services',
        defaultDescription:
          'High-volume commercial photo editing since 2009. E-commerce, ghost mannequin, clipping path, automotive, fashion, and real estate retouching delivered in 24 hours.',
      },
    };
  }
  return serialize(settings);
}

export async function getActiveServices() {
  await connectDB();
  const services = await Service.find({ isActive: true })
    .populate('categoryId', 'name slug shortName')
    .sort({ sortOrder: 1 })
    .lean();
  return serialize(services);
}

export async function getServiceBySlug(slug) {
  await connectDB();
  const service = await Service.findOne({ slug, isActive: true })
    .populate('categoryId', 'name slug shortName')
    .lean();
  return service ? serialize(service) : null;
}

export async function getPricingCatalog() {
  await connectDB();
  const [categories, items] = await Promise.all([
    ServiceCategory.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
    Pricing.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
  ]);

  const grouped = categories
    .map((cat) => ({
      ...cat,
      items: items.filter((item) => String(item.categoryId) === String(cat._id)),
    }))
    .filter((cat) => cat.items.length > 0);

  return serialize(grouped);
}

export async function getTestimonials(featuredOnly = false) {
  await connectDB();
  const filter = { isActive: true };
  if (featuredOnly) filter.featured = true;
  const rows = await Testimonial.find(filter).sort({ sortOrder: 1 }).lean();
  return serialize(rows);
}

export async function getFaqs(filter = {}) {
  await connectDB();
  const rows = await Faq.find({ isActive: true, ...filter }).sort({ sortOrder: 1 }).lean();
  return serialize(rows);
}

export async function getCaseStudies() {
  await connectDB();
  const rows = await CaseStudy.find({ isActive: true }).sort({ sortOrder: 1 }).lean();
  return serialize(rows);
}

export async function getBlogPosts({ category, search, status = 'published' } = {}) {
  await connectDB();
  const query = {};
  if (status) query.status = status;
  if (category && category !== 'All') query.category = category;
  if (search) {
    const safePattern = escapeRegex(String(search).slice(0, 100));
    query.$or = [
      { title: { $regex: safePattern, $options: 'i' } },
      { excerpt: { $regex: safePattern, $options: 'i' } },
      { tags: { $regex: safePattern, $options: 'i' } },
    ];
  }
  const rows = await BlogPost.find(query).sort({ publishedAt: -1 }).lean();
  return serialize(rows);
}

export async function getBlogPostBySlug(slug) {
  await connectDB();
  const post = await BlogPost.findOne({ slug, status: 'published' }).lean();
  return post ? serialize(post) : null;
}
