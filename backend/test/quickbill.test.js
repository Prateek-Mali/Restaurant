const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, call, makeRestaurant } = require('./helper');
const Bill = require('../src/models/Bill');

let a;
before(async () => { await start(); a = await makeRestaurant('Quick'); });
after(stop);

let n = 0;
const quick = async (tableId, more) => {
  const bill = { clientId: `quick-bill-${Date.now()}-${(n += 1)}`, tableId, items: [{ menuItem: a.dish._id, quantity: 2 }], madeAt: new Date().toISOString(), payMode: 'cash', ...more };
  const r = await call(a.cashier, 'POST', '/orders/offline-bills', { bills: [bill] });
  assert.equal(r.status, 200, r.message);
  return { ...r.results[0], sentAs: bill };
};

test('a takeaway bill needs no table and never touches one', async () => {
  const r = await quick('takeaway', { askOpen: true });
  assert.ok(r.billNo, r.error);
  assert.equal(r.bill.area, 'Takeaway');
  assert.equal(r.bill.tableNumber, undefined);
  assert.equal(r.bill.payable, 200, 'the price comes from the server');
  const again = await call(a.cashier, 'POST', '/orders/offline-bills', { bills: [r.sentAs] });
  assert.equal(again.results[0].billNo, r.billNo, 'sent twice it is saved once');
  assert.equal(await Bill.countDocuments({ restaurant: a.id }), 1);
  assert.equal((await call(a.admin, 'GET', '/orders')).status, 200);
});

test('a table with an open bill is asked about first, and its order stays unpaid', async () => {
  const table = String(a.tables[0]._id);
  const { order } = await call(a.admin, 'POST', '/orders', { tableId: a.tables[0].tableId, items: [{ menuItem: a.dish._id, quantity: 3 }] });
  const asked = await quick(table, { askOpen: true });
  assert.equal(asked.openBill, 300);
  assert.equal(asked.billNo, undefined, 'nothing is saved before the answer');
  assert.ok((await quick(table, { askOpen: false })).billNo, 'a separate bill after the answer');
  assert.ok((await quick(table)).billNo, 'a bill made without internet is never lost');
  assert.equal((await call(a.admin, 'GET', '/orders')).orders.find((o) => o._id === order._id).status, 'placed');
  assert.ok((await quick(String(a.tables[1]._id), { askOpen: true })).billNo, 'a free table is not asked about');
});

test('a second dish with the same name is asked about first', async () => {
  const dish = { name: '  test   DISH ', price: 90, isVeg: true, section: 'beverages', group: 'cold' };
  const r = await call(a.admin, 'POST', '/menu', dish);
  assert.equal(r.status, 409);
  assert.equal(r.code, 'SAME_NAME');
  assert.equal((await call(a.admin, 'POST', '/menu', { ...dish, sameName: true })).status, 201);
  assert.equal((await call(a.admin, 'POST', '/menu', { ...dish, name: 'Test Dish 2' })).status, 201);
});
