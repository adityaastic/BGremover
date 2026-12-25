import mongoose from 'mongoose';

const TrialRequestSchema = new mongoose.Schema(
  {
    trialNumber: { type: String, required: true, unique: true, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },
    customerName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    company: { type: String, trim: true, default: '' },
    monthlyVolume: { type: String, trim: true, default: '' },
    serviceInterest: { type: String, trim: true, default: 'General Photo Editing' },
    instructions: { type: String, default: '' },
    uploadedFiles: [{ type: mongoose.Schema.Types.ObjectId, ref: 'UploadedFile' }],
    pastedLinks: [{ type: String }],
    sourcePage: { type: String, default: '/free-trial' },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'qa_review', 'delivered', 'archived'],
      default: 'pending',
      index: true,
    },
    estimatedDeliveryAt: { type: Date, required: true },
    adminNotes: { type: String, default: '' },
  },
  { timestamps: true, collection: 'TrialRequests' }
);

export default mongoose.models.TrialRequest || mongoose.model('TrialRequest', TrialRequestSchema);
