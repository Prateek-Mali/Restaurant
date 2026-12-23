const crypto = require('crypto');
const ActivityLog = require('../models/ActivityLog');
const CashCheck = require('../models/CashCheck');
const { logAction } = require('../utils/activity');
const Restaurant = require('../models/Restaurant');
const User = require('../models/User');
const { buildDailySummary, summaryHtml, sendMail, rupees } = require('../utils/dailySummary');

// GET /api/reports/activity?limit — admin: newest staff actions first.
async function getActivity(req, res) {
  const limit = Math.min(Number(req.query.limit) || 300, 1000);
  const logs = await ActivityLog.find({ restaurant: req.restaurantId }).sort({ createdAt: -1 }).limit(limit);
  res.json({ success: true, logs });
}

const isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

// GET /api/reports/cash?from&to — admin: the saved day-end cash checks, newest first.
async function getCashChecks(req, res) {
  const { from, to } = req.query;
  if (!isDay(from) || !isDay(to)) return res.status(400).json({ success: false, message: 'Pick the dates' });
  const checks = await CashCheck.find({ restaurant: req.restaurantId, day: { $gte: from, $lte: to } }).sort({ day: -1 });
  res.json({ success: true, checks });
}

// PUT /api/reports/cash/:day { opening, paidOut, counted, note } — admin: save or correct one day.
async function saveCashCheck(req, res) {
  const { day } = req.params;
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  if (!isDay(day) || day > today) return res.status(400).json({ success: false, message: 'Pick today or an earlier day' });
  const { opening, paidOut, counted } = req.body;
  if (![opening, paidOut, counted].every((n) => typeof n === 'number' && n >= 0 && n <= 1e7)) return res.status(400).json({ success: false, message: 'Enter the cash amounts, 0 or more' });
  const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 200) : '';
  const before = await CashCheck.findOneAndUpdate({ restaurant: req.restaurantId, day }, { opening, paidOut, counted, note, by: req.user.name }, { upsert: true, runValidators: true });
  const text = (c) => `opening ₹${c.opening}, paid out ₹${c.paidOut}, counted ₹${c.counted}`;
  await logAction(req, 'cash.check', `${day}: ${text({ opening, paidOut, counted })}${before ? ` (before: ${text(before)})` : ''}`);
  res.json({ success: true, check: await CashCheck.findOne({ restaurant: req.restaurantId, day }) });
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

// GET /api/reports/daily-summary/cron?key=… — called once a night by a free timer
// (cron-job.org). Emails every open restaurant's admins. Needs CRON_SECRET.
async function cronDailySummary(req, res) {
  const secret = process.env.CRON_SECRET;
  const key = String(req.query.key || '');
  if (!secret) return res.status(503).json({ success: false, message: 'CRON_SECRET is not set' });
  const a = Buffer.from(key);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(403).json({ success: false, message: 'Wrong key' });

  const results = [];
  for (const r of await Restaurant.find()) {
    if (r.blockReason()) continue;
    const admins = await User.find({ $or: [{ restaurant: r._id }, { outlets: r._id }], role: 'admin', active: { $ne: false } }).select('email');
    const out = await sendFor(r, admins.map((u) => u.email));
    results.push({ restaurant: out.restaurant, sent: out.sent, reason: out.reason });
  }
  res.json({ success: true, results });
}

module.exports = { getCashChecks, saveCashCheck, getActivity, sendMySummary, cronDailySummary };
