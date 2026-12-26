const crypto = require('crypto');
const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Restaurant = require('../models/Restaurant');
const { isMobile, tenDigits } = require('./mobile');

const round = (n) => Math.round(n * 100) / 100;

// The restaurant's GST rate now. Without a GST number it may not take GST, so its bills show none.
const rateOf = (r) => (r.gstin ? r.gstPercent ?? 5 : 0);

// Menu prices include GST: half is CGST, half SGST, worked out on what the customer pays.
function gstOf(payable, percent) {
  const half = round((payable - payable / (1 + percent / 100)) / 2);
  return { gstPercent: percent, taxable: round(payable - 2 * half), cgst: half, sgst: half };
}

// The seal of a bill: a fingerprint of its money, dishes and seller, and of the seal before it. Changing or
// removing one bill in the database breaks the chain from there on. Cancelling and the paper number come later, so they are left out.
// ponytail: someone who can write to the database and knows this code could seal everything again. Printed records and downloads show the old numbers.
const sealOf = (b, before = '') => crypto.createHash('sha256').update(JSON.stringify([
  before, String(b.restaurant), b.billNo, +b.paidAt, b.tableNumber ?? null, b.items.map((i) => [i.name, i.price, i.quantity]),
  b.totalAmount, b.discount, b.payable, b.gstPercent, b.taxable, b.cgst, b.sgst, b.payMode, (b.payments || []).map((p) => [p.mode, p.amount]),
  b.settledByName ?? null, b.seller.name ?? null, b.seller.gstin ?? null,
])).digest('hex');

// Checks the seals of the bills from number `first` to `last`. Gives { sealed, broken: [bill numbers] }.
async function checkSeals(restaurant, first, last, session) {
  let before = (await Bill.findOne({ restaurant, billNo: { $lt: first }, seal: { $ne: null } }).sort({ billNo: -1 }).select('seal').session(session).lean())?.seal;
  const found = { sealed: 0, broken: [] };
  for await (const b of Bill.find({ restaurant, billNo: { $gte: first, $lte: last }, seal: { $ne: null } }).sort({ billNo: 1 }).session(session).lean().cursor()) {
    found.sealed += 1;
    if (b.seal !== sealOf(b, before)) found.broken.push(b.billNo);
    before = b.seal;
  }
  return found;
}

// Saves a paid bill in ONE database transaction: the next bill number, the orders and the Bill are all
// saved, or none of them. So a number is never lost or given twice, also when two devices settle
// together or the server stops halfway (the database then repeats or undoes the whole step).
// getOrders(session, billNo, gstPercent) marks or creates the orders and returns them; if it throws, nothing is saved.
function saveBill({ restaurantId, user, table, discount, discountReason, discountBy, payMode, payments, paidAt = new Date(), guests, guestPhone, clientId, offlineNo, printedTotal }, getOrders) {
  return mongoose.connection.transaction(async (session) => {
    // First step on purpose: bills of one restaurant wait for each other here.
    const seller = await Restaurant.findByIdAndUpdate(restaurantId, { $inc: { billSeq: 1 } }, { returnDocument: 'after', session });
    const percent = rateOf(seller);
    const orders = await getOrders(session, seller.billSeq, percent);
    const totalAmount = round(orders.reduce((sum, o) => sum + o.totalAmount, 0));
    const payable = round(totalAmount - discount);
    const bill = new Bill({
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
      discountReason,
      discountBy,
      payable,
      ...gstOf(payable, percent),
      payMode,
      payments,
      settledBy: user._id,
      settledByName: user.name,
      orders: orders.map((o) => o._id),
      clientId,
      offlineNo: offlineNo || undefined,
      printedTotal: Number.isFinite(printedTotal) && Math.abs(printedTotal - payable) >= 0.01 ? printedTotal : undefined,
      seller: sellerOf(seller),
    });
    bill.seal = sealOf(bill, seller.billSeal);
    await bill.save({ session });
    await Restaurant.updateOne({ _id: restaurantId }, { billSeal: bill.seal }, { session });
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

module.exports = { PAY_MODES, readPayment, paidByText, saveBill, madeAtOf, rateOf, gstOf, checkSeals, round, sellerOf };
