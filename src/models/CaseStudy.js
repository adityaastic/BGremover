import mongoose from 'mongoose';

const CaseStudySchema = new mongoose.Schema(
  {
    clientName: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    industry: { type: String, required: true },
    country: { type: String, default: '' },
    headline: { type: String, required: true },
    summary: { type: String, required: true },
    challenge: { type: String, required: true },
    solution: { type: String, required: true },
    results: [{ type: String }],
    metrics: [
      {
        label: { type: String },
        value: { type: String },
      },
    ],
    quote: { type: String, default: '' },
    quoteAuthor: { type: String, default: '' },
    beforeImage: { type: String, default: '/images/showcase/ecommerce-before.jpg' },
    afterImage: { type: String, default: '/images/showcase/ecommerce-after.jpg' },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'CaseStudies' }
);

export default mongoose.models.CaseStudy || mongoose.model('CaseStudy', CaseStudySchema);
