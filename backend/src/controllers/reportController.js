const crypto = require('crypto');
const ActivityLog = require('../models/ActivityLog');
const Restaurant = require('../models/Restaurant');
const User = require('../models/User');
const { buildDailySummary, summaryHtml, sendMail, rupees } = require('../utils/dailySummary');

// GET /api/reports/activity?limit — admin: newest staff actions first.
async function getActivity(req, res) {
  const limit = Math.min(Number(req.query.limit) || 300, 1000);
  const logs = await ActivityLog.find({ restaurant: req.restaurantId }).sort({ createdAt: -1 }).limit(limit);
  res.json({ success: true, logs });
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

module.exports = { getActivity, sendMySummary, cronDailySummary };
