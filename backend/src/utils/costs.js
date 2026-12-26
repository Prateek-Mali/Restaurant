const Expense = require('../models/Expense');
const StockLog = require('../models/StockLog');
const User = require('../models/User');
const { salaryByDay } = require('./salary');
const { dayOfDate, zoneOf } = require('./businessDay');

// Everything that is taken off the profit besides GST and raw material, day by day. The only place that works it out:
// the Reports page (GET /reports/expenses), the emails and the Excel file all read it from here.
const FIXED = { rent: 'Rent', electricity: 'Electricity', other: 'Other monthly costs' }; // fixedCosts on a restaurant, ₹ a month
const daysOfMonth = (day) => new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7), 0)).getUTCDate();
const plus = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);

// Food thrown away, and stock a count found missing. A count that is corrected later gives back what it said was missing, so nothing counts twice.
// Raw material of sold dishes is not in it: cooking takes that out of the stock before anybody counts.
function wastedByDay(logs, endsAt) {
  const days = {};
  const missing = {}; // ingredient → its lines that are still missing
  const add = (day, money) => { days[day] = (days[day] || 0) + money; };
  for (const l of logs) {
    const day = dayOfDate(l.createdAt, endsAt);
    const cost = l.cost || 0;
    if (l.type === 'waste') { add(day, l.qty * cost); continue; }
    const mine = (missing[String(l.ingredient)] ||= []);
    if (l.qty < 0) { mine.push({ day, left: -l.qty, cost }); add(day, -l.qty * cost); continue; }
    for (let found = l.qty; found > 0 && mine.length;) {
      const last = mine[mine.length - 1];
      const back = Math.min(found, last.left);
      add(last.day, -back * last.cost);
      last.left -= back;
      found -= back;
      if (last.left <= 0) mine.pop();
    }
  }
  return days;
}

// { expenses, perDay: { day: { salary, fixed, spent, wasted } }, salary, fixed: { Rent: ₹… }, wasted, missing: ['rent'…] } for the days from..to.
async function costsOf(restaurant, from, to) {
  const its = { restaurant: restaurant._id };
  const endsAt = restaurant.dayEndsAt || 0;
  const at = (day) => new Date(`${day}T00:00:00${zoneOf(endsAt)}`);
  const [inMonths, salaries, logs, staff] = await Promise.all([
    Expense.find({ ...its, day: { $gte: `${from.slice(0, 7)}-01`, $lte: `${to.slice(0, 7)}-31` } }).sort({ day: -1, createdAt: -1 }).lean(),
    salaryByDay(restaurant._id, from, to),
    StockLog.find({ ...its, type: { $in: ['waste', 'count'] }, createdAt: { $gte: at(from), $lt: at(plus(to, 1)) } }).sort({ createdAt: 1 }).lean(),
    User.exists({ ...its, role: { $ne: 'admin' }, active: { $ne: false } }),
  ]);
  const expenses = inMonths.filter((e) => e.day >= from && e.day <= to);
  const wasted = wastedByDay(logs, endsAt);
  const entered = {}; // rent or electricity typed in Expenses in a month: only what is left of the monthly amount is spread, so it never counts twice
  for (const e of inMonths) entered[e.day.slice(0, 7) + e.kind] = (entered[e.day.slice(0, 7) + e.kind] || 0) + e.amount;

  const perDay = {};
  const fixed = {};
  const row = (day) => (perDay[day] ||= { salary: 0, fixed: 0, spent: 0, wasted: 0 });
  for (const [day, salary] of Object.entries(salaries)) { // every day up to today
    row(day).salary = salary;
    for (const [key, name] of Object.entries(FIXED)) {
      const share = Math.max(0, (restaurant.fixedCosts?.[key] || 0) - (entered[day.slice(0, 7) + name] || 0)) / daysOfMonth(day);
      if (!share) continue;
      perDay[day].fixed += share;
      fixed[name] = (fixed[name] || 0) + share;
    }
  }
  for (const e of expenses) row(e.day).spent += e.amount;
  for (const [day, money] of Object.entries(wasted)) row(day).wasted = money;
  const sum = (key) => Object.values(perDay).reduce((s, d) => s + d[key], 0);
  const has = (kind) => fixed[kind] || expenses.some((e) => e.kind === kind);
  return {
    expenses, perDay, fixed, salary: sum('salary'), wasted: sum('wasted'),
    // 0 as the monthly amount means: this restaurant has no such cost.
    missing: [!has('Rent') && restaurant.fixedCosts?.rent !== 0 && 'rent', !sum('salary') && !has('Salary') && staff && 'salary', !has('Electricity') && restaurant.fixedCosts?.electricity !== 0 && 'electricity'].filter(Boolean),
  };
}

// A cost nobody told us, or sold dishes without a recipe: the real count, never "dish costs".
const noRecipe = (n) => (n === 1 ? '1 dish has no recipe' : `${n} dishes have no recipe`);
const notAdded = (m) => (m.endsWith('no recipe') ? m : `${m} not added`);
// The name of the profit number, the same on the Reports page (hooks/useExpenses.js), change both together.
const profitName = (missing, loss) => `${loss ? 'Loss' : 'Profit'} ${missing.length ? `so far, ${notAdded(missing[0])}` : 'after expenses'}`;

module.exports = { FIXED, costsOf, daysOfMonth, plus, profitName, noRecipe };
