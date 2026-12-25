import mongoose from 'mongoose';

const CustomerSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    company: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: '' },
    monthlyVolume: { type: String, trim: true, default: '' },
    totalOrders: { type: Number, default: 0 },
    totalTrials: { type: Number, default: 0 },
    totalEnquiries: { type: Number, default: 0 },
    estimatedLifetimeValue: { type: String, default: '0.00' }, // decimal-safe string
    tags: [{ type: String }],
    notes: { type: String, default: '' },
    lastActivityAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true, collection: 'Customers' }
);

export default mongoose.models.Customer || mongoose.model('Customer', CustomerSchema);
