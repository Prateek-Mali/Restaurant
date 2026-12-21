const mongoose = require('mongoose');

// One customer of the platform. Every table, menu item, order, payment and staff
// account belongs to exactly one restaurant, and the super admin controls this
// record: suspending it or letting paidUntil lapse shuts the whole restaurant off.
const restaurantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    ownerName: { type: String, trim: true },
    ownerPhone: { type: String, trim: true },
    ownerEmail: { type: String, trim: true, lowercase: true },
    city: { type: String, trim: true },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    // null = no expiry. Access stops automatically the day after this date.
    paidUntil: { type: Date, default: null },
    // Admin or waiter can pause customer QR ordering (e.g. in a rush). Staff can still order.
    qrOrdering: { type: Boolean, default: true },
    // Restaurant's UPI ID (e.g. tmc@okaxis). Shows a "Pay with UPI" button on the bill.
    upiId: { type: String, trim: true, default: null, match: [/^[\w.-]{2,}@[a-zA-Z]{2,}$/, 'UPI ID looks wrong (example: name@okaxis)'] },
  },
  { timestamps: true }
);

// Why a restaurant can't be used right now, or null if it can.
restaurantSchema.methods.blockReason = function blockReason(now = new Date()) {
  if (this.status === 'suspended') return 'suspended';
  if (this.paidUntil && endOfDay(this.paidUntil) < now) return 'expired';
  return null;
};

function endOfDay(date) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

module.exports = mongoose.model('Restaurant', restaurantSchema);
