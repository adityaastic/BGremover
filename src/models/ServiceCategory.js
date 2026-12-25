import mongoose from 'mongoose';

const ServiceCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    shortName: { type: String, trim: true, default: '' },
    description: { type: String, default: '' },
    icon: { type: String, default: 'Layers' },
    sortOrder: { type: Number, default: 0, index: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'ServiceCategories' }
);

export default mongoose.models.ServiceCategory ||
  mongoose.model('ServiceCategory', ServiceCategorySchema);
