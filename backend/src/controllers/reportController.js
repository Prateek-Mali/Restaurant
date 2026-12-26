const crypto = require('crypto');
const ActivityLog = require('../models/ActivityLog');
const CashCheck = require('../models/CashCheck');
const DayClose = require('../models/DayClose');
const Expense = require('../models/Expense');
const { logAction } = require('../utils/activity');
const Restaurant = require('../models/Restaurant');
const { mailReady, ownerMail, NO_OWNER } = require('../utils/dailySummary');
const { PARTS, partsOf, lastWeek, salesNeeded, sendWeek } = require('../utils/weeklyReport');
const { sendMonth } = require('../utils/caReport');
const { FIXED, costsOf } = require('../utils/costs');
const { fail } = require('../utils/fail');

// GET /api/reports/activity?limit — admin: newest staff actions first.
async function getActivity(req, res) {
  const limit = Math.min(Number(req.query.limit) || 300, 1000);
  const logs = await ActivityLog.find({ restaurant: req.restaurantId }).sort({ createdAt: -1 }).limit(limit);
  res.json({ success: true, logs });
}

const isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const today = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10); // India time

// GET /api/reports/cash?from&to — admin: the saved day-end cash checks, newest first.
async function getCashChecks(req, res) {
  const { from, to } = req.query;
  if (!isDay(from) || !isDay(to)) return fail(res, 400, 'Pick the dates');
  const checks = await CashCheck.find({ restaurant: req.restaurantId, day: { $gte: from, $lte: to } }).sort({ day: -1 });
  res.json({ success: true, checks });
}

// The checked amounts of a cash check, or the reason they are refused.
function cashFields({ opening, paidOut, counted, note }) {
  if (![opening, paidOut, counted].every((n) => typeof n === 'number' && n >= 0 && n <= 1e7)) return 'Enter the cash amounts, 0 or more';
  return { opening, paidOut, counted, note: typeof note === 'string' ? note.trim().slice(0, 200) : '' };
}

// PUT /api/reports/cash/:day { opening, paidOut, counted, note } — admin: save or correct one day.
async function saveCashCheck(req, res) {
  const { day } = req.params;
  if (!isDay(day) || day > today()) return fail(res, 400, 'Pick today or an earlier day');
  const cash = cashFields(req.body);
  if (typeof cash === 'string') return fail(res, 400, cash);
  if (await DayClose.exists({ restaurant: req.restaurantId, day, closed: true })) return fail(res, 409, 'This day is closed. Open it again on the Close day page to change the cash.');
  const before = await CashCheck.findOneAndUpdate({ restaurant: req.restaurantId, day }, { ...cash, by: req.user.name }, { upsert: true, runValidators: true });
  const text = (c) => `opening ₹${c.opening}, paid out ₹${c.paidOut}, counted ₹${c.counted}`;
  await logAction(req, 'cash.check', `${day}: ${text(cash)}${before ? ` (before: ${text(before)})` : ''}`);
  res.json({ success: true, check: await CashCheck.findOne({ restaurant: req.restaurantId, day }) });
}

// The checked fields of an expense, or the reason it is refused.
function expenseFields({ day, kind, amount, note }) {
  if (!isDay(day) || day > today()) return 'Pick today or an earlier day';
  if (!Expense.KINDS.includes(kind)) return 'Choose what the money was for';
  if (typeof amount !== 'number' || !(amount >= 0.01 && amount <= 1e7)) return 'Enter the amount, more than 0';
  return { day, kind, amount: Math.round(amount * 100) / 100, note: typeof note === 'string' ? note.trim().slice(0, 200) : '' };
}
const expenseText = (e) => `${e.day}: ${e.kind} ₹${e.amount}${e.note ? ` (${e.note})` : ''}`;
const oneExpense = (req) => ({ _id: String(req.params.id), restaurant: req.restaurantId });

// GET /api/reports/expenses?from&to — admin: newest first, and everything else that is taken off the profit in these days (utils/costs.js).
// perDay: { day: ₹ } all of it together. monthly: the saved ₹ a month. missing: costs nobody told us.
async function getExpenses(req, res) {
  const { from, to } = req.query;
  if (!isDay(from) || !isDay(to)) return fail(res, 400, 'Pick the dates');
  const r = await Restaurant.findById(req.restaurantId);
  const c = await costsOf(r, from, to);
  const round = (n) => Math.round(n * 100) / 100;
  const each = (o, of) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round(of(v))]));
  res.json({ success: true, expenses: c.expenses, kinds: Expense.KINDS, salary: round(c.salary), fixed: each(c.fixed, (n) => n), wasted: round(c.wasted), perDay: each(c.perDay, (d) => d.salary + d.fixed + d.spent + d.wasted), missing: c.missing, monthly: monthlyOf(r) });
}

