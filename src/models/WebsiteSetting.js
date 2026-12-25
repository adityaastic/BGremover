import mongoose from 'mongoose';

const WebsiteSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    brandName: { type: String, default: 'Digi5 Studios' },
    legalName: { type: String, default: 'A&M Digi5 Studios Pvt Ltd' },
    tagline: { type: String, default: 'Photo editing that sells' },
    contactEmail: { type: String, default: 'reachus@digi5studios.com' },
    whatsappNumber: { type: String, default: '919718915322' },
    location: { type: String, default: 'New Delhi, India' },
    foundedYear: { type: Number, default: 2009 },
    trustpilotRating: { type: String, default: '4.3' },
    trustpilotUrl: { type: String, default: 'https://www.trustpilot.com/review/digi5studios.com' },
    socialLinks: {
      facebook: { type: String, default: 'https://www.facebook.com/digi5studio' },
      twitter: { type: String, default: 'https://twitter.com/digi5studios' },
      linkedin: { type: String, default: 'https://www.linkedin.com/company/digi-5-studios-pvt.-ltd' },
    },
    homepage: {
      heroBadge: { type: String, default: '24-HOUR TURNAROUND' },
      heroTitlePrefix: { type: String, default: 'Photo editing that' },
      heroTitleHighlight: { type: String, default: 'sells' },
      heroSubtitle: {
        type: String,
        default:
          '17+ years. 100K images/month. Trusted by e-commerce brands, dealerships, and fashion studios across 20+ countries.',
      },
      ctaHeadline: { type: String, default: 'See the quality before you pay' },
      ctaSubtitle: {
        type: String,
        default: 'Send up to 3 images. Free processing, 24-hour delivery. No credit card required.',
      },
      stickyPromoText: {
        type: String,
        default: 'Try us free — send 3 images, get retouched samples in 24 hours',
      },
      stats: [
        {
          value: { type: Number },
          suffix: { type: String },
          label: { type: String },
        },
      ],
      showStickyBar: { type: Boolean, default: true },
      showWhatsappFab: { type: Boolean, default: true },
    },
    homepageContent: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    orderSlaNotice: {
      type: String,
      default:
        'Orders sent between 7:00 AM – 10:00 PM IST receive a response within 2 hours. Orders outside these hours are responded to within 6–8 hours.',
    },
    seo: {
      defaultTitle: {
        type: String,
        default: 'Digi5 Studios — Professional Photo Editing & Post-Production Services',
      },
      defaultDescription: {
        type: String,
        default:
          'High-volume commercial photo editing since 2009. E-commerce, ghost mannequin, clipping path, automotive, fashion, and real estate retouching delivered in 24 hours.',
      },
      ogImage: { type: String, default: '/images/showcase/hero-after.jpg' },
    },
  },
  { timestamps: true, collection: 'WebsiteSettings' }
);

export default mongoose.models.WebsiteSetting ||
  mongoose.model('WebsiteSetting', WebsiteSettingSchema);
