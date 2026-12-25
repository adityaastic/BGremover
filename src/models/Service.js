import mongoose from 'mongoose';

const ServiceSchema = new mongoose.Schema(
  {
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceCategory',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    navLabel: { type: String, required: true, trim: true },
    badge: { type: String, default: '24-HOUR TURNAROUND' },
    startingPrice: { type: String, required: true, default: '0.20' }, // decimal-safe string
    priceRangeLabel: { type: String, default: 'From $0.20/image' },
    shortDescription: { type: String, required: true },
    heroHeadline: { type: String, required: true },
    heroHighlight: { type: String, default: '' },
    heroSubtitle: { type: String, default: '' },
    heroBullets: [{ type: String }],
    beforeImage: { type: String, required: true },
    afterImage: { type: String, required: true },
    sliderCaption: { type: String, default: 'Retouched — clean, vibrant, ready to sell' },
    includedServices: [
      {
        title: { type: String, required: true },
        description: { type: String, required: true },
        priceHint: { type: String, default: '' },
        icon: { type: String, default: 'Sparkles' },
      },
    ],
    workflowSteps: [
      {
        step: { type: String },
        title: { type: String },
        description: { type: String },
      },
    ],
    comparisonTiers: [
      {
        name: { type: String },
        price: { type: String },
        description: { type: String },
        examples: { type: String },
      },
    ],
    showInlineTrialForm: { type: Boolean, default: false },
    showOnHomepage: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0, index: true },
    isActive: { type: Boolean, default: true, index: true },
    seo: {
      metaTitle: { type: String, default: '' },
      metaDescription: { type: String, default: '' },
      keywords: [{ type: String }],
    },
  },
  { timestamps: true, collection: 'Services' }
);

export default mongoose.models.Service || mongoose.model('Service', ServiceSchema);
