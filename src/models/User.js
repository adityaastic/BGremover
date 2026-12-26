import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, default: '' },
    company: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    freeImagesUsed: { type: Number, default: 0, min: 0 },
    totalImagesProcessed: { type: Number, default: 0, min: 0 },
    billableImagesCount: { type: Number, default: 0, min: 0 },
    billableAmountUsd: { type: String, default: '0.00' },
    resetPasswordTokenHash: { type: String, default: '' },
    resetPasswordExpiresAt: { type: Date, default: null },
    branding: {
      enabled: { type: Boolean, default: false },
      logoUrl: { type: String, default: '' },
      logoStoredName: { type: String, default: '' },
      logoStorageProvider: { type: String, default: '' },
      logoPosition: {
        type: String,
        enum: ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'],
        default: 'top-left',
      },
      logoScale: { type: Number, default: 18 },
      logoOpacity: { type: Number, default: 95 },
      customText: { type: String, default: '', trim: true, maxlength: 80 },
      bannerEnabled: { type: Boolean, default: false },
      dealershipName: { type: String, default: '', trim: true, maxlength: 80 },
      website: { type: String, default: '', trim: true, maxlength: 100 },
      phone: { type: String, default: '', trim: true, maxlength: 40 },
      accentColor: { type: String, default: '#0F172A', trim: true, maxlength: 16 },
    },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'Users' }
);

export default mongoose.models.User || mongoose.model('User', UserSchema);
