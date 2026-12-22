const mongoose = require('mongoose');

// Staff action log: who did what (cancel, discount, price change, stock count…), for the owner.
const activityLogSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, default: '' },
    role: { type: String, default: '' },
    action: { type: String, required: true }, // short tag, e.g. 'order.cancel'
    details: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

activityLogSchema.index({ restaurant: 1, createdAt: -1 });
// Kept for 1 year, then removed by MongoDB itself.
activityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 3600 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
