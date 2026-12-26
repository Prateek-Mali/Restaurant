const crypto = require('crypto');
const ActivityLog = require('../models/ActivityLog');
const CashCheck = require('../models/CashCheck');
const DayClose = require('../models/DayClose');
const Expense = require('../models/Expense');
const { logAction } = require('../utils/activity');
const Restaurant = require('../models/Restaurant');
const { mailReady, ownerMail, NO_OWNER } = require('../utils/dailySummary');
const { PARTS, partsOf, sendWeek } = require('../utils/weeklyReport');
const { sendMonth } = require('../utils/caReport');
const { salaryByDay } = require('../utils/salary');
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

// GET /api/reports/expenses?from&to — admin: newest first. salary: what the salaries of the Staff page come to in these days.
async function getExpenses(req, res) {
  const { from, to } = req.query;
  if (!isDay(from) || !isDay(to)) return fail(res, 400, 'Pick the dates');
  const expenses = await Expense.find({ restaurant: req.restaurantId, day: { $gte: from, $lte: to } }).sort({ day: -1, createdAt: -1 });
  const salary = Object.values(await salaryByDay(req.restaurantId, from, to)).reduce((s, n) => s + n, 0);
  res.json({ success: true, expenses, kinds: Expense.KINDS, salary: Math.round(salary * 100) / 100 });
}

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
function sendToday(restaurant) {
  const day = new Date(Date.now() + (5.5 - (restaurant.dayEndsAt || 0)) * 3600 * 1000).toISOString().slice(0, 10);
  return sendWeek(restaurant, new Date(), { from: day, to: day });
}

// POST /api/reports/daily-summary — admin: email today's summary to the owner now.
async function sendMySummary(req, res) {
  res.json({ success: true, ...(await sendToday(await Restaurant.findById(req.restaurantId))) });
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
  res.json({ success: true, ...(await sendWeek(await Restaurant.findById(req.restaurantId), new Date(), range)) });
}

// POST /api/reports/ca { month: '2026-12' } — admin: that month's raw data for the CA, to the owner now.
async function sendMyMonth(req, res) {
  const { month } = req.body || {};
  if (typeof month !== 'string' || !isDay(`${month}-01`) || `${month}-01` > today()) return fail(res, 400, 'Pick the month again');
  res.json({ success: true, ...(await sendMonth(await Restaurant.findById(req.restaurantId), month)) });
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

module.exports = { cashFields, isDay, getExpenses, addExpense, changeExpense, deleteExpense, getCashChecks, saveCashCheck, getActivity, sendMySummary, cronDailySummary, getWeekly, setWeekly, sendMyWeek, sendMyMonth };
