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
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'Users' }
);

export default mongoose.models.User || mongoose.model('User', UserSchema);
