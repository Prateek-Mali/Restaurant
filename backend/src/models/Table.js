const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const tableSchema = new mongoose.Schema({
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
  tableNumber: { type: Number, required: true },
  tableId: { type: String, required: true, unique: true, default: uuidv4 },
  status: { type: String, enum: ['available', 'occupied'], default: 'available' },
  // e.g. "AC hall", "Rooftop". Dishes can have a different price per area; empty = normal prices.
  area: { type: String, trim: true, maxlength: 30, default: '' },
  createdAt: { type: Date, default: Date.now },
});

// Table numbers are unique within a restaurant, not across the platform.
tableSchema.index({ restaurant: 1, tableNumber: 1 }, { unique: true });

module.exports = mongoose.model('Table', tableSchema);
