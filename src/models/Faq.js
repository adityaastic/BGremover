import mongoose from 'mongoose';

const FaqSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true },
    answer: { type: String, required: true },
    category: {
      type: String,
      enum: ['General', 'Pricing', 'Process', 'Quality', 'Technical', 'Services', 'FreeTrial'],
      default: 'General',
      index: true,
    },
    serviceSlug: { type: String, default: '', index: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'FAQs' }
);

export default mongoose.models.Faq || mongoose.model('Faq', FaqSchema);
