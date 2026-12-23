const mongoose = require('mongoose');

// What we asked a supplier for. Stock goes up only when it is marked received.
// Name and unit are copied so an old order still reads right after an ingredient is deleted.
const purchaseOrderSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    supplierName: { type: String, trim: true, maxlength: 80, default: '' },
    supplierPhone: { type: String, trim: true, maxlength: 20, default: '' },
    items: [
      {
        _id: false,
        ingredient: { type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient', required: true },
        name: { type: String, required: true },
        unit: { type: String, required: true },
        qty: { type: Number, required: true, min: 0 }, // asked for
        cost: { type: Number, default: 0, min: 0 }, // ₹ per unit
        received: { type: Number, default: 0, min: 0 }, // what really came
      },
    ],
    status: { type: String, enum: ['open', 'received', 'cancelled'], default: 'open' },
    by: String, // staff name
    closedAt: Date,
  },
  { timestamps: true }
);

purchaseOrderSchema.index({ restaurant: 1, createdAt: -1 });

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);
