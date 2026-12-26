const mongoose = require('mongoose');

// The permanent record of one paid bill: a full copy, so later changes to the menu, the tables
// or the restaurant never change it. Made by saveBill (utils/bills.js), together with its orders.
// fromOldOrders: made later by scripts/old-bills.js, with the restaurant's details of that day; what the
// old orders did not record is empty here.
const text = { type: String, default: undefined };
const money = { type: Number, required: true, min: 0 };

const isNew = function isNew() { return !this.fromOldOrders; };

const billSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    fromOldOrders: { type: Boolean, default: undefined },
    billNo: { type: Number, required: isNew },
    paidAt: { type: Date, required: true }, // when the customer paid; a bill made without internet keeps its own time.
    // fromOldOrders: the time of the last order, as the time of payment was not saved
    orderedAt: { type: Date, required: true }, // the first order on the bill
    table: { type: mongoose.Schema.Types.ObjectId, ref: 'Table' },
    tableNumber: mongoose.Schema.Types.Mixed, // as it was on that day
    area: text,
    guestPhone: text, // the mobile number: typed by the cashier, or checked with the OTP. Only for staff and on the bill itself
    guests: { type: Number, default: undefined, min: 1, max: 500 }, // optional
    items: [{ _id: false, menuItem: mongoose.Schema.Types.ObjectId, name: { type: String, required: true }, price: money, quantity: { type: Number, required: true, min: 1 } }],
    totalAmount: money, // before the discount
    discount: money,
    discountReason: text, // only for a discount above the admin's limit, and who approved it (utils/payPin.js)
    discountBy: text,
    payable: money, // what the customer paid, GST included
    gstPercent: { type: Number, default: undefined }, // the rate on that day; empty on older bills, which are all 5%
    taxable: money, // payable = taxable + cgst + sgst
    cgst: money,
    sgst: money,
    payMode: { type: String, required: isNew }, // 'mixed' when paid in more than one way
    payments: { type: [{ _id: false, mode: String, amount: money }], default: undefined }, // only when paid in parts; adds up to payable
    settledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    settledByName: text,
    orders: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Order' }],
    clientId: text, // the cashier device's own id for this bill, so one sent twice is saved once
    offlineNo: text, // number on the paper bill printed without internet
    printedTotal: { type: Number, default: undefined }, // only when the paper bill showed another total
    seal: text, // made from this bill and the seal of the bill before, so a change made in the database itself shows (utils/bills.js). Empty on older bills
    // Set once, by an admin (billController.cancelBill). The bill keeps its number and leaves the sales.
    cancelled: {
      type: new mongoose.Schema({ at: Date, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, byName: String, reason: String, after: { type: String, enum: ['returned', 'again'] } }, { _id: false }),
      default: undefined,
    },
    // The restaurant's details on that day.
    seller: { name: text, address: text, gstin: text, fssai: text, logoUrl: text },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

billSchema.index({ restaurant: 1, billNo: 1 }, { unique: true, partialFilterExpression: { billNo: { $type: 'number' } } });
billSchema.index({ restaurant: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } });
billSchema.index({ restaurant: 1, paidAt: -1 });
billSchema.index({ restaurant: 1, guestPhone: 1 }, { partialFilterExpression: { guestPhone: { $type: 'string' } } }); // customers

// Nobody can delete or edit a bill, not even by a mistake in our own code. Only two things may be
// added later: the number of the paper bill, and the cancellation.
const no = (what) => () => { throw new Error(`Bills can't be ${what}`); };
billSchema.pre(['deleteMany', 'findOneAndDelete'], no('deleted'));
billSchema.pre('deleteOne', { document: true, query: true }, no('deleted'));
billSchema.pre(['replaceOne', 'findOneAndReplace', 'bulkWrite'], no('changed'));
billSchema.pre('save', function onlyNew() { if (!this.isNew) no('changed')(); });
billSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate'], function onlyAdd() {
  const { $set = {}, $setOnInsert, ...rest } = this.getUpdate();
  if (![...Object.keys($set), ...Object.keys(rest)].every((k) => ['offlineNo', 'cancelled'].includes(k))) no('changed')();
});

module.exports = mongoose.model('Bill', billSchema);
