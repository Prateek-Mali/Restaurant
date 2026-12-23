const Bill = require('../models/Bill');
const Order = require('../models/Order');

const time = (d) => (d ? new Date(d).toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }) : ''); // 2026-12-23 22:15:00, India
// A text starting with = + - @ would run as a formula in Excel, so it gets a ' in front.
const cell = (v) => `"${String(typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v ?? '').replace(/"/g, '""')}"`;
const dishes = (items) => items.map((i) => `${i.quantity} x ${i.name} @ ${i.price}`).join('; ');

const COLUMNS = [
  ['Bill no', (b) => b.billNo], ['Status', (b) => b.status || (b.cancelled ? 'Cancelled' : 'Paid')], ['Paid at', (b) => time(b.paidAt)], ['Ordered at', (b) => time(b.orderedAt)],
  ['Table', (b) => b.tableNumber], ['Area', (b) => b.area], ['Guests', (b) => b.guests], ['Dishes', (b) => dishes(b.items)],
  ['Total', (b) => b.totalAmount], ['Discount', (b) => b.discount], ['Paid amount', (b) => b.payable], ['Taxable', (b) => b.taxable], ['CGST', (b) => b.cgst], ['SGST', (b) => b.sgst],
  ['Pay mode', (b) => b.payMode], ['Settled by', (b) => b.settledByName], ['Paper bill no', (b) => b.offlineNo], ['Total on paper bill', (b) => b.printedTotal],
  ['Cancelled at', (b) => time(b.cancelled?.at)], ['Cancelled by', (b) => b.cancelled?.byName], ['Cancel reason', (b) => b.cancelled?.reason], ['After cancel', (b) => ({ returned: 'Money returned', again: 'Billed again' })[b.cancelled?.after]],
  ['Restaurant', (b) => b.seller?.name], ['Address', (b) => b.seller?.address], ['GSTIN', (b) => b.seller?.gstin], ['FSSAI', (b) => b.seller?.fssai],
];

// Orders paid before the bill book existed have no Bill, so they are written from the order itself.
const oldPaid = (restaurant) => ({ restaurant, status: 'paid', paidAt: { $exists: false } });
const oldRow = (o) => ({ billNo: o.billNo, status: 'Paid, from an old order', orderedAt: o.createdAt, tableNumber: o.table?.tableNumber, area: o.table?.area, items: o.items, totalAmount: o.totalAmount, discount: o.discount || 0, payable: o.totalAmount - (o.discount || 0), payMode: o.payMode, settledByName: o.settledByName, offlineNo: o.offlineNo });

// How much there is to save. A cancelled bill counts twice, so a cancel after the download shows too.
async function billsToSave(restaurant) {
  const [bills, cancelled, old] = await Promise.all([Bill.countDocuments({ restaurant }), Bill.countDocuments({ restaurant, cancelled: { $ne: null } }), Order.countDocuments(oldPaid(restaurant))]);
  return bills + cancelled + old;
}

// Writes every bill of one restaurant as CSV, one row each, and gives back how many were written (counted as above).
// Read one by one, so years of bills do not fill the server's memory.
async function writeBills(restaurant, write) {
  const row = (values) => write(`${values.map(cell).join(',')}\r\n`);
  let count = 0;
  await write('\uFEFF');
  await row(COLUMNS.map(([name]) => name));
  for await (const o of Order.find(oldPaid(restaurant)).sort({ createdAt: 1 }).populate('table', 'tableNumber area').lean().cursor()) {
    await row(COLUMNS.map(([, get]) => get(oldRow(o))));
    count += 1;
  }
  for await (const b of Bill.find({ restaurant }).sort({ billNo: 1 }).lean().cursor()) {
    await row(COLUMNS.map(([, get]) => get(b)));
    count += b.cancelled ? 2 : 1;
  }
  return count;
}

module.exports = { billsToSave, writeBills };
