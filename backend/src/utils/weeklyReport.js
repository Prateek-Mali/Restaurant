const Order = require('../models/Order');
const MenuItem = require('../models/MenuItem');
const Ingredient = require('../models/Ingredient');
const Restaurant = require('../models/Restaurant');
const { soldIn } = require('./dateFilter');
const { dayOfDate, zoneOf } = require('./businessDay');
const { gstOf, paidByText, round } = require('./bills');
const { sendMail, mailReady, ownerMail, reportsOf, NO_OWNER, rupees } = require('./dailySummary');
const { makeXlsx } = require('./xlsx');
const { lastMonth, monthName, noGstin, caFile } = require('./caReport');
const { salaryByDay } = require('./salary');
const { costsOf, daysOfMonth, plus, profitName, noRecipe } = require('./costs');
const { isLow, byNeed } = require('./inventory');
const { inKitchen } = require('./shelfLife');
const { sendDuePlans } = require('./planMail');
const { sendOnce } = require('./sendOnce');

// What the admin can leave out of the email and its Excel file. Total earned is always in it.
const PARTS = ['profit', 'orders', 'pay', 'days', 'dishes', 'quiet', 'busy', 'expenses', 'bills', 'stock'];
const partsOf = (restaurant) => restaurant.reportParts ?? PARTS;

// The same report also goes out for any dates the admin picks on the Reports page (range in sendWeek).
// Every Sunday morning: last week (Sunday to Saturday, full days) by email, with its profit or loss and an Excel file.
// Profit is worked out as on the Reports page: sales without GST − raw material (recipes, today's prices) − salary, monthly costs, expenses and wasted food (utils/costs.js).
const DAY = 86400000;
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
  const [all, ingredients, costs, menu] = await Promise.all([
    Order.find({ restaurant: restaurant._id, ...soldIn({ $gte: at(from), $lt: at(plus(to, 1)) }) }).sort({ paidAt: 1, createdAt: 1 }).populate('table', 'tableNumber').lean(),
    Ingredient.find({ restaurant: restaurant._id }).select('name unit stock alertAt cost useBy batches').lean().then((list) => list.map((i) => ({ ...i, useBy: inKitchen(i).soonest }))),
    costsOf(restaurant, from, to),
    MenuItem.find({ restaurant: restaurant._id }).select('name recipe isAvailable').sort({ name: 1 }).lean(),
  ]);
  const expenses = costs.expenses.reverse(); // oldest first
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

  const days = Object.fromEntries(Array.from({ length: daysIn({ from, to }) }, (_, i) => [plus(from, i), { orders: 0, sales: 0, gst: 0, raw: 0, salary: 0, fixed: 0, wasted: 0, expenses: 0 }]));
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
  for (const [day, c] of Object.entries(costs.perDay)) if (days[day]) Object.assign(days[day], { salary: c.salary, fixed: c.fixed, wasted: c.wasted, expenses: c.spent });
  const sum = (key) => round(Object.values(days).reduce((s, d) => s + d[key], 0));
  for (const d of Object.values(days)) d.profit = d.sales - d.gst - d.raw - d.salary - d.fixed - d.expenses - d.wasted;
  const pay = {}; // cash, upi… → ₹
  for (const o of orders) for (const p of o.payMode === 'mixed' ? o.payments || [] : [{ mode: o.payMode || 'not recorded', amount: o.totalAmount - (o.discount || 0) }]) pay[p.mode] = (pay[p.mode] || 0) + p.amount;
  const byKind = { ...costs.fixed };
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
  const recount = ingredients.filter((i) => i.stock < 0).sort(byNeed); // below zero: a wrong count, nobody knows yet if it must be bought
  const low = ingredients.filter((i) => isLow(i) && i.stock >= 0).sort(byNeed);
  const old = ingredients.filter((i) => i.useBy && i.stock > 0 && i.useBy <= plus(today, 7)).sort((a, b) => (a.useBy < b.useBy ? -1 : 1));
  const names = (list) => list.map((i) => i.name);
  return {
    from, to, days, hours: Object.entries(hours).sort((a, b) => b[1] - a[1]), tables: Object.entries(tables).sort((a, b) => b[1].visits - a[1].visits || b[1].sales - a[1].sales),
    quiet: menu.filter((m) => m.isAvailable !== false && !ordered.has(String(m._id))).map((m) => m.name),
    pay: Object.entries(pay).sort((a, b) => b[1] - a[1]), expenses, bills: Object.values(bills),
    byKind: Object.entries(byKind).sort((a, b) => b[1] - a[1]),
    dishes: Object.entries(dishes).sort((a, b) => b[1].qty - a[1].qty || b[1].sales - a[1].sales),
    noCost: { dishes: noCost.length, sales: noCost.reduce((s, d) => s + d.sales, 0) },
    discounts: round(orders.reduce((s, o) => s + (o.discount || 0), 0)), cancelled: { count: cancelled.length, amount: total(cancelled) }, unpaid: total(unpaid), unpaidBills: new Set(unpaid.map((o) => String(o.token ? o._id : o.table?._id || o._id))).size,
    missing: [...costs.missing, ...(noCost.length ? [noRecipe(noCost.length)] : [])], low: names(low), recount: names(recount), expired: names(old.filter((i) => i.useBy < today)),
    lowStock: low.map((i) => `${i.name} (${round(i.stock)} ${i.unit})`), countAgain: recount.map((i) => `${i.name} (${round(i.stock)} ${i.unit})`),
    expiring: old.map((i) => `${i.name} (${round(i.stock)} ${i.unit}): ${i.useBy < today ? `do not use, it expired ${nice(i.useBy)}` : `use before ${nice(i.useBy)}`}`),
    // If the next days sell as much as these did. Under a week says too little.
    buy: daysIn({ from, to }) < 7 ? [] : ingredients.filter((i) => used[i._id] > Math.max(0, i.stock)).map((i) => `${i.name}: buy about ${text(used[i._id] - Math.max(0, i.stock))} ${i.unit} (${text(used[i._id])} ${i.unit} used, ${text(i.stock)} ${i.unit} left)`),
    orders: orders.length, average: orders.length ? round(sum('sales') / orders.length) : 0, sales: sum('sales'), gst: sum('gst'), raw: sum('raw'), salary: sum('salary'), fixed: sum('fixed'), wasted: sum('wasted'), spent: sum('expenses'), profit: sum('profit'),
  };
}

