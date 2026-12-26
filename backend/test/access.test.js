const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, call, makeRestaurant } = require('./helper');
const app = require('../src/app');

let a;
let b;
before(async () => { await start(); a = await makeRestaurant('Alpha'); b = await makeRestaurant('Beta'); });
after(stop);

// Every address of the server, read from the app itself, so a new route can't be forgotten here.
const NOTHING = '0'.repeat(24);
const routes = app._router.stack.filter((l) => l.name === 'router').flatMap((l) => {
  const mount = l.regexp.source.replace('^\\/', '/').replace('\\/?(?=\\/|$)', '').replaceAll('\\/', '/').replace(/^\/api/, '');
  return l.handle.stack.filter((r) => r.route).flatMap((r) => Object.keys(r.route.methods).map((m) => `${m.toUpperCase()} ${mount}${r.route.path === '/' ? '' : r.route.path}`));
});
const PUBLIC = ['POST /auth/login', 'POST /auth/forgot', 'POST /auth/reset', 'POST /auth/verify', 'POST /auth/register', 'GET /menu/taxonomy', 'GET /menu', 'GET /menu/public/:restaurantId', 'GET /tables/resolve/:tableId', 'GET /tables/resolve/:tableId/pay-qr', 'POST /tables/resolve/:tableId/near', 'POST /tables/resolve/:tableId/otp', 'POST /tables/resolve/:tableId/otp/check', 'POST /tables/call/:tableId', 'POST /orders', 'GET /orders/table/:tableId', 'GET /reservations/public/booking/:code', 'POST /reservations/public/booking/:code/cancel', 'GET /reservations/public/:restaurantId', 'GET /reservations/public/:restaurantId/tables', 'POST /reservations/public/:restaurantId', 'POST /reservations/public/:restaurantId/message', 'POST /reservations/public/:restaurantId/:id/cancel', 'GET /collect/public/order/:code', 'POST /collect/public/order/:code/paid', 'POST /collect/public/:restaurantId', 'GET /reports/daily-summary/cron', 'GET /photos/:id'];
const EVERYONE = ['GET /auth/me', 'PATCH /auth/me', 'POST /auth/logout', 'POST /auth/verify-email', 'GET /orders/kitchen', 'GET /orders/open-tabs', 'PATCH /orders/checkout/:tableId', 'PATCH /orders/move-table', 'GET /tables', 'GET /collect', 'PATCH /collect/:id', 'GET /shifts/me', 'POST /shifts/start', 'POST /shifts/stop'];
const BOOKINGS = ['GET /reservations/online', 'GET /reservations', 'POST /reservations', 'PATCH /reservations/:id', 'GET /waiting', 'POST /waiting', 'PATCH /waiting/:id'];
// What each role may use. Anything else on the server must answer 403.
const MAY = {
  chef: [...EVERYONE, 'PATCH /orders/:id/status', 'POST /orders/offline-bills', 'PATCH /menu/:id/toggle-availability', 'POST /customers/visits'],
  waiter: [...EVERYONE, ...BOOKINGS, 'PATCH /orders/:id/status', 'POST /orders/print-bill', 'GET /tables/qr-ordering', 'PATCH /tables/qr-ordering'],
  cashier: [...EVERYONE, ...BOOKINGS, 'POST /orders/offline-bills', 'POST /customers/visits'],
};
const hit = (user, route) => {
  const [method, path] = route.split(' ');
  return call(user, method, path.replace(/:\w+/g, NOTHING), method === 'GET' ? undefined : {});
};

test('without a login only the public addresses answer', async () => {
  assert.ok(routes.length > 100, `found only ${routes.length} routes`);
  for (const r of PUBLIC) assert.ok(routes.includes(r), `${r} is gone: update the list`);
  for (const r of routes.filter((x) => !PUBLIC.includes(x))) assert.equal((await hit(null, r)).status, 401, r);
  assert.equal((await hit(null, 'POST /auth/register')).status, 401);
});

for (const role of Object.keys(MAY)) {
  test(`a ${role} is refused everywhere else`, async () => {
    for (const r of MAY[role]) assert.ok(routes.includes(r), `${r} is gone: update the list`);
    for (const r of routes.filter((x) => !PUBLIC.includes(x) && !MAY[role].includes(x))) assert.equal((await hit(a[role], r)).status, 403, r);
    assert.equal((await hit(a[role], 'POST /auth/register')).status, 403);
  });
}

test('the admin of a restaurant is refused on the super admin addresses', async () => {
  for (const r of routes.filter((x) => x.includes(' /super'))) assert.equal((await hit(a.admin, r)).status, 403, r);
});

