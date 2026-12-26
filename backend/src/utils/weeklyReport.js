const Order = require('../models/Order');
const MenuItem = require('../models/MenuItem');
const Ingredient = require('../models/Ingredient');
const Expense = require('../models/Expense');
const Restaurant = require('../models/Restaurant');
const { soldIn } = require('./dateFilter');
const { dayOfDate, zoneOf } = require('./businessDay');
const { gstOf, paidByText, round } = require('./bills');
const { sendMail, mailReady, ownerMail, NO_OWNER, rupees } = require('./dailySummary');
const { makeXlsx } = require('./xlsx');
const { lastMonth, monthName, noGstin, caFile } = require('./caReport');
const { salaryByDay } = require('./salary');
const { inKitchen } = require('./shelfLife');
const { sendDuePlans } = require('./planMail');
const { sendOnce } = require('./sendOnce');

// What the admin can leave out of the email and its Excel file. Total earned is always in it.
const PARTS = ['profit', 'orders', 'pay', 'days', 'dishes', 'quiet', 'busy', 'expenses', 'bills', 'stock'];
const partsOf = (restaurant) => restaurant.reportParts ?? PARTS;

// The same report also goes out for any dates the admin picks on the Reports page (range in sendWeek).
// Every Sunday morning: last week (Sunday to Saturday, full days) by email, with its profit or loss and an Excel file.
// Profit is worked out as on the Reports page: sales without GST − raw material (recipes, today's prices) − staff salary (utils/salary.js) − expenses.
const DAY = 86400000;
const plus = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const nice = (day, more) => new Date(day).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', ...more });
const weekText = ({ from, to }) => (from === to ? nice(to, { year: 'numeric' }) : `${nice(from, from.slice(0, 4) === to.slice(0, 4) ? {} : { year: 'numeric' })} to ${nice(to, { year: 'numeric' })}`);
const daysIn = ({ from, to }) => (Date.parse(to) - Date.parse(from)) / DAY + 1;

// The last full week, India time.
function lastWeek(now = new Date()) {
  const today = dayOfDate(now);
  const sunday = plus(today, -new Date(today).getUTCDay());
  return { from: plus(sunday, -7), to: plus(sunday, -1) };
}
// Sunday from 8 in the morning, and Monday in case the server was down.
function isTime(now = new Date()) {
  const india = new Date(now.getTime() + 5.5 * 3600 * 1000);
  return india.getUTCDay() === 1 || (india.getUTCDay() === 0 && india.getUTCHours() >= 8);
}

