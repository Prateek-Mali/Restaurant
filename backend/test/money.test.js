const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, call, makeRestaurant } = require('./helper');
const Restaurant = require('../src/models/Restaurant');
const Ingredient = require('../src/models/Ingredient');
const MenuItem = require('../src/models/MenuItem');
const Bill = require('../src/models/Bill');
const { buildWeek, salesNeeded } = require('../src/utils/weeklyReport');
const { daysOfMonth, plus } = require('../src/utils/costs');
const { dayOfDate } = require('../src/utils/businessDay');

// No real email: what would go out is kept here.
const mails = [];
let mailWorks = true;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!String(url).includes('brevo.com')) return realFetch(url, options);
  await new Promise((ok) => setTimeout(ok, 50));
  if (!mailWorks) return { ok: false, status: 500 };
  mails.push(JSON.parse(options.body));
  return { ok: true, status: 201 };
};

const today = dayOfDate(new Date());
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.02, `${what}: ${a} is not ${b}`);
const costs = async (r) => call(r.admin, 'GET', `/reports/expenses?from=${today}&to=${today}`);
const week = async (r) => buildWeek(await Restaurant.findById(r.id), { from: today, to: today });
const sell = async (r, quantity = 1) => {
  const { order } = await call(r.admin, 'POST', '/orders', { tableId: r.tables[0].tableId, items: [{ menuItem: r.dish._id, quantity }] });
  assert.equal((await call(r.admin, 'PATCH', `/orders/checkout/${r.tables[0]._id}`, { payMode: 'cash', orderIds: [order._id] })).status, 200);
};
const stock = (r, name, qty, cost, more) => Ingredient.create({ restaurant: r.id, name, unit: 'kg', stock: qty, cost, ...more });

before(async () => {
  await start();
  Object.assign(process.env, { BREVO_API_KEY: 'x', MAIL_FROM: 'x@t.test' });
});
after(stop);

test('profit is after expenses, and its name says which cost is missing', async () => {
  const r = await makeRestaurant('Name');
  const flour = await stock(r, 'Flour', 100, 20);
  await MenuItem.updateOne({ _id: r.dish._id }, { recipe: [{ ingredient: flour._id, qty: 1 }] });
  await sell(r, 2);
  await Restaurant.updateOne({ _id: r.id }, { ownerEmail: 'owner@t.test' });
  const send = async () => { await Restaurant.updateOne({ _id: r.id }, { $unset: { sentNow: 1 } }); assert.equal((await call(r.admin, 'POST', '/reports/weekly', { from: today, to: today })).sent, true); return mails.at(-1); };

  let mail = await send();
  assert.match(mail.subject, /Profit so far, rent not added: ₹/);
  assert.doesNotMatch(mail.subject + mail.htmlContent, /PROFIT|LOSS/);
  assert.match(mail.htmlContent, /Profit so far, rent not added/);
  assert.equal(mail.sender.name, 'Name reports');

  const days = daysOfMonth(today);
  assert.equal((await call(r.admin, 'PUT', '/reports/fixed-costs', { rent: days * 10, electricity: 0 })).status, 200);
  assert.equal((await call(r.admin, 'PATCH', `/auth/staff/${r.chef.id}/salary`, { salary: days * 5 })).status, 200);
  assert.equal((await call(r.admin, 'POST', '/reports/expenses', { kind: 'Gas', amount: 7, day: today, note: '' })).status, 201);
  const c = await costs(r);
  assert.deepEqual(c.missing, []);
  near(c.perDay[today], 22, 'costs of the day');
  const w = await week(r);
  near(w.profit, w.sales - w.gst - w.raw - 22, 'profit in the email');
  mail = await send();
  assert.match(mail.subject, /Profit after expenses: ₹/);
});

test('wasted and missing stock is taken off once', async () => {
  const r = await makeRestaurant('Waste');
  const paneer = await stock(r, 'Paneer', 10, 100);
  const id = paneer._id;
  await MenuItem.updateOne({ _id: r.dish._id }, { recipe: [{ ingredient: id, qty: 1 }] });
  await sell(r); // uses 1 kg: raw material, never waste
  assert.equal((await costs(r)).wasted, 0);
  assert.equal((await call(r.admin, 'PATCH', `/ingredients/${id}/waste`, { qty: 2, note: 'spoiled' })).status, 200);
  assert.equal((await costs(r)).wasted, 200);
  await call(r.admin, 'PUT', `/ingredients/${id}`, { stock: 7 }); // the count agrees: the waste is not counted again
  assert.equal((await costs(r)).wasted, 200);
  await call(r.admin, 'PUT', `/ingredients/${id}`, { stock: 4 }); // 3 kg missing
  assert.equal((await costs(r)).wasted, 500);
  await call(r.admin, 'PUT', `/ingredients/${id}`, { stock: 6 }); // 2 kg of it found again
  assert.equal((await costs(r)).wasted, 300);
  await call(r.admin, 'PUT', `/ingredients/${id}`, { stock: 50 }); // more than was ever missing earns nothing
  assert.equal((await costs(r)).wasted, 200);
  const w = await week(r);
  near(w.wasted, 200, 'wasted in the email');
  near(w.raw, 100, 'raw material');
  near(w.profit, w.sales - w.gst - 300, 'profit');
});

