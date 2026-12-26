const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, call, makeRestaurant } = require('./helper');

let a; // our restaurant
before(async () => { await start(); a = await makeRestaurant('Alpha'); });
after(stop);

const order = (r, user, table = r.tables[0], quantity = 1) => call(user, 'POST', '/orders', { tableId: table.tableId, items: [{ menuItem: r.dish._id, quantity }] });
const pay = (r, user, ids, extra = {}, headers) => call(user, 'PATCH', `/orders/checkout/${r.tables[0]._id}`, { payMode: 'cash', orderIds: ids, ...extra }, headers);
const kitchen = async (r) => (await call(r.chef, 'GET', '/orders/kitchen')).orders;

test('a bill paid first stays on the kitchen screen until it is served', async () => {
  const { order: o } = await order(a, null);
  assert.equal(o.status, 'placed');
  assert.equal((await pay(a, a.admin, [o._id])).status, 200);
  let mine = (await kitchen(a)).find((x) => x._id === o._id);
  assert.equal(mine?.status, 'placed');
  assert.equal(mine.paid, true);
  for (const step of ['preparing', 'ready']) {
    assert.equal((await call(a.chef, 'PATCH', `/orders/${o._id}/status`, { status: step })).status, 200);
    mine = (await kitchen(a)).find((x) => x._id === o._id);
    assert.equal(mine?.status, step);
  }
  assert.equal((await call(a.chef, 'PATCH', `/orders/${o._id}/status`, { status: 'cancelled', reason: 'Guest left' })).status, 400);
  assert.equal((await call(a.waiter, 'PATCH', `/orders/${o._id}/status`, { status: 'served' })).status, 200);
  assert.equal((await kitchen(a)).some((x) => x._id === o._id), false);
  const saved = (await call(a.admin, 'GET', '/orders')).orders.find((x) => x._id === o._id);
  assert.equal(saved.status, 'paid'); // cooking never changed the payment
});

test('a table that paid and waits for its food is not free', async () => {
  const waits = async () => (await call(a.waiter, 'GET', '/orders/open-tabs')).pending.some((p) => p.table === String(a.tables[0]._id));
  const { order: o } = await order(a, a.waiter);
  assert.equal(await waits(), false); // not paid: it is an open bill
  assert.equal((await pay(a, a.admin, [o._id])).status, 200);
  assert.equal(await waits(), true);
  for (const status of ['preparing', 'ready']) await call(a.chef, 'PATCH', `/orders/${o._id}/status`, { status });
  assert.equal(await waits(), true);
  await call(a.waiter, 'PATCH', `/orders/${o._id}/status`, { status: 'served' });
  assert.equal(await waits(), false);
});

test('a refused bill changes nothing: the table is still to pay', async () => {
  const { order: o } = await order(a, a.waiter);
  assert.equal((await pay(a, a.admin, [o._id], { discount: { type: 'percent', value: 100 }, clientId: 'refused-bill-1' })).code, 'APPROVAL_NEEDED');
  const { tabs } = await call(a.admin, 'GET', '/orders/open-tabs');
  assert.ok(tabs.some((t) => t.orders.some((x) => x._id === o._id)));
  const done = await pay(a, a.admin, [o._id], { clientId: 'refused-bill-1' }); // the same bill, now without the discount
  assert.equal(done.status, 200);
  assert.equal(done.bill.payable, 100);
});

test('a discount is only from 0 to the whole bill', async () => {
  const { order: o } = await order(a, a.waiter);
  for (const discount of [{ type: 'amount', value: -500 }, { type: 'amount', value: 101 }, { type: 'percent', value: -1 }, { type: 'percent', value: 101 }]) {
    assert.equal((await pay(a, a.admin, [o._id], { discount })).status, 400, JSON.stringify(discount));
  }
  assert.equal((await pay(a, a.waiter, [o._id], { discount: { type: 'amount', value: 10 } })).status, 403);
  const done = await pay(a, a.cashier, [o._id], { discount: { type: 'amount', value: 40 } });
  assert.equal(done.status, 200);
  assert.equal(done.bill.payable, 60);
});

test('a big discount needs a reason and the admin PIN', async () => {
  const full = { discount: { type: 'percent', value: 100 } };
  const { order: o } = await order(a, a.waiter);
  assert.equal((await pay(a, a.cashier, [o._id], full)).code, 'APPROVAL_ADMIN'); // no admin has a PIN yet
  assert.equal((await pay(a, a.admin, [o._id], full)).code, 'APPROVAL_NEEDED');
  const { User } = require('mongoose').models;
  await User.updateOne({ _id: a.admin.id }, { payPin: await require('bcryptjs').hash('4826', 4) });
  const why = { 'X-Discount-Reason': encodeURIComponent('Food was cold') };
  assert.equal((await pay(a, a.cashier, [o._id], full, why)).code, 'APPROVAL_NEEDED');
  assert.equal((await pay(a, a.cashier, [o._id], full, { ...why, 'X-Admin-Pin': '1111' })).code, 'APPROVAL_WRONG');
  assert.equal((await pay(a, a.cashier, [o._id], full, { 'X-Admin-Pin': '4826' })).code, 'APPROVAL_NEEDED');
  const done = await pay(a, a.cashier, [o._id], full, { ...why, 'X-Admin-Pin': '4826' });
  assert.equal(done.status, 200);
  assert.equal(done.bill.payable, 0);
  await User.updateOne({ _id: a.admin.id }, { $unset: { payPin: 1 } });
});

