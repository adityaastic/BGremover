import mongoose from 'mongoose';

const PricingSchema = new mongoose.Schema(
  {
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceCategory',
      required: true,
      index: true,
    },
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', default: null },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, required: true, trim: true },
    unitPrice: { type: String, required: true }, // decimal-safe USD string e.g. "0.20"
    unitLabel: { type: String, default: '/ image' },
    minQuantity: { type: Number, default: 1 },
    defaultQuantity: { type: Number, default: 10 },
    turnaroundHours: { type: Number, default: 24 },
    sortOrder: { type: Number, default: 0, index: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'Pricing' }
);

export default mongoose.models.Pricing || mongoose.model('Pricing', PricingSchema);