const result = (w) => `${profitName(w.missing, w.profit < 0)}: ${rupees(Math.abs(w.profit))}`;
// What the profit does not know. Said in the file, or a missing recipe looks like money earned.
const warnings = (w) => [
  w.noCost.dishes && `${w.noCost.dishes} sold ${w.noCost.dishes === 1 ? 'dish has' : 'dishes have'} no recipe cost (${rupees(w.noCost.sales)} of sales), so the cost of ingredients is not taken off for ${w.noCost.dishes === 1 ? 'it' : 'them'}. The real ${w.profit < 0 ? 'loss is bigger' : 'profit is lower'}.`,
  w.missing.includes('rent') && 'Rent is not taken off. Add it on the Expenses page, under Every month.',
  w.missing.includes('electricity') && 'Electricity is not taken off. Add it on the Expenses page, under Every month.',
  w.missing.includes('salary') && 'No salary is taken off. Add it for each person on the Staff page.',
  w.salary && w.expenses.some((e) => e.kind === 'Salary') && 'Salary is on the Staff page and also in Expenses. If it is the same money, it is taken off twice: delete it in Expenses.',
  w.expenses.some((e) => ['Rent', 'Salary'].includes(e.kind)) && 'Rent and salary typed in Expenses count fully on the day you added them, so a short report with them can look bad.',
].filter(Boolean);

// The other numbers an owner looks at: [name, value, true when it is a count].
const usual = (w) => [['Orders', w.orders, true], ['Average order', w.average], ['Discounts given', w.discounts], ['Cancelled orders', w.cancelled.count, true], ['Cancelled amount', w.cancelled.amount], ['Not paid yet', w.unpaid]];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hourText = (h) => { const at = (x) => `${x % 12 || 12} ${x % 24 < 12 ? 'am' : 'pm'}`; return `${at(+h)} to ${at(+h + 1)}`; };
const visits = (n) => `${n} ${n === 1 ? 'visit' : 'visits'}`;
const TITLE = { week: 'last week', month: 'last month', dates: 'report' };