// Works for any number of days.
async function buildWeek(restaurant, { from, to }) {
  const endsAt = restaurant.dayEndsAt || 0;
  const at = (day) => new Date(`${day}T00:00:00${zoneOf(endsAt)}`);
  const [all, ingredients, expenses, salaries, menu] = await Promise.all([
    Order.find({ restaurant: restaurant._id, ...soldIn({ $gte: at(from), $lt: at(plus(to, 1)) }) }).sort({ paidAt: 1, createdAt: 1 }).populate('table', 'tableNumber').lean(),
    Ingredient.find({ restaurant: restaurant._id }).select('name unit stock alertAt cost useBy batches').lean().then((list) => list.map((i) => ({ ...i, useBy: inKitchen(i).soonest }))),
    Expense.find({ restaurant: restaurant._id, day: { $gte: from, $lte: to } }).sort({ day: 1 }).lean(),
    salaryByDay(restaurant._id, from, to),
    MenuItem.find({ restaurant: restaurant._id }).select('name recipe isAvailable').sort({ name: 1 }).lean(),
  ]);
  const orders = all.filter((o) => o.status === 'paid');
  const cancelled = all.filter((o) => o.status === 'cancelled');
  const unpaid = all.filter((o) => !['paid', 'cancelled'].includes(o.status));
  const total = (list) => round(list.reduce((s, o) => s + o.totalAmount - (o.discount || 0), 0));
  const price = Object.fromEntries(ingredients.map((i) => [String(i._id), i.cost || 0]));
  const recipe = Object.fromEntries(menu.map((m) => [String(m._id), m.recipe || []]));
  const ordered = new Set();
  const used = {}; // ingredient → how much of it these orders took
  // Half plate = half the recipe. A combo costs what the dishes inside it cost.
  const costOf = (line) => {
    let cost = 0;
    for (const d of [{ ...line, qty: 1 }, ...(line.parts || [])]) {
      ordered.add(String(d.menuItem));
      for (const x of recipe[String(d.menuItem)] || []) {
        const qty = line.quantity * (d.portion ?? 1) * d.qty * x.qty;
        used[String(x.ingredient)] = (used[String(x.ingredient)] || 0) + qty;
        cost += qty * (price[String(x.ingredient)] || 0);
      }
    }
    return cost;
  };

  const days = Object.fromEntries(Array.from({ length: daysIn({ from, to }) }, (_, i) => [plus(from, i), { orders: 0, sales: 0, gst: 0, raw: 0, salary: salaries[plus(from, i)] || 0, expenses: 0 }]));
  const dishes = {};
  const bills = {}; // bill number (or the order, when it has none) → one row
  for (const o of orders) {
    const day = dayOfDate(o.paidAt || o.createdAt, endsAt);
    const paid = o.totalAmount - (o.discount || 0);
    days[day].orders += 1;
    days[day].sales += paid;
    const bill = (bills[o.billNo || o._id] ||= { day, at: o.paidAt || o.createdAt, came: o.createdAt, away: Boolean(o.token), billNo: o.billNo, table: o.table?.tableNumber, paidBy: paidByText(o), items: [], total: 0, discount: 0, paid: 0, rate: o.gstPercent ?? 5 });
    if (o.createdAt < bill.came) bill.came = o.createdAt;
    bill.total += o.totalAmount;
    bill.discount += o.discount || 0;
    bill.paid += paid;
    for (const i of o.items) {
      const raw = costOf(i);
      const dish = (dishes[i.name] ||= { qty: 0, sales: 0, raw: 0 });
      dish.qty += i.quantity;
      dish.sales += i.price * i.quantity;
      dish.raw += raw;
      days[day].raw += raw;
      bill.items.push(`${i.quantity} x ${i.name}`);
    }
  }
  // GST is rounded on each bill, as it is printed.
  for (const b of Object.values(bills)) { b.gst = 2 * gstOf(b.paid, b.rate).cgst; days[b.day].gst += b.gst; }
  for (const e of expenses) days[e.day].expenses += e.amount;
  const sum = (key) => round(Object.values(days).reduce((s, d) => s + d[key], 0));
  for (const d of Object.values(days)) d.profit = d.sales - d.gst - d.raw - d.salary - d.expenses;
  const pay = {}; // cash, upi… → ₹
  for (const o of orders) for (const p of o.payMode === 'mixed' ? o.payments || [] : [{ mode: o.payMode || 'not recorded', amount: o.totalAmount - (o.discount || 0) }]) pay[p.mode] = (pay[p.mode] || 0) + p.amount;
  const byKind = {};
  for (const e of expenses) byKind[e.kind] = (byKind[e.kind] || 0) + e.amount;
  // One bill = one visit, at the time of its first order.
  const hours = {};
  const tables = {};
  for (const b of Object.values(bills)) {
    const hour = new Date(b.came.getTime() + 5.5 * 3600 * 1000).getUTCHours();
    hours[hour] = (hours[hour] || 0) + 1;
    if (b.away || b.table == null) continue;
    const t = (tables[b.table] ||= { visits: 0, sales: 0 });
    t.visits += 1;
    t.sales += b.paid;
  }
  // Stock is as it is now, not on those days.
  const text = (n) => String(Number(Number(n || 0).toFixed(n >= 10 ? 0 : 2)));
  const today = dayOfDate(new Date());
  const noCost = Object.values(dishes).filter((d) => !d.raw);
  return {
    from, to, days, hours: Object.entries(hours).sort((a, b) => b[1] - a[1]), tables: Object.entries(tables).sort((a, b) => b[1].visits - a[1].visits || b[1].sales - a[1].sales),
    quiet: menu.filter((m) => m.isAvailable !== false && !ordered.has(String(m._id))).map((m) => m.name),
    pay: Object.entries(pay).sort((a, b) => b[1] - a[1]), expenses, bills: Object.values(bills),
    byKind: Object.entries(byKind).sort((a, b) => b[1] - a[1]),
    dishes: Object.entries(dishes).sort((a, b) => b[1].qty - a[1].qty || b[1].sales - a[1].sales),
    noCost: { dishes: noCost.length, sales: noCost.reduce((s, d) => s + d.sales, 0) },
    discounts: round(orders.reduce((s, o) => s + (o.discount || 0), 0)), cancelled: { count: cancelled.length, amount: total(cancelled) }, unpaid: total(unpaid),
    lowStock: ingredients.filter((i) => i.alertAt > 0 && i.stock <= i.alertAt).map((i) => `${i.name} (${round(i.stock)} ${i.unit})`),
    expiring: ingredients.filter((i) => i.useBy && i.stock > 0 && i.useBy <= plus(today, 7)).sort((a, b) => (a.useBy < b.useBy ? -1 : 1)).map((i) => `${i.name} (${round(i.stock)} ${i.unit}): ${i.useBy < today ? `do not use, it expired ${nice(i.useBy)}` : `use before ${nice(i.useBy)}`}`),
    // If the next days sell as much as these did. Under a week says too little.
    buy: daysIn({ from, to }) < 7 ? [] : ingredients.filter((i) => used[i._id] > Math.max(0, i.stock)).map((i) => `${i.name}: buy about ${text(used[i._id] - Math.max(0, i.stock))} ${i.unit} (${text(used[i._id])} ${i.unit} used, ${text(i.stock)} ${i.unit} left)`),
    orders: orders.length, average: orders.length ? round(sum('sales') / orders.length) : 0, sales: sum('sales'), gst: sum('gst'), raw: sum('raw'), salary: sum('salary'), spent: sum('expenses'), profit: sum('profit'),
  };
}

