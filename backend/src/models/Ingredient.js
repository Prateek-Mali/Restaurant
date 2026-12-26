const mongoose = require('mongoose');

// Raw material (paneer, oil…). Stock goes down by each dish's recipe when the kitchen
// starts cooking an order. It may go below 0: the count is an estimate, never a block.
const ingredientSchema = new mongoose.Schema({
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
  name: { type: String, required: true, trim: true },
  unit: { type: String, required: true, trim: true, default: 'g' }, // g, kg, ml, L, pcs
  stock: { type: Number, default: 0 },
  alertAt: { type: Number, default: 0, min: 0 }, // low-stock alert when stock is at or below this
  cost: { type: Number, default: 0, min: 0 }, // ₹ per unit
  // Shelf life and use-before dates: utils/shelfLife.js. No shelfDays = the usual days for this product, 0 = does not expire.
  shelfDays: { type: Number, min: 0, max: 3650 },
  useBy: { type: String, match: /^(\d{4}-\d{2}-\d{2})?$/ }, // YYYY-MM-DD, of the stock that is in no batch
  batches: [{ _id: false, qty: Number, useBy: String }], // the last deliveries, oldest first
  supplierName: { type: String, trim: true },
  supplierPhone: { type: String, trim: true },
});

module.exports = mongoose.model('Ingredient', ingredientSchema);
