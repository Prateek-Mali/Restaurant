const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Restaurant = require('../models/Restaurant');

const round = (n) => Math.round(n * 100) / 100;

// Menu prices include 5% GST: half is CGST, half SGST, worked out on what the customer pays.
function gstOf(payable) {
  const half = round((payable - payable / 1.05) / 2);
  return { taxable: round(payable - 2 * half), cgst: half, sgst: half };
}

// Saves a paid bill in ONE database transaction: the next bill number, the orders and the Bill are all
// saved, or none of them. So a number is never lost or given twice, also when two devices settle
// together or the server stops halfway (the database then repeats or undoes the whole step).
// getOrders(session, billNo) marks or creates the orders and returns them; if it throws, nothing is saved.
function saveBill({ restaurantId, user, table, discount, payMode, paidAt = new Date(), guests, clientId, offlineNo, printedTotal }, getOrders) {
  return mongoose.connection.transaction(async (session) => {
    // First step on purpose: bills of one restaurant wait for each other here.
    const seller = await Restaurant.findByIdAndUpdate(restaurantId, { $inc: { billSeq: 1 } }, { new: true, session });
    const orders = await getOrders(session, seller.billSeq);
    const totalAmount = round(orders.reduce((sum, o) => sum + o.totalAmount, 0));
    const payable = round(totalAmount - discount);
    const [bill] = await Bill.create(
      [{
        restaurant: restaurantId,
        billNo: seller.billSeq,
        paidAt,
        orderedAt: new Date(Math.min(paidAt, ...orders.map((o) => o.offlineAt || o.createdAt))),
        table: table._id,
        tableNumber: table.tableNumber,
        area: table.area || undefined,
        guests: guestsOf(guests),
        items: orders.flatMap((o) => o.items.map(({ menuItem, name, price, quantity }) => ({ menuItem, name, price, quantity }))),
        totalAmount,
        discount,
        payable,
        ...gstOf(payable),
        payMode,
        settledBy: user._id,
        settledByName: user.name,
        orders: orders.map((o) => o._id),
        clientId,
        offlineNo: offlineNo || undefined,
        printedTotal: Number.isFinite(printedTotal) && Math.abs(printedTotal - payable) >= 0.01 ? printedTotal : undefined,
        seller: sellerOf(seller),
      }],
      { session }
    );
    return bill;
  });
}

// The restaurant's details, copied on the bill.
const sellerOf = (r) => ({ name: r.name, address: r.address || undefined, gstin: r.gstin || undefined, fssai: r.fssai || undefined, logoUrl: r.logoUrl || undefined });

// Guests are optional, and a wrong number never stops a payment: it is just left out.
const guestsOf = (n) => (Number.isInteger(n) && n >= 1 && n <= 500 ? n : undefined);

// When a bill made without internet was really made: at most 7 days back, never in the future.
function madeAtOf(value, now = new Date()) {
  const t = new Date(value ?? NaN);
  return t > now - 7 * 864e5 && t <= now ? t : now;
}

module.exports = { saveBill, madeAtOf, gstOf, round, sellerOf };
