const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Restaurant = require('../models/Restaurant');
const { isMobile, tenDigits } = require('./mobile');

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
function saveBill({ restaurantId, user, table, discount, payMode, payments, paidAt = new Date(), guests, guestPhone, clientId, offlineNo, printedTotal }, getOrders) {
  return mongoose.connection.transaction(async (session) => {
    // First step on purpose: bills of one restaurant wait for each other here.
    const seller = await Restaurant.findByIdAndUpdate(restaurantId, { $inc: { billSeq: 1 } }, { returnDocument: 'after', session });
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
        guestPhone: phoneOf(guestPhone, orders),
        guests: guestsOf(guests),
        items: orders.flatMap((o) => o.items.map(({ menuItem, name, price, quantity }) => ({ menuItem, name, price, quantity }))),
        totalAmount,
        discount,
        payable,
        ...gstOf(payable),
        payMode,
        payments,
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

const PAY_MODES = ['cash', 'upi', 'card'];

// How a bill was paid: one mode, or parts [{ mode, amount }] that add up to exactly the amount to pay.
// Gives { payMode, payments }, or a text saying what is wrong. Counted in paise, so nothing is lost by rounding.
// late: the bill was made without internet. The money is already taken, so if the total changed meanwhile
// the biggest part takes the difference (the bill also keeps the total on the paper).
function readPayment({ payMode, payments }, payable, late) {
  if (payments === undefined) return PAY_MODES.includes(payMode) ? { payMode } : 'Pick how the customer paid: Cash, UPI or Card';
  const wrong = 'The parts must add up to the amount to pay';
  if (!Array.isArray(payments) || !payments.length || payments.length > 20) return wrong;
  const parts = payments.map((p) => ({ mode: p?.mode, paise: Math.round(p?.amount * 100) }));
  if (!parts.every((p) => PAY_MODES.includes(p.mode) && (p.paise > 0 || payments.length === 1))) return 'Every part needs an amount and Cash, UPI or Card';
  const gap = Math.round(payable * 100) - parts.reduce((sum, p) => sum + p.paise, 0);
  const biggest = parts.reduce((a, b) => (b.paise > a.paise ? b : a));
  if (gap && (!late || biggest.paise + gap <= 0)) return wrong;
  biggest.paise += gap;
  return {
    payMode: parts.every((p) => p.mode === parts[0].mode) ? parts[0].mode : 'mixed',
    payments: parts.length > 1 ? parts.map((p) => ({ mode: p.mode, amount: p.paise / 100 })) : undefined,
  };
}

// For lists and the log: "CASH ₹50 + UPI ₹50", or just "CASH".
const paidByText = ({ payMode, payments }) => (payments?.length ? payments.map((p) => `${p.mode.toUpperCase()} ₹${p.amount}`).join(' + ') : (payMode || '').toUpperCase());

// Guests are optional, and a wrong number never stops a payment: it is just left out.
const guestsOf = (n) => (Number.isInteger(n) && n >= 1 && n <= 500 ? n : undefined);

// What the cashier typed ('' = no number), else the number checked with the OTP. Like guests, a wrong one never stops a payment.
const phoneOf = (typed, orders) => {
  if (typed === '') return undefined;
  const phone = tenDigits(typed);
  return isMobile(phone) ? phone : orders.map((o) => o.guestPhone).find(Boolean);
};

// When a bill made without internet was really made: at most 7 days back, never in the future.
function madeAtOf(value, now = new Date()) {
  const t = new Date(value ?? NaN);
  return t > now - 7 * 864e5 && t <= now ? t : now;
}

module.exports = { PAY_MODES, readPayment, paidByText, saveBill, madeAtOf, gstOf, round, sellerOf };
