const User = require('../models/User');

// Salary is set per month on the Staff page and spread over the days, so a report of one week has one week of it.
// ponytail: today's staff and salaries also for old dates, as raw material uses today's prices; keep a history if owners need it.
const DAY = 86400000;
const today = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10); // India time

// { 'YYYY-MM-DD': ₹ } for each day from..to that is not in the future. Logins switched off are not counted.
async function salaryByDay(restaurantId, from, to) {
  const staff = await User.find({ restaurant: restaurantId, active: { $ne: false }, salary: { $gt: 0 } }).select('+salary').lean();
  const month = staff.reduce((s, u) => s + u.salary, 0);
  const days = {};
  const last = to < today() ? to : today();
  for (let t = Date.parse(from); t <= Date.parse(last); t += DAY) {
    const d = new Date(t);
    days[d.toISOString().slice(0, 10)] = month / new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  }
  return days;
}

module.exports = { salaryByDay };
