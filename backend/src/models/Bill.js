const mongoose = require('mongoose');

// The permanent record of one paid bill: a full copy, so later changes to the menu, the tables
// or the restaurant never change it. Made only by saveBill (utils/bills.js), together with its orders.
const text = { type: String, default: undefined };
const money = { type: Number, required: true, min: 0 };

const billSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    billNo: { type: Number, required: true },
    paidAt: { type: Date, required: true }, // when the customer paid; a bill made without internet keeps its own time
    orderedAt: { type: Date, required: true }, // the first order on the bill
    table: { type: mongoose.Schema.Types.ObjectId, ref: 'Table' },
    tableNumber: mongoose.Schema.Types.Mixed, // as it was on that day
    area: text,
    guests: { type: Number, default: undefined, min: 1, max: 500 }, // optional
    items: [{ _id: false, menuItem: mongoose.Schema.Types.ObjectId, name: { type: String, required: true }, price: money, quantity: { type: Number, required: true, min: 1 } }],
    totalAmount: money, // before the discount
    discount: money,
    payable: money, // what the customer paid, GST included
    taxable: money, // payable = taxable + cgst + sgst
    cgst: money,
    sgst: money,
    payMode: { type: String, required: true },
    settledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    settledByName: text,
    orders: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Order' }],
    clientId: text, // the cashier device's own id for this bill, so one sent twice is saved once
    offlineNo: text, // number on the paper bill printed without internet
    printedTotal: { type: Number, default: undefined }, // only when the paper bill showed another total
    // The restaurant's details on that day.
    seller: { name: text, address: text, gstin: text, fssai: text, logoUrl: text },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

billSchema.index({ restaurant: 1, billNo: 1 }, { unique: true });
billSchema.index({ restaurant: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } });
billSchema.index({ restaurant: 1, paidAt: -1 });

module.exports = mongoose.model('Bill', billSchema);
