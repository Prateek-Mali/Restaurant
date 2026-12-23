const mongoose = require('mongoose');

// One line of stock history: goods received, waste thrown away, or stock corrected by a count.
// Name and unit are copied so the history still reads right after an ingredient is deleted.
const stockLogSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    ingredient: { type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient' },
    name: { type: String, required: true },
    unit: { type: String, required: true },
    type: { type: String, enum: ['received', 'waste', 'count'], required: true },
    qty: { type: Number, required: true }, // received/waste: amount; count: change (+ found, − missing)
    was: { type: Number }, // count: what the app expected before the count
    supplier: { type: String }, // received: who it came from
    cost: { type: Number, default: 0 }, // ₹ per unit at that time
    note: { type: String, trim: true, maxlength: 200 },
    by: { type: String }, // staff name
  },
  { timestamps: true }
);

stockLogSchema.index({ restaurant: 1, createdAt: -1 });

module.exports = mongoose.model('StockLog', stockLogSchema);
