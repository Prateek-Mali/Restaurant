const mongoose = require('mongoose');

// Money a customer gave back for their udhaar. It is not a sale: the bill already was.
const udhaarPaymentSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'UdhaarCustomer', required: true },
    amount: { type: Number, required: true, min: 0.01, max: 1e7 },
    mode: { type: String, enum: ['cash', 'upi', 'card'], required: true },
    at: { type: Date, default: Date.now },
    by: String,
    clientId: { type: String, required: true }, // the device's own id, so a payment sent twice is saved once
  },
  { timestamps: false }
);

udhaarPaymentSchema.index({ restaurant: 1, clientId: 1 }, { unique: true });
udhaarPaymentSchema.index({ restaurant: 1, at: -1 });
udhaarPaymentSchema.index({ customer: 1 });

module.exports = mongoose.model('UdhaarPayment', udhaarPaymentSchema);