const result = (w) => (w.profit < 0 ? `LOSS of ${rupees(-w.profit)}` : `PROFIT of ${rupees(w.profit)}`);
// What the profit does not know. Said in the email and the file, or a missing recipe looks like money earned.
const warnings = (w) => [
  w.noCost.dishes && `${w.noCost.dishes} sold ${w.noCost.dishes === 1 ? 'dish has' : 'dishes have'} no recipe cost (${rupees(w.noCost.sales)} of sales), so the cost of ingredients is not taken off for ${w.noCost.dishes === 1 ? 'it' : 'them'}. The real profit is lower.`,
  !w.expenses.length && `No expenses were added for these days, so rent, ${w.salary ? '' : 'salary, '}gas and electricity are not taken off.`,
  w.expenses.length && !w.salary && !w.expenses.some((e) => e.kind === 'Salary') && 'No salary is taken off. Add it for each person on the Staff page.',
  w.salary && w.expenses.some((e) => e.kind === 'Salary') && 'Salary is on the Staff page and also in Expenses. If it is the same money, it is taken off twice: delete it in Expenses.',
  w.expenses.some((e) => ['Rent', 'Salary'].includes(e.kind)) && 'Rent and salary count fully on the day you added them, so a short report with them can look bad.',
].filter(Boolean);
const lines = (w) => [['Total earned (with GST, after discounts)', w.sales], ['GST', -w.gst], ['Raw material (from recipes)', -w.raw], ...(w.salary ? [['Staff salary', -w.salary]] : []), ...w.byKind.map(([k, v]) => [k, -v])];

// The other numbers an owner looks at: [name, value, true when it is a count].
const usual = (w) => [['Orders', w.orders, true], ['Average order', w.average], ['Discounts given', w.discounts], ['Cancelled orders', w.cancelled.count, true], ['Cancelled amount', w.cancelled.amount], ['Not paid yet', w.unpaid]];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const minus = (n) => (n < 0 ? `−${rupees(-n)}` : rupees(n));

const hourText = (h) => { const at = (x) => `${x % 12 || 12} ${x % 24 < 12 ? 'am' : 'pm'}`; return `${at(+h)} to ${at(+h + 1)}`; };
const visits = (n) => `${n} ${n === 1 ? 'visit' : 'visits'}`;
const TITLE = { week: 'last week', month: 'last month', dates: 'report' };