const monthlyOf = (r) => Object.fromEntries(Object.keys(FIXED).map((k) => [k, r.fixedCosts?.[k] ?? null]));

// PUT /api/reports/fixed-costs { rent, electricity, other } — admin: ₹ a month, null = not told, 0 = none.
async function setFixedCosts(req, res) {
  const sent = Object.keys(FIXED).filter((k) => req.body?.[k] !== undefined);
  if (!sent.length || !sent.every((k) => req.body[k] === null || (typeof req.body[k] === 'number' && req.body[k] >= 0 && req.body[k] <= 1e7))) return fail(res, 400, 'Enter the amount for one month, 0 or more');
  const r = await Restaurant.findById(req.restaurantId);
  const before = monthlyOf(r);
  for (const k of sent) r.fixedCosts[k] = req.body[k] === null ? undefined : Math.round(req.body[k] * 100) / 100;
  await r.save();
  const monthly = monthlyOf(r);
  const said = (n) => (n === null ? 'not set' : `₹${n}`);
  await logAction(req, 'expense.monthly', sent.filter((k) => before[k] !== monthly[k]).map((k) => `${FIXED[k]}: ${said(before[k])} → ${said(monthly[k])} a month`).join(', ') || 'Monthly costs saved, nothing changed');
  res.json({ success: true, monthly });
}

// GET /api/reports/sales-needed — admin: the sales needed today to avoid a loss.
async function getSalesNeeded(req, res) {
  res.json({ success: true, ...(await salesNeeded(await Restaurant.findById(req.restaurantId))) });
}

// One press sends one email: the same report to the same address is refused while it is being sent and for 2 minutes after.
// Noted in the database in one step, so two presses at the same moment, or two servers, also send only one. If it was not sent, it can be tried again at once.
const AGAIN_MS = 2 * 60000;
async function onePress(id, key, send) {
  const free = { _id: id, sentNow: { $not: { $elemMatch: { key, at: { $gt: new Date(Date.now() - AGAIN_MS) } } } } };
  const mine = await Restaurant.updateOne(free, { $push: { sentNow: { $each: [{ key, at: new Date() }], $slice: -20 } } });
  if (!mine.modifiedCount) return { sent: false, repeat: true, reason: 'This report was just sent, so it is not sent twice. Look in the inbox and in Spam. You can send it again in 2 minutes.' };
  let out;
  try {
    out = await send();
    return out;
  } finally {
    if (!out?.sent && !out?.unsure) await Restaurant.updateOne({ _id: id }, { $pull: { sentNow: { key } } });
  }
}
const reportKey = (r, { from, to }) => `report ${from} ${to} ${partsOf(r).join()} ${ownerMail(r)}`;

// POST /api/reports/expenses { day, kind, amount, note } — admin
async function addExpense(req, res) {
  const fields = expenseFields(req.body);
  if (typeof fields === 'string') return fail(res, 400, fields);
  const expense = await Expense.create({ ...fields, restaurant: req.restaurantId, by: req.user.name });
  await logAction(req, 'expense.add', expenseText(expense));
  res.status(201).json({ success: true, expense });
}

// PUT /api/reports/expenses/:id — admin: correct one.
async function changeExpense(req, res) {
  const fields = expenseFields(req.body);
  if (typeof fields === 'string') return fail(res, 400, fields);
  const before = await Expense.findOneAndUpdate(oneExpense(req), fields);
  if (!before) return fail(res, 404, 'This expense was already deleted');
  await logAction(req, 'expense.change', `${expenseText(fields)} (before: ${expenseText(before)})`);
  res.json({ success: true });
}

// DELETE /api/reports/expenses/:id — admin
async function deleteExpense(req, res) {
  const gone = await Expense.findOneAndDelete(oneExpense(req));
  if (!gone) return fail(res, 404, 'This expense was already deleted');
  await logAction(req, 'expense.delete', expenseText(gone));
  res.json({ success: true });
}

// Today's report, the same email as for any other dates: profit or loss and the Excel file.
// A day can end after midnight, so at 1 am "today" may still be yesterday.
function dayNow(restaurant) {
  const day = new Date(Date.now() + (5.5 - (restaurant.dayEndsAt || 0)) * 3600 * 1000).toISOString().slice(0, 10);
  return { from: day, to: day };
}
const sendToday = (restaurant) => sendWeek(restaurant, new Date(), dayNow(restaurant));

