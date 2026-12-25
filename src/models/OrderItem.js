import mongoose from 'mongoose';

const OrderItemSchema = new mongoose.Schema(
  {
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    pricingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pricing', required: true },
    categoryName: { type: String, required: true },
    serviceName: { type: String, required: true },
    unitPrice: { type: String, required: true }, // decimal-safe USD string
    quantity: { type: Number, required: true, min: 1 },
    lineTotal: { type: String, required: true }, // decimal-safe USD string
  },
  { timestamps: true, collection: 'OrderItems' }
);

export default mongoose.models.OrderItem || mongoose.model('OrderItem', OrderItemSchema);
