import mongoose from 'mongoose';

const OrderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    idempotencyKey: { type: String, unique: true, sparse: true, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },
    customerSnapshot: {
      name: { type: String, required: true },
      email: { type: String, required: true, lowercase: true },
      company: { type: String, default: '' },
      phone: { type: String, default: '' },
      specialInstructions: { type: String, default: '' },
    },
    specifications: {
      freeExtras: [{ type: String }],
      presetSize: { type: String, default: 'Custom size...' },
      widthPx: { type: String, default: '' },
      heightPx: { type: String, default: '' },
      dpi: { type: String, default: '72 DPI (web / screen)' },
      outputFormat: { type: String, default: 'JPG (high quality)' },
      maxFileSize: { type: String, default: 'No limit' },
      colorSpace: { type: String, default: 'sRGB (standard web)' },
      backgroundType: { type: String, default: 'White (#FFFFFF)' },
      backgroundHex: { type: String, default: '#FFFFFF' },
      additionalNotes: { type: String, default: '' },
    },
    imageLinks: [{ type: String }],
    referenceFiles: [{ type: mongoose.Schema.Types.ObjectId, ref: 'UploadedFile' }],
    totalImages: { type: Number, required: true, default: 0 },
    subtotal: { type: String, required: true, default: '0.00' }, // decimal-safe USD string
    estimatedTotal: { type: String, required: true, default: '0.00' },
    currency: { type: String, default: 'USD' },
    status: {
      type: String,
      enum: ['new', 'quoted', 'in_production', 'qa_review', 'completed', 'cancelled'],
      default: 'new',
      index: true,
    },
    adminNotes: { type: String, default: '' },
  },
  { timestamps: true, collection: 'Orders' }
);

export default mongoose.models.Order || mongoose.model('Order', OrderSchema);
