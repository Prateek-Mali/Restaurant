const mongoose = require('mongoose');
const { randomUUID } = require('crypto');

const tableSchema = new mongoose.Schema({
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
  tableNumber: { type: Number, required: true },
  tableId: { type: String, required: true, unique: true, default: () => randomUUID() },
  status: { type: String, enum: ['available', 'occupied'], default: 'available' },
  // e.g. "AC hall", "Rooftop". Dishes can have a different price per area; empty = normal prices.
  area: { type: String, trim: true, maxlength: 30, default: '' },
  // Table type: 2 = round, 4 = square, 6 = long. Only changes how it is drawn on the floor screen.
  seats: { type: Number, enum: [2, 4, 6], default: 4 },
  // Place on the floor plan (middle of the table, room 700 x 880). Not set = the app finds a free place.
  x: { type: Number, min: 0, max: 700 },
  y: { type: Number, min: 0, max: 880 },
  turn: { type: Boolean },
  createdAt: { type: Date, default: Date.now },
});

// Table numbers are unique within a restaurant, not across the platform.
tableSchema.index({ restaurant: 1, tableNumber: 1 }, { unique: true });

module.exports = mongoose.model('Table', tableSchema);
