const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const CashCheck = require('../models/CashCheck');
const DayClose = require('../models/DayClose');
const Expense = require('../models/Expense');
const Order = require('../models/Order');
const Restaurant = require('../models/Restaurant');
const { ZERO, addUp, daysRange, rounded } = require('./billController');
const { cashFields, isDay } = require('./reportController');
const { logAction } = require('../utils/activity');
const { dayOfDate } = require('../utils/businessDay');
const { fail } = require('../utils/fail');
const { httpError } = require('../utils/tenant');
const { receivedOn } = require('../utils/udhaar');

const UNPAID = ['placed', 'preparing', 'ready', 'served'];

// Everything the closing report shows about one day, and the bills it was made from.
async function figuresOf(restaurant, day, paidAt, session) {
  const got = { cash: 0, upi: 0, card: 0 }; // udhaar paid back on this day: money in, but not a sale
  Object.values(await receivedOn(restaurant, paidAt, 0, session)).forEach((d) => Object.keys(got).forEach((mode) => (got[mode] += d[mode])));
  const its = { restaurant };
  const [sums] = await Bill.aggregate([{ $match: { ...its, paidAt } }, addUp(null)]).session(session);
  const bills = await Bill.find({ ...its, paidAt }).select('billNo payable cancelled').sort({ billNo: 1 }).session(session).lean();
  const [spent] = await Expense.aggregate([{ $match: { ...its, day } }, { $group: { _id: null, amount: { $sum: '$amount' } } }]).session(session);
  // Numbers between the first and the last bill of the day that no bill or order has.
  const between = { ...its, billNo: { $gte: sums?.first || 0, $lte: sums?.last || 0 } };
  const have = new Set(sums?.last ? [...(await Bill.distinct('billNo', between).session(session)), ...(await Order.distinct('billNo', between).session(session))] : []);
  const missing = sums?.last ? Array.from({ length: sums.last - sums.first + 1 }, (_, i) => sums.first + i).filter((n) => !have.has(n)) : [];
  const unpaid = await Order.aggregate([
    { $match: { ...its, status: { $in: UNPAID }, createdAt: { $lte: paidAt.$lte } } },
    { $group: { _id: '$table', amount: { $sum: '$totalAmount' } } },
    { $lookup: { from: 'tables', localField: '_id', foreignField: '_id', as: 'table' } },
    { $project: { _id: 0, amount: 1, table: { $first: '$table.tableNumber' } } },
    { $sort: { table: 1 } },
  ]).session(session);
  const { _id, ...totals } = sums || ZERO;
  return { figures: rounded({ ...totals, expenses: spent?.amount || 0, gotCash: got.cash, gotUpi: got.upi, gotCard: got.card, missing: missing.slice(0, 50), unpaid }), bills };
}

// What changed since the day was closed. The closed copy itself stays as it was.
function sinceClosing(doc, now) {
  const paid = new Set(doc.paidBills.map(String));
  const gone = new Set(doc.cancelledBills.map(String));
  const got = (f) => (f.gotCash || 0) + (f.gotUpi || 0) + (f.gotCard || 0); // not there on days closed before the udhaar book
  const short = (b) => ({ billNo: b.billNo, payable: b.payable, cancelled: !!b.cancelled });
  return {
    added: now.bills.filter((b) => !paid.has(String(b._id)) && !gone.has(String(b._id))).map(short),
    cancelled: now.bills.filter((b) => paid.has(String(b._id)) && b.cancelled).map(short),
    udhaar: Math.round((got(now.figures) - got(doc.figures)) * 100) / 100,
    expenses: Math.round((now.figures.expenses - doc.figures.expenses) * 100) / 100,
  };
}

const allAtOnce = { readConcern: { level: 'snapshot' } }; // a bill being paid right now is in all of it, or in none

