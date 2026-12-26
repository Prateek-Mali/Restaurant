const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema(
  {
    menuItem: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem', required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    // Share of the recipe one plate uses (Half = 0.5). Used for stock and profit.
    portion: { type: Number, default: 1 },
    // Copied from the dish: which station's screen and KOT shows this line.
    station: { type: String, default: '' },
    // What the guest asked the kitchen for: "less spicy".
    note: { type: String, default: undefined },
    // A combo's dishes, for one combo: stock, recipe and station come from these.
    parts: { type: [{ _id: false, menuItem: mongoose.Schema.Types.ObjectId, name: String, qty: Number, portion: Number, station: String }], default: undefined },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    table: { type: mongoose.Schema.Types.ObjectId, ref: 'Table', required: true },
    items: { type: [orderItemSchema], required: true },
    status: {
      type: String,
      enum: ['placed', 'preparing', 'ready', 'served', 'paid', 'cancelled'],
      default: 'placed',
    },
    // Paid before the food was served: how far the kitchen is. Gone once it is served. Payment never stops the cooking.
    kitchenStep: { type: String, enum: ['placed', 'preparing', 'ready'], default: undefined },
    // Dishes a friend paid for alone (split bill): the order they came from. Its kitchen ticket already has them.
    partOf: { type: mongoose.Schema.Types.ObjectId, default: undefined },
    totalAmount: { type: Number, required: true, min: 0 },
    // true once its ingredients were taken from stock (cooking started), so it happens once
    stockUsed: { type: Boolean, default: false },
    // Set when the cashier settles the bill. All orders of one bill share the number.
    billNo: { type: Number, default: null },
    paidAt: { type: Date, default: undefined }, // empty on orders paid before the bill book, until scripts/old-bills.js runs
    // Location check: how far the ordering phone was from the restaurant spot, and its GPS accuracy (metres).
    distanceM: { type: Number, default: undefined },
    gpsAccuracyM: { type: Number, default: undefined },
    // Pickup token for orders on a takeaway / counter table (shown on the token screen).
    token: { type: Number, default: undefined },
    // Today's number of an order at a table: 1, 2, 3… Takeaway orders have their token instead.
    orderNo: { type: Number, default: undefined },
    // ₹ off the whole bill, saved on the bill's first order only, so summing it over
    // orders gives the right total. Sales = totalAmount − discount.
    discount: { type: Number, default: 0, min: 0 },
    gstPercent: { type: Number, default: undefined }, // the rate on its bill; empty on older orders, which are all 5%
    // Quick bill and staff orders (work offline): the phone's own id, so an upload sent twice
    // is saved once, and the number printed on the paper bill while offline.
    clientId: { type: String, default: undefined },
    // How the bill was paid and who marked it paid (for cash vs UPI per cashier).
    payMode: { type: String, enum: ['cash', 'upi', 'card', 'online', 'mixed'], default: undefined },
    // 'mixed' only: how much was paid each way. Like the discount, for the whole bill and on its first order only.
    payments: { type: [{ _id: false, mode: String, amount: Number }], default: undefined },
    settledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: undefined },
    settledByName: { type: String, default: undefined },
    offlineNo: { type: String, default: undefined },
    // Table bill: the cashier device's own id for the bill (on all its orders), so a bill sent twice is settled once.
    billClientId: { type: String, default: undefined },
    // Who took the order: a staff name, or 'Customer (QR)'. Empty on orders older than this field.
    takenBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: undefined },
    takenByName: { type: String, default: undefined },
    // The customer's checked mobile number (OTP). Never sent out with an order.
    guestPhone: { type: String, default: undefined, select: false },
    // The kitchen said yes to a new order, before cooking. Not a status, so an accepted order is still 'placed' everywhere else.
    acceptedAt: { type: Date, default: undefined },
    // Customer orders: the phone's own secret id, and the code others at the table need (utils/tableGuard.js). Never sent out with an order.
    phone: { type: String, default: undefined, select: false },
    tableCode: { type: String, default: undefined, select: false },
    // Who cancelled it and why. Empty on orders cancelled before this field.
    cancel: { type: new mongoose.Schema({ reason: String, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, byName: String, at: Date }, { _id: false }), default: undefined },
    // Kitchen times, for the kitchen time report.
    cookingAt: { type: Date, default: undefined },
    readyAt: { type: Date, default: undefined },
    // When staff took this order, if it reached the server later (no internet). Shown to the kitchen.
    offlineAt: { type: Date, default: undefined },
    kitchenTold: { type: Boolean, default: undefined }, // the waiter already showed it to the kitchen, without internet
  },
  { timestamps: true, toJSON: { transform: (_, o) => { delete o.guestPhone; delete o.phone; delete o.tableCode; } } }
);

orderSchema.pre('validate', function calculateTotal() {
  this.totalAmount = this.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
});

// Fast count of a table's recent orders (order limit).
orderSchema.index({ table: 1, createdAt: -1 });
orderSchema.index({ restaurant: 1, phone: 1, paidAt: -1 }, { partialFilterExpression: { phone: { $type: 'string' } } });
orderSchema.index({ restaurant: 1, kitchenStep: 1 }, { partialFilterExpression: { kitchenStep: { $type: 'string' } } });
orderSchema.index({ restaurant: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } });
orderSchema.index({ restaurant: 1, billClientId: 1 }, { partialFilterExpression: { billClientId: { $type: 'string' } } });

module.exports = mongoose.model('Order', orderSchema);