test('low stock in the email has the items of the Stock page', async () => {
  const r = await makeRestaurant('Low');
  await stock(r, 'Below zero', -2, 1);
  await stock(r, 'At its level', 5, 1, { alertAt: 5 });
  await stock(r, 'Enough', 6, 1, { alertAt: 5 });
  await stock(r, 'Not kept', 0, 1);
  assert.deepEqual((await week(r)).low, ['Below zero', 'At its level']);
});

test('one press sends one email', async () => {
  const r = await makeRestaurant('Press');
  await Restaurant.updateOne({ _id: r.id }, { ownerEmail: 'press@t.test' });
  const press = (body = { from: today, to: today }) => call(r.admin, 'POST', '/reports/weekly', body);
  const mine = () => mails.filter((m) => m.to[0].email === 'press@t.test').length;
  const five = await Promise.all([1, 2, 3, 4, 5].map(() => press()));
  assert.equal(five.filter((x) => x.sent).length, 1);
  assert.equal(five.filter((x) => x.repeat).length, 4);
  assert.equal(mine(), 1);
  assert.equal((await press()).repeat, true);
  const other = { from: plus(today, -1), to: today };
  mailWorks = false; // not sent: it may be tried again at once
  assert.equal((await press(other)).sent, false);
  mailWorks = true;
  assert.equal((await press(other)).sent, true);
  assert.equal(mine(), 2);
  assert.equal((await call(r.admin, 'POST', '/reports/ca', { month: today.slice(0, 7) })).sent, true);
  assert.equal((await call(r.admin, 'POST', '/reports/ca', { month: today.slice(0, 7) })).repeat, true);
  await Restaurant.updateOne({ _id: r.id }, { $set: { 'sentNow.$[].at': new Date(Date.now() - 3 * 60000) } });
  assert.equal((await press()).sent, true);
});

test('monthly costs are shared per day, never twice, and give the sales needed', async () => {
  const r = await makeRestaurant('Monthly');
  const days = daysOfMonth(today);
  const save = (body, user = r.admin) => call(user, 'PUT', '/reports/fixed-costs', body);
  for (const bad of [{}, { rent: -1 }, { rent: '5' }, { rent: 2e7 }]) assert.equal((await save(bad)).status, 400);
  assert.equal((await save({ rent: 1 }, r.cashier)).status, 403);
  assert.equal((await save({ rent: days * 100, electricity: days * 20, other: days * 30 })).status, 200);
  let c = await costs(r);
  near(c.perDay[today], 150, 'one day');
  assert.deepEqual(c.monthly, { rent: days * 100, electricity: days * 20, other: days * 30 });
  const future = plus(today, 1);
  assert.equal((await call(r.admin, 'GET', `/reports/expenses?from=${future}&to=${future}`)).perDay[future], undefined);

  // The same rent typed in Expenses: only the rest of the month's rent is still shared.
  assert.equal((await call(r.admin, 'POST', '/reports/expenses', { kind: 'Rent', amount: days * 100, day: today, note: '' })).status, 201);
  c = await costs(r);
  near(c.perDay[today], days * 100 + 50, 'rent once');
  assert.equal(c.fixed.Rent, undefined);

  assert.equal((await call(r.admin, 'GET', '/reports/sales-needed')).amount, null); // no sales before today
  const flour = await stock(r, 'Flour', 100, 45);
  await MenuItem.updateOne({ _id: r.dish._id }, { recipe: [{ ingredient: flour._id, qty: 1 }] });
  await sell(r);
  const bills = JSON.stringify(await Bill.find({ restaurant: r.id }).lean());
  const tomorrow = new Date(Date.now() + 86400000);
  const need = await salesNeeded(await Restaurant.findById(r.id), tomorrow);
  const w = await week(r);
  const perDay = (days * 150) / daysOfMonth(plus(today, 1));
  assert.equal(need.amount, Math.ceil(perDay / ((w.sales - w.gst - w.raw) / w.sales)));
  assert.equal(JSON.stringify(await Bill.find({ restaurant: r.id }).lean()), bills); // old bills are never touched
});