// GET /api/reports/close/:day — admin: the closed report, or how the day looks now.
async function getDay(req, res) {
  const { day } = req.params;
  if (!isDay(day)) return fail(res, 400, 'Pick a day');
  const its = { restaurant: req.restaurantId, day };
  const { dayEndsAt = 0 } = await Restaurant.findById(req.restaurantId).select('dayEndsAt');
  const doc = await DayClose.findOne(its).lean();
  const range = doc?.closed ? { $gte: doc.start, $lte: doc.end } : daysRange(day, day, dayEndsAt);
  const now = await mongoose.connection.transaction((session) => figuresOf(req.restaurantId, day, range, session), allAtOnce);
  const history = (doc?.history || []).map(({ closedAt, closedBy, openedAt, openedBy, reason }) => ({ closedAt, closedBy, openedAt, openedBy, reason }));
  const base = { success: true, day, today: dayOfDate(new Date(), dayEndsAt), dayEndsAt, history };
  if (doc?.closed) return res.json({ ...base, closed: { at: doc.closedAt, by: doc.closedBy }, figures: doc.figures, cash: doc.cash, since: sinceClosing(doc, now) });
  res.json({ ...base, closed: null, figures: now.figures, cash: await CashCheck.findOne(its).select('-_id opening paidOut counted note') });
}

// POST /api/reports/close/:day { opening, paidOut, counted, note } — admin: saves the cash check and the report together.
async function closeDay(req, res) {
  const { day } = req.params;
  const cash = cashFields(req.body || {});
  if (typeof cash === 'string') return fail(res, 400, cash);
  const { dayEndsAt = 0 } = await Restaurant.findById(req.restaurantId).select('dayEndsAt');
  if (!isDay(day) || day > dayOfDate(new Date(), dayEndsAt)) return fail(res, 400, 'Pick today or an earlier day');
  const its = { restaurant: req.restaurantId, day };
  const already = httpError(409, 'This day is already closed');

  let figures;
  try {
    await mongoose.connection.transaction(async (session) => {
      const doc = (await DayClose.findOne(its).session(session)) || new DayClose(its);
      if (doc.closed) throw already;
      const paidAt = daysRange(day, day, dayEndsAt);
      const now = await figuresOf(req.restaurantId, day, paidAt, session);
      figures = now.figures;
      const idsOf = (cancelled) => now.bills.filter((b) => !!b.cancelled === cancelled).map((b) => b._id);
      doc.set({ closed: true, start: paidAt.$gte, end: paidAt.$lte, figures, cash, paidBills: idsOf(false), cancelledBills: idsOf(true), closedAt: new Date(), closedBy: req.user.name });
      await doc.save({ session });
      await CashCheck.updateOne(its, { ...cash, by: req.user.name }, { upsert: true, runValidators: true, session });
    }, allAtOnce);
  } catch (err) {
    throw err.code === 11000 ? already : err; // closed on two devices at once
  }
  const gap = Math.round((cash.counted - (cash.opening + figures.cash + figures.gotCash - cash.paidOut)) * 100) / 100;
  await logAction(req, 'day.close', `${day} closed: ${figures.bills} ${figures.bills === 1 ? 'bill' : 'bills'}, sales ₹${figures.sales}, cash ${gap ? `₹${Math.abs(gap)} ${gap < 0 ? 'missing' : 'extra'}` : 'correct'}`);
  res.json({ success: true });
}

// POST /api/reports/close/:day/open { reason } — admin. The closed copy is kept in the history.
async function openDay(req, res) {
  const { day } = req.params;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  if (reason.length < 3) return fail(res, 400, 'Write why you open this day again');
  const doc = await DayClose.findOne({ restaurant: req.restaurantId, day: String(day), closed: true });
  if (!doc) return fail(res, 409, 'This day is not closed');
  const { figures, cash, closedAt, closedBy } = doc.toObject();
  const done = await DayClose.updateOne(
    { _id: doc._id, closed: true, closedAt },
    { closed: false, $push: { history: { figures, cash, closedAt, closedBy, openedAt: new Date(), openedBy: req.user.name, reason } } }
  );
  if (!done.modifiedCount) return fail(res, 409, 'This day was just changed on another device');
  await logAction(req, 'day.open', `${day} opened again. Reason: ${reason}`);
  res.json({ success: true });
}

// PUT /api/reports/day-end { hour } — admin: 0 = midnight, up to 6 in the morning.
async function setDayEnd(req, res) {
  const { hour } = req.body || {};
  if (!Number.isInteger(hour) || hour < 0 || hour > 6) return fail(res, 400, 'Pick a time from 12 midnight to 6 am');
  await Restaurant.updateOne({ _id: req.restaurantId }, { dayEndsAt: hour });
  await logAction(req, 'day.end', `The day now ends at ${hour ? `${hour} am` : '12 midnight'}`);
  res.json({ success: true, dayEndsAt: hour });
}

module.exports = { getDay, closeDay, openDay, setDayEnd };
