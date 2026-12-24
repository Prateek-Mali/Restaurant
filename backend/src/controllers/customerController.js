const Bill = require('../models/Bill');
const Restaurant = require('../models/Restaurant');
const { logAction } = require('../utils/activity');
const { dayOfDate, zoneOf } = require('../utils/businessDay');
const { fail } = require('../utils/fail');
const { isMobile, tenDigits } = require('../utils/mobile');

// A customer is a mobile number on paid bills; nothing else is saved. A visit is a day with a paid bill,
// so a split bill counts once. Cancelled bills do not count.
const MOST = 2000;
const settings = (id) => Restaurant.findById(id).select('dayEndsAt reward');
const rewardOf = (r) => (r.reward?.every ? { every: r.reward.every, amount: r.reward.amount } : null);

function visitsOf(match, endsAt) {
  return Bill.aggregate([
    { $match: { ...match, cancelled: null } },
    { $group: { _id: '$guestPhone', days: { $addToSet: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt', timezone: zoneOf(endsAt) } } }, spent: { $sum: '$payable' }, last: { $max: '$paidAt' }, came: { $max: '$orderedAt' } } },
    { $sort: { last: -1 } },
    { $limit: MOST + 1 },
  ]);
}

// GET /api/customers — admin. Who came last is first.
async function listCustomers(req, res) {
  const restaurant = await settings(req.restaurantId);
  const rows = await visitsOf({ restaurant: req.restaurantId, guestPhone: { $type: 'string' } }, restaurant.dayEndsAt);
  res.json({
    success: true,
    customers: rows.slice(0, MOST).map((c) => ({ phone: c._id, visits: c.days.length, spent: Math.round(c.spent * 100) / 100, last: c.last, came: c.came })), // came: the first order of the last visit
    more: rows.length > MOST,
    reward: rewardOf(restaurant),
  });
}

// POST /api/customers/visits { phone } — whoever settles bills. POST, so the number stays out of the server's address log.
// visit: which visit today is. reward: rupees off, only on the first bill of the day.
async function customerVisits(req, res) {
  const phone = tenDigits(req.body?.phone);
  if (!isMobile(phone)) return fail(res, 400, 'Enter a 10-digit mobile number');
  const restaurant = await settings(req.restaurantId);
  const [found] = await visitsOf({ restaurant: req.restaurantId, guestPhone: phone }, restaurant.dayEndsAt);
  const days = found?.days || [];
  const paidToday = days.includes(dayOfDate(new Date(), restaurant.dayEndsAt));
  const visit = paidToday ? days.length : days.length + 1;
  const reward = rewardOf(restaurant);
  res.json({ success: true, visit, paidToday, reward: reward && !paidToday && visit % reward.every === 0 ? reward.amount : 0 });
}

// PUT /api/customers/reward { every, amount } or { every: 0 } to switch it off — admin.
async function setReward(req, res) {
  const { every, amount } = req.body || {};
  const off = every === 0;
  if (!off && !(Number.isInteger(every) && every >= 2 && every <= 50)) return fail(res, 400, 'Visits must be a number from 2 to 50');
  if (!off && !(Number.isInteger(amount) && amount >= 1 && amount <= 10000)) return fail(res, 400, 'The reward must be ₹1 to ₹10,000, without paise');
  await Restaurant.updateOne({ _id: req.restaurantId }, off ? { $unset: { reward: 1 } } : { reward: { every, amount } });
  await logAction(req, 'reward.set', off ? 'Visit reward switched off' : `₹${amount} off on every visit number ${every}`);
  res.json({ success: true, reward: off ? null : { every, amount } });
}

module.exports = { listCustomers, customerVisits, setReward };