// The three things to do first. The stock lines have the same items and the same count as the Stock page.
function toDo(w, parts = PARTS) {
  const has = (part) => parts.includes(part);
  const few = (list) => `${list.slice(0, 3).join(', ')}${list.length > 3 ? ` and ${list.length - 3} more` : ''}`;
  const rent = w.missing.filter((m) => !m.endsWith('no recipe'));
  return [
    w.unpaid > 0 && `Take the payment of ${w.unpaidBills} unpaid ${w.unpaidBills === 1 ? 'bill' : 'bills'}, ${rupees(w.unpaid)}.`,
    has('stock') && w.expired.length && `Do not use, it expired: ${few(w.expired)}.`,
    has('stock') && w.recount.length && `Count again, ${w.recount.length} below zero: ${few(w.recount)}.`,
    has('stock') && w.low.length && `Buy soon, ${w.low.length} ${w.low.length === 1 ? 'item' : 'items'}: ${few(w.low)}.`,
    has('profit') && rent.length && `Add ${rent.join(', ').replace(/, (\w+)$/, ' and $1')}, so you see the real profit.`,
    has('profit') && w.noCost.dishes && `Add the recipe of ${w.noCost.dishes} sold ${w.noCost.dishes === 1 ? 'dish' : 'dishes'}, so their cost is taken off.`,
    has('quiet') && w.quiet.length && `Look at ${w.quiet.length} ${w.quiet.length === 1 ? 'dish' : 'dishes'} nobody ordered.`,
  ].filter(Boolean).slice(0, 3);
}

