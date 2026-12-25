import mongoose from 'mongoose';

const AdminUserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['super_admin', 'order_manager', 'editor'],
      default: 'editor',
      index: true,
    },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'AdminUsers' }
);

export default mongoose.models.AdminUser || mongoose.model('AdminUser', AdminUserSchema);
