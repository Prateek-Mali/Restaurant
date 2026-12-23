const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Order = require('../models/Order');
const Table = require('../models/Table');
const { getIO, kitchenRoom } = require('../config/socket');
const { PAYMENT_UPDATED } = require('../sockets/orderEvents');
const { logAction } = require('../utils/activity');
const { fail } = require('../utils/fail');
const { httpError } = require('../utils/tenant');

const PAGE = 30;

// The filters of the Bills page → a database filter. Days are India dates, both included.
function wanted({ no, from, to, table, mode, staff, show }) {
  // A number finds that bill in any date: 12 or 0012, or the number on a paper bill (OFF-ABC-0001).
  if (no) return /^\d{1,9}$/.test(no) ? { billNo: Number(no) } : { offlineNo: String(no).trim().toUpperCase() };
  const at = (day, time) => {
    const d = new Date(`${day}T${time}+05:30`);
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || Number.isNaN(+d)) throw httpError(400, 'Wrong date. Please pick the dates again.');
    return d;
  };
  if (staff && !mongoose.isValidObjectId(staff)) throw httpError(400, 'Wrong staff');
  return {
    ...((from || to) && { paidAt: { ...(from && { $gte: at(from, '00:00:00.000') }), ...(to && { $lte: at(to, '23:59:59.999') }) } }),
    ...(table && { tableNumber: Number(table) }),
    ...(mode && { payMode: String(mode) }),
    ...(staff && { settledBy: new mongoose.Types.ObjectId(String(staff)) }),
    ...(show === 'paid' && { cancelled: null }),
    ...(show === 'cancelled' && { cancelled: { $ne: null } }),
  };
}

const ZERO = { bills: 0, cancelled: 0, guests: 0, noGuests: 0, sales: 0, gst: 0, discount: 0, cash: 0, upi: 0, card: 0 };

// Totals of all bills that match, not only the page on screen. Cancelled bills are counted, never added.
async function totalsOf(match) {
  const paid = { $eq: [{ $ifNull: ['$cancelled', null] }, null] };
  const sum = (value, when = paid) => ({ $sum: { $cond: [when, value, 0] } });
  const by = (mode) => sum('$payable', { $and: [paid, { $eq: ['$payMode', mode] }] });
  const [t] = await Bill.aggregate([
    { $match: match },
    { $group: { _id: null, bills: sum(1), cancelled: sum(1, { $not: [paid] }), guests: sum({ $ifNull: ['$guests', 0] }), noGuests: sum({ $cond: [{ $gt: ['$guests', 0] }, 0, 1] }), sales: sum('$payable'), gst: sum({ $add: ['$cgst', '$sgst'] }), discount: sum('$discount'), cash: by('cash'), upi: by('upi'), card: by('card') } },
  ]);
  if (!t) return ZERO;
  delete t._id;
  return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v * 100) / 100]));
}

// GET /api/bills — admin. Newest first, 30 at a time; before = the last bill number already shown.
// The first page also brings the totals.
async function listBills(req, res) {
  const match = { restaurant: req.restaurantId, ...wanted(req.query) };
  const before = Number(req.query.before);
  const [bills, totals] = await Promise.all([
    Bill.find(before > 0 ? { $and: [match, { billNo: { $lt: before } }] } : match).sort({ billNo: -1 }).limit(PAGE + 1).lean(),
    before > 0 ? undefined : totalsOf(match),
  ]);
  res.json({ success: true, bills: bills.slice(0, PAGE), more: bills.length > PAGE, totals });
}

// GET /api/bills/filters — tables and staff that have bills, also ones deleted since.
async function billFilters(req, res) {
  const its = { restaurant: req.restaurantId };
  const [tables, staff] = await Promise.all([
    Bill.distinct('tableNumber', its),
    Bill.aggregate([{ $match: { ...its, settledBy: { $ne: null } } }, { $sort: { billNo: 1 } }, { $group: { _id: '$settledBy', name: { $last: '$settledByName' } } }, { $sort: { name: 1 } }]),
  ]);
  res.json({ success: true, tables: tables.sort((a, b) => a - b), staff });
}

// PATCH /api/bills/:billNo/cancel { reason, after } — admin. The bill stays, with its number, marked cancelled.
// after 'returned': the money was given back, its orders are cancelled, so every sales total leaves them out.
// after 'again': its orders are unpaid again, to be billed with a new number.
async function cancelBill(req, res) {
  const { after } = req.body || {};
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  if (reason.length < 3) return fail(res, 400, 'Write why you cancel this bill');
  if (!['returned', 'again'].includes(after)) return fail(res, 400, 'Pick what happens next: money returned, or bill again');
  const which = { restaurant: req.restaurantId, billNo: Number(req.params.billNo) || 0 };

  const bill = await mongoose.connection.transaction(async (session) => {
    const cancelled = { at: new Date(), by: req.user._id, byName: req.user.name, reason, after };
    const done = await Bill.findOneAndUpdate({ ...which, cancelled: null }, { cancelled }, { new: true, session });
    if (!done) throw (await Bill.exists(which)) ? httpError(409, 'This bill is already cancelled') : httpError(404, 'Bill not found');
    const paid = { _id: { $in: done.orders }, restaurant: req.restaurantId, status: 'paid', billNo: done.billNo };
    if (after === 'again') {
      const table = await Table.findOneAndUpdate({ _id: done.table, restaurant: req.restaurantId }, { status: 'occupied' }, { session });
      if (!table) throw httpError(409, 'The table of this bill was deleted, so it can\'t be billed again. Choose "Money returned".');
    }
    const orders = await Order.updateMany(
      paid,
      after === 'again'
        ? { $set: { status: 'served', billNo: null, discount: 0 }, $unset: { paidAt: 1, payMode: 1, settledBy: 1, settledByName: 1, billClientId: 1, offlineNo: 1 } }
        : { status: 'cancelled' },
      { session }
    );
    if (orders.modifiedCount !== done.orders.length) throw httpError(409, 'The orders of this bill do not match it, so nothing was changed');
    return done;
  });

  await logAction(req, 'bill.cancel', `Bill ${bill.billNo}, Table ${bill.tableNumber}: ₹${bill.payable} cancelled, ${after === 'again' ? 'to bill again' : 'money returned'}. Reason: ${reason}`);
  getIO().to(kitchenRoom(req.restaurantId)).emit(PAYMENT_UPDATED, { cancelled: true });
  res.json({ success: true, bill });
}

module.exports = { listBills, billFilters, cancelBill };
