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
  assert.equal((await call(a.chef, 'PATCH', `/orders/${o._id}/status`, { status: 'cancelled' })).status, 400);
  assert.equal((await call(a.waiter, 'PATCH', `/orders/${o._id}/status`, { status: 'served' })).status, 200);
  assert.equal((await kitchen(a)).some((x) => x._id === o._id), false);
  const saved = (await call(a.admin, 'GET', '/orders')).orders.find((x) => x._id === o._id);
  assert.equal(saved.status, 'paid'); // cooking never changed the payment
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
