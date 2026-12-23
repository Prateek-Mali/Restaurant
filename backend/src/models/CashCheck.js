const mongoose = require('mongoose');

// Day-end cash check: what was in the drawer. The cash sales are not stored; Reports adds
// them up from the bills, so a bill uploaded late still counts.
const money = { type: Number, required: true, min: 0, max: 1e7 };
const cashCheckSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    day: { type: String, required: true }, // YYYY-MM-DD, India time
    opening: money, // in the drawer in the morning
    paidOut: money, // taken out during the day (vegetables, gas…)
    counted: money, // in the drawer at night
    note: { type: String, trim: true, maxlength: 200, default: '' },
    by: String,
  },
  { timestamps: true }
);

cashCheckSchema.index({ restaurant: 1, day: 1 }, { unique: true });

module.exports = mongoose.model('CashCheck', cashCheckSchema);
