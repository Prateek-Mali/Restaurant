const crypto = require('crypto');
const ActivityLog = require('../models/ActivityLog');
const CashCheck = require('../models/CashCheck');
const DayClose = require('../models/DayClose');
const Expense = require('../models/Expense');
const { logAction } = require('../utils/activity');
const Restaurant = require('../models/Restaurant');
const User = require('../models/User');
const { buildDailySummary, summaryHtml, sendMail, rupees } = require('../utils/dailySummary');
const { sendWeek } = require('../utils/weeklyReport');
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

// GET /api/reports/expenses?from&to — admin: newest first.
async function getExpenses(req, res) {
  const { from, to } = req.query;
  if (!isDay(from) || !isDay(to)) return fail(res, 400, 'Pick the dates');
  const expenses = await Expense.find({ restaurant: req.restaurantId, day: { $gte: from, $lte: to } }).sort({ day: -1, createdAt: -1 });
  res.json({ success: true, expenses, kinds: Expense.KINDS });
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

async function sendFor(restaurant, emails) {
  const summary = await buildDailySummary(restaurant._id);
  if (!emails.length) return { restaurant: restaurant.name, summary, sent: false, reason: 'No admin email' };
  const result = await sendMail(emails, `${restaurant.name}: ${summary.date} sales ${rupees(summary.sales)}`, summaryHtml(restaurant.name, summary));
  return { restaurant: restaurant.name, summary, ...result };
}

// POST /api/reports/daily-summary — admin: email today's summary to me now (to test the setup).
async function sendMySummary(req, res) {
  const restaurant = await Restaurant.findById(req.restaurantId);
  res.json({ success: true, ...(await sendFor(restaurant, [req.user.email])) });
}

// GET / PUT /api/reports/weekly { on } or { to } — admin: the switch of the Sunday email, and who gets it ('' = the admin logins). POST: last week now.
async function getWeekly(req, res) {
  const r = await Restaurant.findById(req.restaurantId).select('weeklyEmail weeklyTo');
  res.json({ success: true, on: r?.weeklyEmail === true, to: r?.weeklyTo || '' });
}
async function setWeekly(req, res) {
  if (typeof req.body?.to === 'string') {
    const r = await Restaurant.findById(req.restaurantId);
    r.weeklyTo = req.body.to.trim() || undefined;
    if (r.validateSync('weeklyTo')) return fail(res, 400, 'This email looks wrong. Check it and save again.');
    await r.save({ validateModifiedOnly: true });
    await logAction(req, 'report.weekly', `Weekly report goes to ${r.weeklyTo || 'the admin logins'}`);
    return res.json({ success: true, to: r.weeklyTo || '' });
  }
  const on = req.body?.on === true;
  if (on && !(process.env.BREVO_API_KEY && process.env.MAIL_FROM)) return fail(res, 409, 'Email is not set up on the server yet, so nothing could be sent. Ask support to set it up.');
  await Restaurant.updateOne({ _id: req.restaurantId }, { weeklyEmail: on });
  await logAction(req, 'report.weekly', `Weekly report by email turned ${on ? 'ON' : 'OFF'}`);
  res.json({ success: true, on });
}
async function sendMyWeek(req, res) {
  res.json({ success: true, ...(await sendWeek(await Restaurant.findById(req.restaurantId), [req.user.email])) });
}

// GET /api/reports/daily-summary/cron?key=… — called once a night by a free timer
// (cron-job.org). Emails every open restaurant's admins. Needs CRON_SECRET.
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
    const admins = await User.find({ $or: [{ restaurant: r._id }, { outlets: r._id }], role: 'admin', active: { $ne: false } }).select('email');
    const out = await sendFor(r, admins.map((u) => u.email));
    results.push({ restaurant: out.restaurant, sent: out.sent, reason: out.reason });
  }
  res.json({ success: true, results });
}

module.exports = { cashFields, isDay, getExpenses, addExpense, changeExpense, deleteExpense, getCashChecks, saveCashCheck, getActivity, sendMySummary, cronDailySummary, getWeekly, setWeekly, sendMyWeek };
