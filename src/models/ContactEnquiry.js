import mongoose from 'mongoose';

const ContactEnquirySchema = new mongoose.Schema(
  {
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
    type: {
      type: String,
      enum: ['contact', 'demo_booking', 'service_popup', 'newsletter'],
      default: 'contact',
      index: true,
    },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    company: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    service: { type: String, trim: true, default: '' },
    preferredDate: { type: String, default: '' },
    preferredTime: { type: String, default: '' },
    timezone: { type: String, default: '' },
    message: { type: String, default: '' },
    sourcePage: { type: String, default: '/' },
    status: {
      type: String,
      enum: ['new', 'contacted', 'scheduled', 'resolved', 'spam'],
      default: 'new',
      index: true,
    },
    adminNotes: { type: String, default: '' },
  },
  { timestamps: true, collection: 'ContactEnquiries' }
);

export default mongoose.models.ContactEnquiry ||
  mongoose.model('ContactEnquiry', ContactEnquirySchema);