test('waste is never more than the stock, and a name is used once', async () => {
  const { ingredient } = await call(a.admin, 'POST', '/ingredients', { name: 'Paneer', unit: 'g', stock: 100 });
  const waste = (qty) => call(a.admin, 'PATCH', `/ingredients/${ingredient._id}/waste`, { qty, note: 'Spoiled' });
  assert.equal((await waste(5000)).status, 400);
  const stock = async () => (await call(a.admin, 'GET', '/ingredients')).ingredients.find((i) => i._id === ingredient._id).stock;
  assert.equal(await stock(), 100);
  assert.equal((await waste(100)).status, 200);
  assert.equal(await stock(), 0);
  assert.equal((await call(a.admin, 'POST', '/ingredients', { name: '  pANEER ', unit: 'g' })).status, 409);
});

test('a chef takes payments only when the admin allows it', async () => {
  const { order: o } = await order(a, a.waiter);
  assert.equal((await pay(a, a.chef, [o._id])).code, 'CHEF_NO_BILLS');
  assert.equal((await call(a.chef, 'POST', '/orders/offline-bills', { bills: [] })).code, 'CHEF_NO_BILLS');
  assert.equal((await call(a.chef, 'PATCH', `/collect/${'0'.repeat(24)}`, { status: 'confirmed' })).code, 'CHEF_NO_BILLS');
  assert.equal((await call(a.admin, 'PATCH', '/restaurant', { chefBills: 'yes' })).status, 200);
  assert.equal((await pay(a, a.chef, [o._id])).status, 200);
});

test('the price of a bill made without internet comes from the menu, unless the menu changed', async () => {
  const bill = (n, price) => call(a.cashier, 'POST', '/orders/offline-bills', { bills: [{ clientId: `offline-${n}-${Date.now()}`, tableId: String(a.tables[1]._id), items: [{ menuItem: String(a.dish._id), quantity: 1 }], lines: [{ name: 'Test Dish', price, quantity: 1 }], payMode: 'cash', madeAt: new Date().toISOString() }] });
  assert.equal((await bill(1, 1)).results[0].bill.payable, 100); // a made-up price
  assert.equal((await call(a.admin, 'PUT', `/menu/${a.dish._id}`, { price: 120 })).status, 200);
  assert.equal((await bill(2, 100)).results[0].bill.payable, 100); // the guest really paid the old price
});

test('sign out, a new password and switching off a login end its old sessions', async () => {
  const jwt = require('jsonwebtoken');
  const signIn = async (u) => ({ token: (await call(null, 'POST', '/auth/login', u)).token });
  const me = async (u) => (await call(u, 'GET', '/auth/me')).status;
  const w = a.waiter;
  const [one, two] = [await signIn(w), await signIn(w)];
  const { exp, iat } = jwt.decode(one.token);
  assert.equal(exp - iat, 12 * 3600);
  assert.equal((await call(one, 'POST', '/auth/logout')).status, 200);
  assert.deepEqual([await me(one), await me(two)], [401, 200]); // the other phone stays signed in
  await new Promise((ok) => setTimeout(ok, 2100));
  const changed = await call(two, 'PATCH', '/auth/me', { currentPassword: w.password, newPassword: `${w.password}-new` });
  assert.deepEqual([await me(two), await me({ token: changed.token })], [401, 200]);
  assert.equal((await call(a.admin, 'PATCH', `/auth/staff/${w.id}/toggle-active`)).status, 200);
  assert.equal(await me({ token: changed.token }), 403);
});

test('wrong passwords lock a login', async () => {
  const tries = [];
  for (let i = 0; i < 6; i++) tries.push((await call(null, 'POST', '/auth/login', { email: a.cashier.email, password: 'wrong-one' })).status);
  assert.deepEqual(tries, [401, 401, 401, 401, 401, 429]);
});

test('a guest order waits for staff, and a new QR closes the old link', async () => {
  const c = await makeRestaurant('Gamma');
  const { order: o } = await order(c, null);
  assert.equal((await call(c.chef, 'PATCH', `/orders/${o._id}/status`, { status: 'preparing' })).status, 400);
  assert.equal((await call(c.waiter, 'PATCH', `/orders/${o._id}/status`, { status: 'accepted' })).status, 200);
  assert.equal((await call(c.chef, 'PATCH', `/orders/${o._id}/status`, { status: 'preparing' })).status, 200);
  assert.equal((await call(c.admin, 'PATCH', `/tables/${c.tables[1]._id}/regenerate-qr`)).status, 200);
  assert.equal((await order(c, null, c.tables[1])).status, 404);
  for (let i = 0; i < 2; i++) await order(c, null);
  assert.equal((await order(c, null)).status, 429); // the fourth in ten minutes
});

test('a login is renewed while in use, for 7 days at most', async () => {
  const jwt = require('jsonwebtoken');
  const now = Math.floor(Date.now() / 1000);
  const old = (first, iat) => jwt.sign({ id: a.admin.id, role: 'admin', sid: 'abc', first, iat }, process.env.JWT_SECRET, { expiresIn: 7 * 24 * 3600 });
  const fresh = async (token) => (await fetch(`${call.base()}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })).headers.get('x-new-token');
  assert.equal(await fresh(old(now, now)), null); // too new
  const next = jwt.decode(await fresh(old(now - 7200, now - 7200)));
  assert.deepEqual([next.sid, next.first, next.exp - next.iat], ['abc', now - 7200, 12 * 3600]);
  const last = jwt.decode(await fresh(old(now - 7 * 86400 + 600, now - 7200)));
  assert.ok(last.exp - now <= 600);
});
