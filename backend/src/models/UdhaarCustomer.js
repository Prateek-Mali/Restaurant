const mongoose = require('mongoose');

// Someone who eats now and pays later. What they owe is never saved here: utils/udhaar.js adds it up
// from their bills and payments, so it can't drift away from them.
const udhaarCustomerSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    phone: { type: String, default: '' }, // digits only
    oldDue: { type: Number, default: 0, min: 0, max: 1e7 }, // owed before this app, copied from the paper book
    removed: { type: Boolean, default: false }, // hidden, never deleted: old bills still point here
    turn: { type: Number, default: 0 }, // changed by every payment, so two at once wait for each other
  },
  { timestamps: true }
);

udhaarCustomerSchema.index({ restaurant: 1, name: 1 });

module.exports = mongoose.model('UdhaarCustomer', udhaarCustomerSchema);