// kind: the Sunday email (week), the one on the 1st (month), or the dates the admin picked.
function weekHtml(name, w, before, kind = 'week', parts = PARTS, more = '') {
  const has = (part) => parts.includes(part);
  const inFile = [['days', 'day'], ['dishes', 'dish'], ['expenses', 'expense'], ['bills', 'bill']].filter(([part]) => has(part)).map(([, word]) => word);
  const count = daysIn(w);
  const was = kind !== 'dates' ? `The ${kind} before` : count === 1 ? 'The day before' : `The ${count} days before`;
  const colour = w.profit < 0 ? '#A3341F' : '#1E6B41';
  const row = (k, v, style = '') => `<tr><td style="padding:6px 16px 6px 0;${style}">${esc(k)}</td><td style="padding:6px 0;text-align:right;white-space:nowrap;${style}">${esc(v)}</td></tr>`;
  const list = (title, all, most = 15) => (all.length ? `<h3 style="margin:20px 0 4px">${title}</h3>${all.slice(0, most).map(esc).join('<br>')}${all.length > most ? `<br>and ${all.length - most} more` : ''}` : '');
  const notes = has('profit') ? warnings(w) : [];
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.45;color:#1B1A17;max-width:520px">
<h2 style="margin:0">${esc(name)}: ${TITLE[kind]}</h2><div style="color:#66625A">${esc(weekText(w))}</div>
<p style="font-size:24px;font-weight:bold;margin:18px 0 0">Total earned ${esc(rupees(w.sales))}</p>
${has('profit') ? `<p style="font-size:24px;font-weight:bold;color:${colour};margin:2px 0">${esc(result(w))}</p>` : ''}
<div style="color:#66625A">${was}: ${before.orders || before.expenses.length ? `${esc(rupees(before.sales))} earned${has('profit') ? `, ${esc(result(before).toLowerCase())}` : ''}` : 'no sales'}</div>
${has('profit') ? `<table style="border-collapse:collapse;width:100%;margin-top:14px">${lines(w).map(([k, v]) => row(k, minus(v))).join('')}${row(w.profit < 0 ? 'Loss' : 'Profit', rupees(Math.abs(w.profit)), `font-weight:bold;border-top:1px solid #C9C4B8;color:${colour};`)}</table>` : ''}
${notes.length ? `<div style="background:#FFF6E3;padding:10px 14px;margin-top:14px">${notes.map((n) => `<div style="margin:4px 0">${esc(n)}</div>`).join('')}</div>` : ''}
${has('orders') ? `<table style="border-collapse:collapse;width:100%;margin-top:20px">${usual(w).map(([k, v, many]) => row(k, many ? String(v) : rupees(v))).join('')}</table>` : ''}
${has('pay') && w.pay.length ? `<h3 style="margin:20px 0 4px">Paid by</h3><table style="border-collapse:collapse;width:100%">${w.pay.map(([k, v]) => row(k.toUpperCase(), rupees(v))).join('')}</table>` : ''}
${!has('days') || count > 14 || count === 1 ? '' : `<h3 style="margin:20px 0 4px">Day by day</h3>
<table style="border-collapse:collapse;width:100%">${row('Day', 'Sales', 'color:#66625A;')}${Object.entries(w.days).map(([d, v]) => row(`${nice(d, { weekday: 'short' })}, ${v.orders} ${v.orders === 1 ? 'order' : 'orders'}`, rupees(v.sales))).join('')}</table>`}
${has('dishes') ? `<h3 style="margin:20px 0 4px">Ordered the most</h3>${w.dishes.slice(0, 5).map(([n, d]) => `${d.qty} × ${esc(n)}, ${esc(rupees(d.sales))}`).join('<br>') || 'Nothing sold'}` : ''}
${has('quiet') ? list(`Nobody ordered (${w.quiet.length})`, w.quiet, 10) : ''}
${has('busy') ? list('Busiest time', w.hours.slice(0, 3).map(([h, n]) => `${hourText(h)}: ${visits(n)}`)) + list('Busiest tables', w.tables.slice(0, 3).map(([t, v]) => `Table ${t}: ${visits(v.visits)}, ${rupees(v.sales)}`)) : ''}
${has('stock') ? list('Low stock now', w.lowStock) + list('Use soon, before it expires', w.expiring) + list(`Buy for the next ${count} days`, w.buy) : ''}
${more}
<p style="color:#66625A;margin-top:20px">${inFile.length ? `Every ${inFile.join(', ').replace(/, (\w+)$/, ' and $1')} is in the Excel file.` : 'The same numbers are in the Excel file.'}${kind === 'dates' ? '' : ` To stop this email, turn off Every ${kind} in Email report on the Reports page.`}</p></div>`;
}

function weekXlsx(name, w, before, kind = 'week', parts = PARTS) {
  const has = (part) => parts.includes(part);
  const profit = has('profit');
  const total = (...cells) => Object.assign(cells, { bold: true });
  const n = (v) => ({ v, count: true });
  const time = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return makeXlsx([
    { name: profit ? 'Profit or loss' : 'Summary', widths: [44, 18, 18], rows: [
      [`${name}, ${weekText(w)}`, kind === 'dates' ? 'These dates' : `This ${kind}`, kind === 'dates' ? weekText(before) : `The ${kind} before`],
      ['Total earned (with GST, after discounts)', w.sales, before.sales],
      ...(profit ? [
        ['GST', -w.gst, -before.gst],
        ['Raw material (from recipes)', -w.raw, -before.raw],
        ['Staff salary', -w.salary, -before.salary],
        ['Expenses', -w.spent, -before.spent],
        total(w.profit < 0 ? 'LOSS' : 'PROFIT', w.profit, before.profit),
      ] : []),
      ...(has('orders') ? [[], ...usual(w).map(([k, v, many], i) => { const old = usual(before)[i][1]; return many ? [k, n(v), n(old)] : [k, v, old]; })] : []),
      ...(has('pay') ? [[], total('Paid by'), ...w.pay.map(([k, v]) => [k.toUpperCase(), v])] : []),
      ...(profit ? [[], ...warnings(w).map((t) => [t])] : []),
    ] },
    has('days') && { name: 'Day by day', widths: [18, 10, 14, 14, 14, 14, 14, 14], rows: [
      ['Day', 'Orders', 'Sales', ...(profit ? ['GST', 'Raw material', 'Staff salary', 'Expenses', 'Profit or loss'] : [])],
      ...Object.entries(w.days).map(([d, v]) => [nice(d, { weekday: 'short' }), n(v.orders), v.sales, ...(profit ? [v.gst, v.raw, v.salary, v.expenses, v.profit] : [])]),
      total('Total', n(w.orders), w.sales, ...(profit ? [w.gst, w.raw, w.salary, w.spent, w.profit] : [])),
    ] },
    has('dishes') && { name: 'Dishes', widths: [40, 10, 22, 16, 18], rows: [
      ['Dish', 'Sold', 'Sales (before discount)', ...(profit ? ['Raw material', 'Recipe cost'] : [])],
      ...w.dishes.map(([dish, d]) => [dish, n(d.qty), d.sales, ...(profit ? [d.raw, d.raw ? 'Yes' : 'Missing'] : [])]),
    ] },
    has('quiet') && { name: 'Nobody ordered', widths: [44], rows: [['Dish'], ...w.quiet.map((t) => [t])] },
    has('busy') && { name: 'Busy times', widths: [22, 12, 16], rows: [
      ['Time', 'Visits'], ...w.hours.map(([h, v]) => [hourText(h), n(v)]),
      [], total('Table', 'Visits', 'Sales'), ...w.tables.map(([t, v]) => [`Table ${t}`, n(v.visits), v.sales]),
    ] },
    has('stock') && { name: 'Stock', widths: [80], rows: [['Low stock now'], ...w.lowStock.map((t) => [t]), [], total('Use soon, before it expires'), ...w.expiring.map((t) => [t]), [], total('Buy next (if the next days sell the same)'), ...w.buy.map((t) => [t])] },
    has('expenses') && { name: 'Expenses', widths: [14, 22, 14, 40], rows: [['Day', 'What for', 'Amount', 'Note'], ...w.expenses.map((e) => [nice(e.day), e.kind, e.amount, e.note]), total('Total', '', w.spent)] },
    has('bills') && { name: 'Bills', widths: [10, 20, 10, 60, 14, 14, 14, 26], rows: [
      ['Bill no', 'Paid at', 'Table', 'Dishes', 'Total', 'Discount', 'Paid', 'Paid by'],
      ...w.bills.map((b) => [b.billNo ? n(b.billNo) : '', time(b.at), String(b.table ?? ''), b.items.join(', '), b.total, b.discount, b.paid, b.paidBy]),
    ] },
  ].filter(Boolean));
}

// Last week of one restaurant to its owner, or the days of range { from, to }. Compared with as many days just before.
async function sendWeek(restaurant, now, range) {
  const to = ownerMail(restaurant);
  if (!to) return { sent: false, reason: NO_OWNER };
  const week = range || lastWeek(now);
  const back = -daysIn(week);
  const [w, before] = await Promise.all([buildWeek(restaurant, week), buildWeek(restaurant, { from: plus(week.from, back), to: plus(week.to, back) })]);
  const parts = partsOf(restaurant);
  const sent = await sendMail([to], `${restaurant.name}: ${parts.includes('profit') ? result(w) : `Total earned ${rupees(w.sales)}`}, ${weekText(w)}`, weekHtml(restaurant.name, w, before, range ? 'dates' : 'week', parts), [{ name: range ? `report-${w.from}-to-${w.to}.xlsx` : `weekly-report-${w.to}.xlsx`, content: weekXlsx(restaurant.name, w, before, range ? 'dates' : 'week', parts).toString('base64') }]);
  return { ...sent, to };
}

// The whole of last month: the same report compared with the month before, and the raw data for the CA as a second file.
async function sendMonthly(restaurant, month, now) {
  const to = ownerMail(restaurant);
  if (!to) return { sent: false, reason: NO_OWNER };
  const whole = (m) => ({ from: `${m}-01`, to: new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10) });
  const old = plus(`${month}-01`, -1).slice(0, 7);
  const [w, before, ca] = await Promise.all([buildWeek(restaurant, whole(month)), buildWeek(restaurant, whole(old)), caFile(restaurant, month, now)]);
  const parts = partsOf(restaurant);
  const more = `<h3 style="margin:20px 0 4px">For your CA</h3>Send the file ${ca.file.name} to your CA. It has every bill, every dish sold, GST by rate, day totals and expenses.${noGstin(restaurant)}`;
  const sent = await sendMail([to], `${restaurant.name}: ${parts.includes('profit') ? result(w) : `Total earned ${rupees(w.sales)}`}, ${monthName(month)}`, weekHtml(restaurant.name, w, before, 'month', parts, more), [
    { name: `monthly-report-${month}.xlsx`, content: weekXlsx(restaurant.name, w, before, 'month', parts).toString('base64') }, ca.file,
  ]);
  return { ...sent, to };
}

// Everyone who turned an email on (the field on) and did not get this one yet (the field done).
async function sendDue(on, done, period, send, now) {
  for (const r of await Restaurant.find({ [on]: true, [done]: { $ne: period } })) {
    if (!r.blockReason(now) && ownerMail(r)) await sendOnce(r, done, period, () => send(r), { [on]: true });
  }
}
// Yesterday, every morning from 8 to noon: by then the day is over everywhere, also for a restaurant open past midnight.
async function sendDueDays(now = new Date()) {
  const hour = new Date(now.getTime() + 5.5 * 3600 * 1000).getUTCHours();
  if (hour < 8 || hour >= 12 || !mailReady()) return;
  const day = plus(dayOfDate(now), -1);
  await sendDue('dailyEmail', 'dailySent', day, (r) => sendWeek(r, now, { from: day, to: day }), now);
}
async function sendDueWeeks(now = new Date()) {
  if (isTime(now) && mailReady()) await sendDue('weeklyEmail', 'weeklySent', lastWeek(now).to, (r) => sendWeek(r, now), now);
}
// The 1st from 8 in the morning, and the next two days in case the server was down.
async function sendDueMonths(now = new Date()) {
  const india = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const day = india.getUTCDate();
  if (day > 3 || (day === 1 && india.getUTCHours() < 8) || !mailReady()) return;
  const month = lastMonth(now);
  await sendDue('monthlyEmail', 'monthlySent', month, (r) => sendMonthly(r, month, now), now);
}

// Only on Render: a server on somebody's own computer must not send emails to real owners.
function startWeekly(on = process.env.RENDER_EXTERNAL_URL) {
  if (!on) return;
  setInterval(async () => {
    for (const send of [sendDuePlans, sendDueDays, sendDueWeeks, sendDueMonths]) await send().catch((e) => console.error('Emails:', send.name, e.message)); // one that fails never stops the others
  }, 10 * 60 * 1000).unref();
}

module.exports = { PARTS, partsOf, lastWeek, isTime, buildWeek, weekHtml, weekXlsx, sendWeek, sendMonthly, sendDueDays, sendDueWeeks, sendDueMonths, startWeekly };