// Short on purpose, everything else is in the Excel file. kind: the Sunday email (week), the one on the 1st (month), or the dates the admin picked.
function weekHtml(name, w, kind = 'week', parts = PARTS, more = '') {
  const has = (part) => parts.includes(part);
  const big = (text, colour = '#1B1A17') => `<p style="font-size:22px;font-weight:bold;color:${colour};margin:2px 0">${esc(text)}</p>`;
  const row = (k, v) => `<tr><td style="padding:6px 16px 6px 0">${esc(k)}</td><td style="padding:6px 0;text-align:right;white-space:nowrap">${esc(v)}</td></tr>`;
  const paid = { cash: 0, upi: 0, card: 0, ...Object.fromEntries(w.pay) };
  const word = { cash: 'Cash', upi: 'UPI', card: 'Card', online: 'Online' };
  const todo = toDo(w, parts);
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.45;color:#1B1A17;max-width:520px">
<h2 style="margin:0">${esc(name)}: ${TITLE[kind]}</h2><div style="color:#66625A;margin-bottom:16px">${esc(weekText(w))}</div>
${big(`Sales: ${rupees(w.sales)}`)}
${has('profit') ? big(result(w), w.profit < 0 ? '#A3341F' : w.missing.length ? '#1B1A17' : '#1E6B41') : ''}
<table style="border-collapse:collapse;width:100%;margin-top:14px">${has('pay') ? Object.entries(paid).map(([k, v]) => row(word[k] || 'Not recorded', rupees(v))).join('') : ''}${row(`Unpaid bills (${w.unpaidBills})`, rupees(w.unpaid))}</table>
<h3 style="margin:20px 0 4px">Do this first</h3>${todo.length ? `<ol style="margin:0;padding-left:22px">${todo.map((t) => `<li style="margin:4px 0">${esc(t)}</li>`).join('')}</ol>` : 'All good.'}
${more}
<p style="color:#66625A;margin-top:20px">Dishes, stock and all the other numbers are in the Excel file.${kind === 'dates' ? '' : ` To stop this email, turn off Every ${kind} in Email report on the Reports page.`}</p></div>`;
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
        ['Monthly costs (rent, electricity, other)', -w.fixed, -before.fixed],
        ['Expenses', -w.spent, -before.spent],
        ['Food wasted', -w.wasted, -before.wasted],
        total(profitName(w.missing), w.profit, before.profit),
      ] : []),
      ...(has('orders') ? [[], ...usual(w).map(([k, v, many], i) => { const old = usual(before)[i][1]; return many ? [k, n(v), n(old)] : [k, v, old]; })] : []),
      ...(has('pay') ? [[], total('Paid by'), ...w.pay.map(([k, v]) => [k.toUpperCase(), v])] : []),
      ...(profit ? [[], ...warnings(w).map((t) => [t])] : []),
    ] },
    has('days') && { name: 'Day by day', widths: [18, 10, 14, 14, 14, 14, 14, 14, 14, 16], rows: [
      ['Day', 'Orders', 'Sales', ...(profit ? ['GST', 'Raw material', 'Staff salary', 'Monthly costs', 'Expenses', 'Food wasted', 'Profit or loss'] : [])],
      ...Object.entries(w.days).map(([d, v]) => [nice(d, { weekday: 'short' }), n(v.orders), v.sales, ...(profit ? [v.gst, v.raw, v.salary, v.fixed, v.expenses, v.wasted, v.profit] : [])]),
      total('Total', n(w.orders), w.sales, ...(profit ? [w.gst, w.raw, w.salary, w.fixed, w.spent, w.wasted, w.profit] : [])),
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
    has('stock') && { name: 'Stock', widths: [80], rows: [['Count again (below zero)'], ...w.countAgain.map((t) => [t]), [], total('Buy soon'), ...w.lowStock.map((t) => [t]), [], total('Use soon, before it expires'), ...w.expiring.map((t) => [t]), [], total('Buy next (if the next days sell the same)'), ...w.buy.map((t) => [t])] },
    has('expenses') && { name: 'Expenses', widths: [14, 22, 14, 40], rows: [['Day', 'What for', 'Amount', 'Note'], ...w.expenses.map((e) => [nice(e.day), e.kind, e.amount, e.note]), total('Total', '', w.spent)] },
    has('bills') && { name: 'Bills', widths: [10, 20, 10, 60, 14, 14, 14, 26], rows: [
      ['Bill no', 'Paid at', 'Table', 'Dishes', 'Total', 'Discount', 'Paid', 'Paid by'],
      ...w.bills.map((b) => [b.billNo ? n(b.billNo) : '', time(b.at), String(b.table ?? ''), b.items.join(', '), b.total, b.discount, b.paid, b.paidBy]),
    ] },
  ].filter(Boolean));
}

// Sales needed today to avoid a loss: one day of salary and monthly costs, divided by what is left of ₹1 of sales after GST and raw material
// (the last 30 days; a dish without a recipe counts like the others). amount null = not known, why says the reason.
async function salesNeeded(restaurant, now = new Date()) {
  const today = dayOfDate(now, restaurant.dayEndsAt || 0);
  const fixed = restaurant.fixedCosts || {};
  const salary = Object.values(await salaryByDay(restaurant._id, today, today))[0] || 0;
  const cost = salary + ((fixed.rent || 0) + (fixed.electricity || 0) + (fixed.other || 0)) / daysOfMonth(today);
  const missing = [fixed.rent == null && 'rent', !salary && 'salary', fixed.electricity == null && 'electricity'].filter(Boolean);
  if (!cost) return { amount: null, why: 'Add your monthly costs first.', missing };
  const w = await buildWeek(restaurant, { from: plus(today, -30), to: plus(today, -1) });
  if (!w.sales) return { amount: null, why: 'It shows after the first day with sales.', missing };
  const all = w.dishes.map(([, d]) => d);
  const known = all.filter((d) => d.raw);
  const add = (list, key) => list.reduce((s, d) => s + d[key], 0);
  const food = known.length ? (add(known, 'raw') / add(known, 'sales')) * (add(all, 'sales') / w.sales) : 0;
  const left = (w.sales - w.gst) / w.sales - food;
  if (left < 0.01) return { amount: null, why: 'The dishes cost more than they sell for. Check the recipes and prices.', missing };
  return { amount: Math.ceil(cost / left), cost: round(cost), missing: known.length ? missing : [...missing, noRecipe(all.length)] };
}

// Last week of one restaurant to its owner, or the days of range { from, to }. Compared with as many days just before.
async function sendWeek(restaurant, now, range) {
  const to = ownerMail(restaurant);
  if (!to) return { sent: false, reason: NO_OWNER };
  const week = range || lastWeek(now);
  const back = -daysIn(week);
  const [w, before] = await Promise.all([buildWeek(restaurant, week), buildWeek(restaurant, { from: plus(week.from, back), to: plus(week.to, back) })]);
  const parts = partsOf(restaurant);
  const sent = await sendMail([to], `${restaurant.name}: ${parts.includes('profit') ? result(w) : `Sales ${rupees(w.sales)}`}, ${weekText(w)}`, weekHtml(restaurant.name, w, range ? 'dates' : 'week', parts), [{ name: range ? `report-${w.from}-to-${w.to}.xlsx` : `weekly-report-${w.to}.xlsx`, content: weekXlsx(restaurant.name, w, before, range ? 'dates' : 'week', parts).toString('base64') }], reportsOf(restaurant));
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
  const sent = await sendMail([to], `${restaurant.name}: ${parts.includes('profit') ? result(w) : `Sales ${rupees(w.sales)}`}, ${monthName(month)}`, weekHtml(restaurant.name, w, 'month', parts, more), [
    { name: `monthly-report-${month}.xlsx`, content: weekXlsx(restaurant.name, w, before, 'month', parts).toString('base64') }, ca.file,
  ], reportsOf(restaurant));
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

module.exports = { salesNeeded, toDo, PARTS, partsOf, lastWeek, isTime, buildWeek, weekHtml, weekXlsx, sendWeek, sendMonthly, sendDueDays, sendDueWeeks, sendDueMonths, startWeekly };
