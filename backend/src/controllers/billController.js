const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const CollectOrder = require('../models/CollectOrder');
const CashCheck = require('../models/CashCheck');
const Expense = require('../models/Expense');
const Order = require('../models/Order');
const Restaurant = require('../models/Restaurant');
const Table = require('../models/Table');
const { getIO, kitchenRoom } = require('../config/socket');
const { PAYMENT_UPDATED } = require('../sockets/orderEvents');
const { logAction } = require('../utils/activity');
const { checkSeals } = require('../utils/bills');
const { zoneOf } = require('../utils/businessDay');
const { sendBills } = require('../utils/billsCsv');
const { fail } = require('../utils/fail');
const { httpError } = require('../utils/tenant');

const PAGE = 30;
const isId = (v) => /^[a-f\d]{24}$/.test(v);

// India days (YYYY-MM-DD, both included) → a database range. endsAt: Restaurant.dayEndsAt.
function daysRange(from, to, endsAt) {
  const at = (day, time) => {
    const d = new Date(`${day}T${time}${zoneOf(endsAt)}`);
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || Number.isNaN(+d)) throw httpError(400, 'Wrong date. Please pick the dates again.');
    return d;
  };
  return { ...(from && { $gte: at(from, '00:00:00.000') }), ...(to && { $lte: at(to, '23:59:59.999') }) };
}

// The filters of the Bills page → a database filter. Days are India dates, both included.
function wanted({ no, from, to, table, mode, staff, show }, endsAt) {
  // A number finds that bill in any date: 12 or 0012, or the number on a paper bill (OFF-ABC-0001).
  if (no) return /^\d{1,9}$/.test(no) ? { billNo: Number(no) } : { offlineNo: String(no).trim().toUpperCase() };
  if (staff && !mongoose.isValidObjectId(staff)) throw httpError(400, 'Wrong staff');
  return {
    ...((from || to) && { paidAt: daysRange(from, to, endsAt) }),
    ...(table && { tableNumber: Number(table) }),
    ...(mode && (mode === 'none' ? { payMode: null } : { $or: [{ payMode: String(mode) }, { 'payments.mode': String(mode) }] })), // a bill paid in parts shows under each
    ...(staff && { settledBy: new mongoose.Types.ObjectId(String(staff)) }),
    ...(show === 'paid' && { cancelled: null }),
    ...(show === 'cancelled' && { cancelled: { $ne: null } }),
  };
}

const endsAtOf = async (restaurant) => (await Restaurant.findById(restaurant).select('dayEndsAt')).dayEndsAt;

const ZERO = { bills: 0, cancelled: 0, cancelledAmount: 0, guests: 0, noGuests: 0, sales: 0, gst: 0, discount: 0, cash: 0, upi: 0, card: 0, other: 0 };

const rounded = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 100) / 100 : v]));

// The part of a bill (or order) paid this way: all of it, or its parts when paid in more than one way.
const paidBy = (mode, amount) => ({
  $cond: [
    { $eq: ['$payMode', 'mixed'] },
    { $sum: { $map: { input: { $ifNull: ['$payments', []] }, as: 'p', in: { $cond: [{ $eq: ['$$p.mode', mode] }, '$$p.amount', 0] } } } },
    { $cond: [{ $eq: ['$payMode', mode] }, amount, 0] },
  ],
});

// Adds bills up, one row per _id. Cancelled bills are counted, never added.
function addUp(_id) {
  const paid = { $eq: [{ $ifNull: ['$cancelled', null] }, null] };
  const sum = (value, when = paid) => ({ $sum: { $cond: [when, value, 0] } });
  const by = (mode) => sum(paidBy(mode, '$payable'));
  return { $group: { _id, bills: sum(1), cancelled: sum(1, { $not: [paid] }), cancelledAmount: sum('$payable', { $not: [paid] }), guests: sum({ $ifNull: ['$guests', 0] }), noGuests: sum({ $cond: [{ $gt: ['$guests', 0] }, 0, 1] }), first: { $min: '$billNo' }, last: { $max: '$billNo' }, sales: sum('$payable'), gst: sum({ $add: ['$cgst', '$sgst'] }), discount: sum('$discount'), cash: by('cash'), upi: by('upi'), card: by('card'), other: sum('$payable', { $and: [paid, { $not: [{ $in: ['$payMode', ['cash', 'upi', 'card', 'mixed']] }] }] }) } }; // other: online, or not recorded on an old order
}

// Totals of all bills that match, not only the page on screen.
async function totalsOf(match) {
  const [t] = await Bill.aggregate([{ $match: match }, addUp(null)]);
  return t ? rounded(t) : ZERO;
}