// POST /api/reports/daily-summary — admin: email today's summary to the owner now.
async function sendMySummary(req, res) {
  const r = await Restaurant.findById(req.restaurantId);
  res.json({ success: true, ...(await onePress(r._id, reportKey(r, dayNow(r)), () => sendToday(r))) });
}

// GET / PUT /api/reports/weekly { on } the Sunday email, { daily } yesterday's report every morning, { monthly } last month's report with the data for the CA, { parts } what goes in the Sunday one — admin. POST: last week now, or the days { from, to }.
async function getWeekly(req, res) {
  const r = await Restaurant.findById(req.restaurantId).select('weeklyEmail dailyEmail monthlyEmail reportParts ownerEmail');
  res.json({ success: true, on: r?.weeklyEmail === true, to: ownerMail(r), daily: r?.dailyEmail === true, monthly: r?.monthlyEmail === true, parts: r ? partsOf(r) : PARTS });
}
async function setWeekly(req, res) {
  const { parts, daily, monthly } = req.body || {};
  if (parts !== undefined) {
    if (!Array.isArray(parts) || !parts.every((p) => PARTS.includes(p))) return fail(res, 400, 'Pick from the list what goes in the email');
    const picked = PARTS.filter((p) => parts.includes(p));
    await Restaurant.updateOne({ _id: req.restaurantId }, { reportParts: picked });
    await logAction(req, 'report.weekly', `Report by email now has: ${picked.join(', ') || 'only the total earned'}`);
    return res.json({ success: true, parts: picked });
  }
  const [field, name, on] = typeof monthly === 'boolean' ? ['monthlyEmail', 'Monthly report', monthly]
    : typeof daily === 'boolean' ? ['dailyEmail', 'Daily report', daily] : ['weeklyEmail', 'Weekly report', req.body?.on === true];
  if (on && !mailReady()) return fail(res, 409, 'Email is not set up on the server yet, so nothing could be sent. Ask support to set it up.');
  if (on && !ownerMail(await Restaurant.findById(req.restaurantId).select('ownerEmail'))) return fail(res, 409, NO_OWNER);
  await Restaurant.updateOne({ _id: req.restaurantId }, { [field]: on });
  await logAction(req, 'report.weekly', `${name} by email turned ${on ? 'ON' : 'OFF'}`);
  res.json({ success: true, on });
}
async function sendMyWeek(req, res) {
  const { from, to } = req.body || {};
  const range = from || to ? { from, to } : undefined;
  if (range && !(isDay(from) && isDay(to) && from <= to && to <= today())) return fail(res, 400, 'Pick the dates again. The last day can be today.');
  if (range && Date.parse(to) - Date.parse(from) >= 92 * 86400000) return fail(res, 400, 'Pick at most 92 days (3 months) for one email.');
  const r = await Restaurant.findById(req.restaurantId);
  res.json({ success: true, ...(await onePress(r._id, reportKey(r, range || lastWeek()), () => sendWeek(r, new Date(), range))) });
}

// POST /api/reports/ca { month: '2026-12' } — admin: that month's raw data for the CA, to the owner now.
async function sendMyMonth(req, res) {
  const { month } = req.body || {};
  if (typeof month !== 'string' || !isDay(`${month}-01`) || `${month}-01` > today()) return fail(res, 400, 'Pick the month again');
  const r = await Restaurant.findById(req.restaurantId);
  res.json({ success: true, ...(await onePress(r._id, `ca ${month} ${ownerMail(r)}`, () => sendMonth(r, month))) });
}

// GET /api/reports/daily-summary/cron?key=… — called once a night by a free timer
// (cron-job.org). Emails the owner of every open restaurant. Needs CRON_SECRET.
async function cronDailySummary(req, res) {
  const secret = process.env.CRON_SECRET;
  const key = String(req.query.key || '');
  if (!secret) return fail(res, 503, 'CRON_SECRET is not set');
  const a = Buffer.from(key);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return fail(res, 403, 'Wrong key');

  const results = [];
  for (const r of await Restaurant.find()) {
    if (r.blockReason()) continue;
    const out = await sendToday(r);
    results.push({ restaurant: r.name, sent: out.sent, reason: out.reason });
  }
  res.json({ success: true, results });
}

module.exports = { setFixedCosts, getSalesNeeded, cashFields, isDay, getExpenses, addExpense, changeExpense, deleteExpense, getCashChecks, saveCashCheck, getActivity, sendMySummary, cronDailySummary, getWeekly, setWeekly, sendMyWeek, sendMyMonth };
