import mongoose from 'mongoose';

const UploadedFileSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true },
    storedName: { type: String, required: true, unique: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    sha256: { type: String, required: true },
    storageProvider: { type: String, enum: ['local', 'cloudinary', 's3'], default: 'local' },
    url: { type: String, required: true },
    entityType: {
      type: String,
      enum: ['trial', 'order_reference', 'cms', 'general'],
      default: 'general',
      index: true,
    },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    uploadedByEmail: { type: String, default: '' },
  },
  { timestamps: true, collection: 'UploadedFiles' }
);

export default mongoose.models.UploadedFile || mongoose.model('UploadedFile', UploadedFileSchema);