// GET /api/bills — admin. Newest first, 30 at a time; before = the last bill already shown: its number, or its id when it has none (old ones, at the end).
// The first page also brings the totals.
async function listBills(req, res) {
  const match = { restaurant: req.restaurantId, ...wanted(req.query, await endsAtOf(req.restaurantId)) };
  const before = String(req.query.before || '');
  const older = isId(before) ? { billNo: null, _id: { $lt: before } } : Number(before) > 0 && { $or: [{ billNo: { $lt: Number(before) } }, { billNo: null }] };
  const [bills, totals] = await Promise.all([
    Bill.find(older ? { $and: [match, older] } : match).sort({ billNo: -1, _id: -1 }).limit(PAGE + 1).lean(),
    older ? undefined : totalsOf(match),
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

// GET /api/bills/days?from&to — admin: the day book. One row per India day, newest first, and what looks wrong.
async function dayBook(req, res) {
  const { from, to } = req.query;
  if (!from || !to || from > to) return fail(res, 400, 'Pick the dates');
  const endsAt = await endsAtOf(req.restaurantId);
  const range = daysRange(from, to, endsAt);
  const its = { restaurant: req.restaurantId };
  const dayOf = (field) => ({ $dateToString: { format: '%Y-%m-%d', date: field, timezone: zoneOf(endsAt) } });
  const paidOrders = (when, field) => [
    { $match: { ...its, status: 'paid', ...when } },
    { $set: { got: { $subtract: ['$totalAmount', { $ifNull: ['$discount', 0] }] } } },
    { $group: { _id: dayOf(field), orders: { $sum: 1 }, sales: { $sum: '$got' }, cash: { $sum: paidBy('cash', '$got') } } },
  ];

  // All read at one moment, so a bill being paid right now can't look like a mistake.
  const data = await mongoose.connection.transaction(async (session) => ({
    billSeq: (await Restaurant.findById(req.restaurantId).select('billSeq').session(session)).billSeq || 0,
    numbers: [...(await Bill.distinct('billNo', its).session(session)), ...(await Order.distinct('billNo', its).session(session))],
    bills: await Bill.aggregate([{ $match: { ...its, paidAt: range } }, addUp(dayOf('$paidAt'))]).session(session),
    orders: await Order.aggregate(paidOrders({ paidAt: range }, '$paidAt')).session(session),
    old: await Order.aggregate(paidOrders({ paidAt: null, createdAt: range }, '$createdAt')).session(session), // paid before the bill book
    expenses: await Expense.aggregate([{ $match: { ...its, day: { $gte: from, $lte: to } } }, { $group: { _id: '$day', amount: { $sum: '$amount' } } }]).session(session),
    checks: await CashCheck.find({ ...its, day: { $gte: from, $lte: to } }).session(session).lean(),
  }), { readConcern: { level: 'snapshot' } });

  const days = {};
  const on = (day) => (days[day] ||= { day, ...ZERO, expenses: 0 });
  data.bills.forEach(({ _id, ...row }) => Object.assign(on(_id), row));
  data.expenses.forEach((e) => (on(e._id).expenses = e.amount));
  const cashOn = {};
  [...data.orders, ...data.old].forEach((o) => (cashOn[o._id] = (cashOn[o._id] || 0) + o.cash));
  // Counted against what should be in the drawer, like the cash check in Reports.
  data.checks.forEach((c) => (on(c.day).cashGap = c.counted - (c.opening + (cashOn[c.day] || 0) - c.paidOut)));

  const soldOn = Object.fromEntries(data.orders.map((o) => [o._id, o.sales]));
  const different = [...new Set([...Object.keys(soldOn), ...data.bills.map((b) => b._id)])]
    .map((day) => rounded({ day, bills: days[day]?.sales || 0, sales: soldOn[day] || 0 }))
    .filter((d) => Math.abs(d.bills - d.sales) >= 0.01);
  const have = new Set(data.numbers);
  const missing = Array.from({ length: data.billSeq }, (_, i) => i + 1).filter((n) => !have.has(n));

  res.json({
    success: true,
    days: Object.values(days).map(rounded).sort((a, b) => b.day.localeCompare(a.day)),
    missing: missing.slice(0, 50), // of all bills ever: a missing number has no date
    missingCount: missing.length,
    different,
    old: rounded({ orders: data.old.reduce((t, o) => t + o.orders, 0), sales: data.old.reduce((t, o) => t + o.sales, 0) }),
  });
}

// GET /api/bills/csv?from&to&rows=bills|dishes — admin: a file with one row per bill, or one row per dish.
const downloadCsv = async (req, res) => {
  const { from, to, rows } = req.query;
  if (!from || !to || from > to) return fail(res, 400, 'Pick the dates');
  return sendBills(res, req.restaurantId, { range: daysRange(from, to, await endsAtOf(req.restaurantId)), dishes: rows === 'dishes' });
};

// GET /api/bills/record?from&to — admin: the sales and GST record for these days, to print for the accountant or a tax officer.
// Only from saved bills, never typed. No customer names or numbers.
const MOST_LINES = 1000; // more bills than this are not listed one by one; the downloaded file has them all
async function salesRecord(req, res) {
  const { from, to } = req.query;
  if (!from || !to || from > to) return fail(res, 400, 'Pick the dates');
  const its = { restaurant: req.restaurantId };
  const inDays = { ...its, paidAt: daysRange(from, to, await endsAtOf(req.restaurantId)) };
  const data = await mongoose.connection.transaction(async (session) => {
    const r = await Restaurant.findById(req.restaurantId).select('name address gstin fssai').session(session).lean();
    const [sums] = await Bill.aggregate([{ $match: inDays }, addUp(null)]).session(session);
    const rates = await Bill.aggregate([
      { $match: { ...inDays, cancelled: null } },
      { $group: { _id: { $ifNull: ['$gstPercent', 5] }, bills: { $sum: 1 }, value: { $sum: '$payable' }, taxable: { $sum: '$taxable' }, cgst: { $sum: '$cgst' }, sgst: { $sum: '$sgst' } } },
      { $sort: { _id: 1 } },
    ]).session(session);
    const { first, last } = sums || {};
    const have = new Set(first ? await Bill.distinct('billNo', { ...its, billNo: { $gte: first, $lte: last } }).session(session) : []);
    const missing = first ? Array.from({ length: last - first + 1 }, (_, i) => first + i).filter((n) => !have.has(n)) : [];
    const seals = first ? await checkSeals(req.restaurantId, first, last, session) : { sealed: 0, broken: [] };
    const listed = Bill.find(inDays).select('billNo paidAt payable gstPercent taxable cgst sgst payMode payments cancelled').sort({ billNo: 1, _id: 1 }).session(session).lean();
    const cancelled = Bill.find({ ...inDays, cancelled: { $ne: null } }).select('billNo payable cancelled').sort({ billNo: 1 }).limit(MOST_LINES).session(session).lean();
    return { restaurant: r, totals: rounded(sums || ZERO), rates: rates.map(rounded), missing, seals, bills: await listed.limit(MOST_LINES + 1), cancelled: await cancelled };
  }, { readConcern: { level: 'snapshot' } });
  if (data.bills.length > MOST_LINES) data.bills = null;
  res.json({ success: true, from, to, by: req.user.name, ...data });
}

// PATCH /api/bills/:billNo/cancel { reason, after } — admin. An old bill without a number: its id instead. The bill stays, with its number, marked cancelled.
// after 'returned': the money was given back, its orders are cancelled, so every sales total leaves them out.
// after 'again': its orders are unpaid again, to be billed with a new number.
async function cancelBill(req, res) {
  const { after } = req.body || {};
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  if (reason.length < 3) return fail(res, 400, 'Write why you cancel this bill');
  if (!['returned', 'again'].includes(after)) return fail(res, 400, 'Pick what happens next: money returned, or bill again');
  const which = { restaurant: req.restaurantId, ...(isId(req.params.billNo) ? { _id: req.params.billNo } : { billNo: Number(req.params.billNo) || 0 }) };

  const bill = await mongoose.connection.transaction(async (session) => {
    const cancelled = { at: new Date(), by: req.user._id, byName: req.user.name, reason, after };
    const done = await Bill.findOneAndUpdate({ ...which, cancelled: null }, { cancelled }, { returnDocument: 'after', session });
    if (!done) throw (await Bill.exists(which)) ? httpError(409, 'This bill is already cancelled') : httpError(404, 'Bill not found');
    const paid = { _id: { $in: done.orders }, restaurant: req.restaurantId, status: 'paid', billNo: done.billNo ?? null };
    if (after === 'again') {
      const table = await Table.findOneAndUpdate({ _id: done.table, restaurant: req.restaurantId }, { status: 'occupied' }, { session });
      if (!table) throw httpError(409, 'The table of this bill was deleted, so it can\'t be billed again. Choose "Money returned".');
    }
    let changed = 0;
    if (after === 'returned') changed = (await Order.updateMany(paid, { $set: { status: 'cancelled', cancel: { reason, by: req.user._id, byName: req.user.name, at: new Date() } }, $unset: { kitchenStep: 1 } }, { session })).modifiedCount;
    // To pay again: food still in the kitchen goes back to that step, the rest is served.
    else for (const step of ['placed', 'preparing', 'ready', null]) {
      const back = { $set: { status: step || 'served', billNo: null, discount: 0 }, $unset: { kitchenStep: 1, paidAt: 1, gstPercent: 1, payMode: 1, payments: 1, settledBy: 1, settledByName: 1, billClientId: 1, offlineNo: 1 } };
      changed += (await Order.updateMany({ ...paid, kitchenStep: step }, back, { session })).modifiedCount;
    }
    if (changed !== done.orders.length) throw httpError(409, 'The orders of this bill do not match it, so nothing was changed');
    return done;
  });

  // An order to collect goes with its bill: the kitchen stops, and the customer's page says so.
  await CollectOrder.updateOne({ restaurant: req.restaurantId, order: { $in: bill.orders }, status: { $ne: 'collected' } }, { status: 'cancelled', cancelReason: reason });
  await logAction(req, 'bill.cancel', `Bill ${bill.billNo || 'without a number'}, Table ${bill.tableNumber ?? 'not recorded'}: ₹${bill.payable} cancelled, ${after === 'again' ? 'to bill again' : 'money returned'}. Reason: ${reason}`);
  getIO().to(kitchenRoom(req.restaurantId)).emit(PAYMENT_UPDATED, { cancelled: true });
  res.json({ success: true, bill });
}

module.exports = { ZERO, addUp, daysRange, rounded, dayBook, salesRecord, downloadCsv, listBills, billFilters, cancelBill };