test('another restaurant cannot read or change anything by its id', async () => {
  const mk = async (path, body, key) => { const r = await call(a.admin, 'POST', path, body); assert.ok(r.status < 300, `${path}: ${r.message}`); return key ? r[key] : r; };
  const table = String(a.tables[0]._id);
  const ingredient = await mk('/ingredients', { name: 'Paneer', unit: 'g', stock: 100 }, 'ingredient');
  const order = await mk('/orders', { tableId: a.tables[0].tableId, items: [{ menuItem: a.dish._id, quantity: 1 }] }, 'order');
  const booking = await mk('/reservations', { name: 'Asha', phone: '9000000001', people: 2, at: new Date(Date.now() + 864e5).toISOString() }, 'reservation');
  const expense = Object.values(await mk('/reports/expenses', { kind: require('../src/models/Expense').KINDS[0], amount: 50, day: '2026-01-05' })).find((v) => v?._id);
  await mk('/waiting', { name: 'Ravi', phone: '9000000002', people: 2 });
  const waiting = Object.values(await call(a.admin, 'GET', '/waiting')).find(Array.isArray)[0];
  const billed = await mk('/orders', { tableId: a.tables[1].tableId, items: [{ menuItem: a.dish._id, quantity: 1 }] }, 'order');
  const bill = (await call(a.admin, 'PATCH', `/orders/checkout/${a.tables[1]._id}`, { payMode: 'cash', orderIds: [billed._id] })).bill;
  assert.ok(expense && waiting && bill.billNo);

  const lists = ['/ingredients', '/orders', '/orders/kitchen', '/orders/open-tabs', '/tables', '/menu/all', '/auth/staff', '/bills', '/waiting', '/reports/activity', '/reservations', '/reports/expenses', '/customers', '/collect'];
  const before = {};
  for (const p of lists) before[p] = JSON.stringify(await call(a.admin, 'GET', p));

  const tries = [
    ['PUT', `/menu/${a.dish._id}`, { price: 1 }], ['PATCH', `/menu/${a.dish._id}/toggle-availability`], ['DELETE', `/menu/${a.dish._id}`],
    ['PUT', `/ingredients/${ingredient._id}`, { stock: 1 }], ['PATCH', `/ingredients/${ingredient._id}/add`, { qty: 5 }], ['PATCH', `/ingredients/${ingredient._id}/waste`, { qty: 5 }], ['DELETE', `/ingredients/${ingredient._id}`],
    ['PATCH', `/orders/${order._id}/status`, { status: 'cancelled', reason: 'Guest left' }], ['PATCH', `/orders/checkout/${table}`, { payMode: 'cash', orderIds: [order._id] }], ['PATCH', '/orders/move-table', { from: table, to: String(b.tables[0]._id) }],
    ['PATCH', `/tables/${table}/regenerate-qr`], ['PATCH', `/tables/${table}/area`, { area: 'x' }], ['PATCH', `/tables/${table}/seats`, { seats: 2 }], ['DELETE', `/tables/${table}`],
    ['PATCH', `/auth/staff/${a.chef.id}/toggle-active`], ['PATCH', `/auth/staff/${a.chef.id}/salary`, { salary: 1 }], ['PATCH', `/auth/staff/${a.chef.id}/pin`, { pin: '4826', password: b.admin.password }], ['DELETE', `/auth/staff/${a.chef.id}`],
    ['PATCH', `/bills/${bill.billNo}/cancel`, { reason: 'not mine at all' }], ['PATCH', `/reservations/${booking._id}`, { status: 'cancelled' }],
    ['PUT', `/reports/expenses/${expense._id}`, { ...expense, amount: 1 }], ['DELETE', `/reports/expenses/${expense._id}`], ['PATCH', `/waiting/${waiting._id}`, { status: 'left' }],
    ['POST', '/orders/offline-bills', { bills: [{ clientId: 'abcdefgh-1', tableId: table, items: [{ menuItem: a.dish._id, quantity: 1 }], madeAt: new Date().toISOString() }] }],
  ];
  for (const [method, path, body] of tries) {
    const r = await call(b.admin, method, path, body);
    if (path === '/orders/offline-bills') assert.ok(r.results[0].error, path);
    else assert.ok(r.status >= 400 && r.status < 500, `${method} ${path} answered ${r.status}`);
  }
  assert.equal((await call(b.admin, 'GET', '/orders')).orders.length, 0);
  for (const id of [order._id, ingredient._id, booking._id, expense._id, waiting._id, a.chef.id, table, String(a.dish._id)]) {
    for (const p of lists) assert.ok(!JSON.stringify(await call(b.admin, 'GET', p)).includes(id), `${p} shows ${id}`);
  }
  for (const p of lists) assert.equal(JSON.stringify(await call(a.admin, 'GET', p)), before[p], `${p} changed`);
});
