const mongoose = require('mongoose');
const Order = require('./Order');

// An order from the public menu page (/r/<restaurant id>/menu): paid by UPI first, collected at the restaurant.
// unpaid → sent (the customer says it is paid) → confirmed (staff saw the money and called) → cooking → ready → collected, or cancelled.
// Confirming saves the bill and a paid Order, so sales and reports count it like any other.
const collectOrderSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    name: { type: String, required: true, trim: true, maxlength: [60, 'Name is too long (60 letters max)'] },
    phone: { type: String, required: true },
    collectAt: { type: Date, required: true },
    note: { type: String, trim: true, maxlength: [200, 'Note is too long (200 letters max)'], default: '' },
    items: { type: [Order.schema.path('items').schema], required: true },
    totalAmount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['unpaid', 'sent', 'confirmed', 'cooking', 'ready', 'collected', 'cancelled'], default: 'unpaid' },
    utr: { type: String, default: undefined }, // the 12-digit UPI payment number the customer typed
    billNo: { type: Number, default: undefined },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: undefined }, // the paid order in the sales
    cancelReason: { type: String, default: undefined },
    // Secret in the customer's private link. Never sent to staff screens.
    code: { type: String, required: true, select: false },
  },
  { timestamps: true }
);

collectOrderSchema.index({ restaurant: 1, status: 1, collectAt: 1 });
collectOrderSchema.index({ code: 1 }, { unique: true });
// One payment can't pay for two orders.
collectOrderSchema.index({ restaurant: 1, utr: 1 }, { unique: true, partialFilterExpression: { utr: { $type: 'string' } } });
// Never paid: gone after a week, with the name and number.
collectOrderSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600, partialFilterExpression: { status: 'unpaid' } });

module.exports = mongoose.model('CollectOrder', collectOrderSchema);
// Does this restaurant take orders to collect? The money goes to its UPI ID, so it needs one.
module.exports.takesCollect = (r) => r.collectOrders === true && Boolean(r.upiId && r.openAt && r.closeAt); // no hours = it would offer 3 am
