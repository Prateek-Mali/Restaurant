const Restaurant = require('../models/Restaurant');

// Sends an email that goes out by itself, once for each period (a day, a week, a month…). field on the restaurant holds the last one.
// It is noted before sending, so a restart or a second server never sends it twice; if it fails the note is taken back and the next round tries again.
async function sendOnce(r, field, period, send, also = {}) {
  if (r[field] === period) return;
  if (!(await Restaurant.findOneAndUpdate({ _id: r._id, ...also, [field]: { $ne: period } }, { [field]: period }))) return;
  const out = await send().catch((e) => ({ sent: false, reason: e.message }));
  if (out.sent) return;
  console.error('Email failed:', r.name, field, period, out.reason);
  await Restaurant.updateOne({ _id: r._id, [field]: period }, r[field] ? { [field]: r[field] } : { $unset: { [field]: 1 } });
}

module.exports = { sendOnce };
