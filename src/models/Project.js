import mongoose from 'mongoose';

const ProjectSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    status: { type: String, enum: ['working', 'completed'], default: 'working', index: true },
    vehicleType: { type: String, enum: ['car', 'bike'], default: 'car' },
    originalUrl: { type: String, default: '' },
    originalStoredName: { type: String, default: '' },
    originalStorageProvider: { type: String, default: '' },
    cutoutUrl: { type: String, default: '' },
    cutoutStoredName: { type: String, default: '' },
    cutoutStorageProvider: { type: String, default: '' },
    finalUrl: { type: String, default: '' },
    finalStoredName: { type: String, default: '' },
    finalStorageProvider: { type: String, default: '' },
    backgroundType: {
      type: String,
      enum: ['transparent', 'preset', 'custom'],
      default: 'transparent',
    },
    backgroundId: { type: String, default: '' },
    customBackgroundUrl: { type: String, default: '' },
    customBackgroundStoredName: { type: String, default: '' },
    customBackgroundStorageProvider: { type: String, default: '' },
    transform: {
      x: { type: Number, default: 0 },
      y: { type: Number, default: 0 },
      scale: { type: Number, default: 0.85 },
      flipX: { type: Boolean, default: false },
    },
    realism: {
      shadowIntensity: { type: Number, default: 75 },
      reflectionIntensity: { type: Number, default: 35 },
      matchLighting: { type: Boolean, default: true },
    },
    branding: {
      enabled: { type: Boolean, default: false },
      logoUrl: { type: String, default: '' },
      logoPosition: { type: String, default: 'top-left' },
      logoScale: { type: Number, default: 18 },
      logoOpacity: { type: Number, default: 95 },
      bannerEnabled: { type: Boolean, default: false },
      dealershipName: { type: String, default: '' },
      website: { type: String, default: '' },
      phone: { type: String, default: '' },
      accentColor: { type: String, default: '#0F172A' },
    },
    batchId: { type: String, default: '', index: true },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    isFreeQuota: { type: Boolean, default: true },
    unitCostUsd: { type: String, default: '0.00' },
    processingMs: { type: Number, default: 0 },
    modelUsed: { type: String, default: '' },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'AutoCutProjects' }
);

ProjectSchema.index({ userId: 1, status: 1, updatedAt: -1 });

export default mongoose.models.Project || mongoose.model('Project', ProjectSchema);
