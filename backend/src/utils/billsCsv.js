const Bill = require('../models/Bill');
const Order = require('../models/Order');
const { paidByText } = require('./bills');

const time = (d) => (d ? new Date(d).toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }) : ''); // 2026-12-23 22:15:00, India
// A text starting with = + - @ would run as a formula in Excel, so it gets a ' in front.
const cell = (v) => `"${String(typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v ?? '').replace(/"/g, '""')}"`;
const dishes = (items) => items.map((i) => `${i.quantity} x ${i.name} @ ${i.price}`).join('; ');

const COLUMNS = [
  ['Bill no', (b) => b.billNo], ['Status', (b) => (b.cancelled ? 'Cancelled' : b.fromOldOrders ? 'Paid, from an old order' : 'Paid')], ['Paid at', (b) => (b.fromOldOrders ? '' : time(b.paidAt))], ['Ordered at', (b) => time(b.orderedAt)],
  ['Table', (b) => b.tableNumber], ['Area', (b) => b.area], ['Guests', (b) => b.guests], ['Dishes', (b) => dishes(b.items)],
  ['Total', (b) => b.totalAmount], ['Discount', (b) => b.discount], ['Paid amount', (b) => b.payable], ['Taxable', (b) => b.taxable], ['CGST', (b) => b.cgst], ['SGST', (b) => b.sgst],
  ['Pay mode', (b) => (b.payments?.length ? paidByText(b) : b.payMode)], ['Udhaar customer', (b) => b.udhaar?.name], ['Udhaar amount', (b) => b.udhaar?.amount], ['Settled by', (b) => b.settledByName], ['Paper bill no', (b) => b.offlineNo], ['Total on paper bill', (b) => b.printedTotal],
  ['Cancelled at', (b) => time(b.cancelled?.at)], ['Cancelled by', (b) => b.cancelled?.byName], ['Cancel reason', (b) => b.cancelled?.reason], ['After cancel', (b) => ({ returned: 'Money returned', again: 'Billed again' })[b.cancelled?.after]],
  ['Restaurant', (b) => b.seller?.name], ['Address', (b) => b.seller?.address], ['GSTIN', (b) => b.seller?.gstin], ['FSSAI', (b) => b.seller?.fssai],
];

// One row per dish. The discount is on the whole bill, so it can't be split over dishes.
const pick = (...names) => names.map((name) => COLUMNS.find(([n]) => n === name));
const DISH_COLUMNS = [
  ...pick('Bill no', 'Status', 'Paid at', 'Ordered at', 'Table', 'Area'),
  ['Dish', (b) => b.dish.name], ['Quantity', (b) => b.dish.quantity], ['Price', (b) => b.dish.price], ['Amount (before discount)', (b) => Math.round(b.dish.price * b.dish.quantity * 100) / 100],
  ...pick('Pay mode', 'Settled by'),
];

// Orders paid before the bill book existed have no Bill until scripts/old-bills.js makes it, so they are written from the order itself.
const oldPaid = (restaurant) => ({ restaurant, status: 'paid', paidAt: { $exists: false } });
const oldRow = (o) => ({ billNo: o.billNo, fromOldOrders: true, orderedAt: o.createdAt, tableNumber: o.table?.tableNumber, area: o.table?.area, items: o.items, totalAmount: o.totalAmount, discount: o.discount || 0, payable: o.totalAmount - (o.discount || 0), payMode: o.payMode, settledByName: o.settledByName, offlineNo: o.offlineNo });

// How much there is to save. A cancelled bill counts twice, so a cancel after the download shows too.
async function billsToSave(restaurant) {
  const [bills, cancelled, old] = await Promise.all([Bill.countDocuments({ restaurant }), Bill.countDocuments({ restaurant, cancelled: { $ne: null } }), Order.countDocuments(oldPaid(restaurant))]);
  return bills + cancelled + old;
}

// Writes the bills of one restaurant as CSV and gives back how many were written (counted as above).
// range: only bills paid in it. dishes: one row per dish instead of per bill.
// Read one by one, so years of bills do not fill the server's memory.
async function writeBills(restaurant, write, { range, dishes: perDish }) {
  const columns = perDish ? DISH_COLUMNS : COLUMNS;
  const row = (values) => write(`${values.map(cell).join(',')}\r\n`);
  const add = async (b) => { for (const dish of perDish ? b.items : [null]) await row(columns.map(([, get]) => get({ ...b, dish }))); };
  let count = 0;
  await write('\uFEFF');
  await row(columns.map(([name]) => name));
  for await (const o of Order.find({ ...oldPaid(restaurant), ...(range && { createdAt: range }) }).sort({ createdAt: 1 }).populate('table', 'tableNumber area').lean().cursor()) {
    await add(oldRow(o));
    count += 1;
  }
  for await (const b of Bill.find({ restaurant, ...(range && { paidAt: range }) }).sort({ billNo: 1 }).lean().cursor()) {
    await add(b);
    count += b.cancelled ? 2 : 1;
  }
  return count;
}

// Sends that file. done(count) runs when all of it is written, before the end of the download.
async function sendBills(res, restaurant, { done, ...options } = {}) {
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="bills.csv"' });
  try {
    const count = await writeBills(restaurant, (text) => res.write(text) || new Promise((go) => { res.once('drain', go); res.once('close', go); }), options);
    if (res.destroyed) return; // the download was stopped
    if (done) await done(count);
    res.end();
  } catch (err) {
    if (!res.headersSent) throw err;
    console.error(err);
    res.destroy(); // a broken file must look broken, not finished
  }
}

module.exports = { billsToSave, oldPaid, sendBills };
