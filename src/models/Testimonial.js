import mongoose from 'mongoose';

const TestimonialSchema = new mongoose.Schema(
  {
    authorName: { type: String, required: true, trim: true },
    role: { type: String, trim: true, default: '' },
    company: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: '' },
    rating: { type: Number, min: 1, max: 5, default: 5 },
    quote: { type: String, required: true },
    platform: { type: String, default: 'Trustpilot' },
    featured: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'Testimonials' }
);

export default mongoose.models.Testimonial || mongoose.model('Testimonial', TestimonialSchema);
