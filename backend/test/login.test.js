const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, call, makeRestaurant } = require('./helper');
const User = require('../src/models/User');

// No real email: what would be sent lands here.
const mails = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!String(url).includes('brevo')) return realFetch(url, options);
  mails.push(JSON.parse(options.body));
  return new Response('{"messageId":"1"}', { status: 201 });
};
const linkIn = (mail, kind) => new RegExp(`${kind}=([0-9a-f]{64})`).exec(JSON.stringify(mail))[1];
const until = async (ok) => { for (let i = 0; i < 100 && !ok(); i += 1) await new Promise((r) => setTimeout(r, 20)); assert.ok(ok(), 'waited too long'); };
const from = (ip) => ({ 'cf-connecting-ip': ip });
const signIn = (email, password) => call(null, 'POST', '/auth/login', { email, password });

let a;
before(async () => {
  await start();
  a = await makeRestaurant('Login');
  Object.assign(process.env, { BREVO_API_KEY: 'x', MAIL_FROM: 'x@t.test' });
});
after(stop);

test('a new login works only after the link in its email was opened', async () => {
  const email = `new.${Date.now()}@t.test`;
  const made = await call(a.admin, 'POST', '/auth/register', { name: 'New', email, password: 'pw-12345678', role: 'waiter' });
  assert.equal(made.status, 201);
  assert.equal(made.linkSent, true);
  const no = await signIn(email, 'pw-12345678');
  assert.equal(no.status, 403);
  assert.equal(no.code, 'VERIFY_EMAIL');
  assert.equal((await signIn(email, 'wrong-password')).status, 401); // the link is told only to who knows the password
  const token = linkIn(mails.at(-1), 'verify');
  assert.equal((await call(null, 'POST', '/auth/verify', { token })).status, 200);
  assert.equal((await call(null, 'POST', '/auth/verify', { token })).status, 400, 'the link works once');
  assert.equal((await signIn(email, 'pw-12345678')).status, 200);
});

test('an old login and the super admin keep working, and are asked to verify', async () => {
  const old = await signIn(a.admin.email, a.admin.password);
  assert.equal(old.status, 200);
  assert.equal(old.user.verify, true);
  const email = `boss.${Date.now()}@t.test`;
  await User.create({ name: 'Boss', email, password: 'pw-12345678', role: 'superadmin', mustVerify: true });
  assert.equal((await signIn(email, 'pw-12345678')).status, 200);
});

test('a changed email is used only after its link was opened', async () => {
  const next = `next.${Date.now()}@t.test`;
  const r = await call(a.chef, 'PATCH', '/auth/me', { email: next, currentPassword: a.chef.password });
  assert.equal(r.status, 200, r.message);
  assert.equal(r.user.email, a.chef.email);
  assert.equal(r.user.newEmail, next);
  assert.equal((await signIn(a.chef.email, a.chef.password)).status, 200, 'the old one still works');
  assert.equal((await signIn(next, a.chef.password)).status, 401);
  assert.equal((await call(null, 'POST', '/auth/verify', { token: linkIn(mails.at(-1), 'verify') })).status, 200);
  assert.equal((await signIn(next, a.chef.password)).status, 200);
  assert.equal((await signIn(a.chef.email, a.chef.password)).status, 401);
});

test('reset links go only to verified emails, work once, for 15 minutes, and end old sessions', async () => {
  const { cashier } = a;
  const ask = (email, ip) => call(null, 'POST', '/auth/forgot', { email }, from(ip));
  mails.length = 0;
  const unknown = await ask('nobody@t.test', '8.8.4.1');
  const unverified = await ask(cashier.email, '8.8.4.1');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(mails.length, 0);
  await User.updateOne({ _id: cashier.id }, { emailVerified: true });
  const verified = await ask(cashier.email, '8.8.4.1');
  assert.deepEqual(unknown, verified, 'the answer never tells whether the email exists');
  assert.deepEqual(unverified, verified);
  await until(() => mails.length === 1);

  const { resetUntil } = await User.findById(cashier.id);
  const minutes = (resetUntil - Date.now()) / 60000;
  assert.ok(minutes > 14 && minutes <= 15, `works for ${minutes} minutes`);
  const token = linkIn(mails[0], 'token');
  assert.equal((await call(cashier, 'GET', '/auth/me')).status, 200);
  const both = await Promise.all([1, 2].map(() => call(null, 'POST', '/auth/reset', { token, password: 'pw-new-12345' })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 400], 'used twice at once it works once');
  assert.equal((await call(cashier, 'GET', '/auth/me')).status, 401, 'the old session is over');
  assert.equal((await signIn(cashier.email, 'pw-new-12345')).status, 200);

  await ask(cashier.email, '8.8.4.2');
  await until(() => mails.length === 2);
  await User.updateOne({ _id: cashier.id }, { resetUntil: new Date(Date.now() - 1000) });
  assert.equal((await call(null, 'POST', '/auth/reset', { token: linkIn(mails[1], 'token'), password: 'pw-new-99999' })).status, 400, 'too late');
});

test('too many tries are refused', async () => {
  const many = async (n, one) => { const all = []; for (let i = 0; i < n; i += 1) all.push((await one(i)).status); return all; };
  assert.equal((await many(6, (i) => call(null, 'POST', '/auth/forgot', { email: `x${i}@t.test` }, from('8.8.5.1')))).at(-1), 429);
  const orders = await many(61, () => call(null, 'POST', '/orders', { tableId: a.tables[0].tableId, items: [{ menuItem: '0'.repeat(24), quantity: 1 }] }, from('8.8.5.2')));
  assert.equal(orders.at(-1), 429);
  assert.ok(!orders.slice(0, 60).includes(429), 'guests of a full house on one Wi-Fi are not stopped early');
  assert.equal((await many(31, () => call(null, 'POST', `/reservations/public/${a.id}`, {}, from('8.8.5.3')))).at(-1), 429);
});

test('cancelling an order needs a reason, and the reason and the name are saved', async () => {
  const order = (await call(a.admin, 'POST', '/orders', { tableId: a.tables[1].tableId, items: [{ menuItem: a.dish._id, quantity: 1 }] })).order;
  const path = `/orders/${order._id}/status`;
  for (const reason of [undefined, '', '  ', 'x', 5]) assert.equal((await call(a.admin, 'PATCH', path, { status: 'cancelled', reason })).status, 400);
  assert.equal((await call(a.admin, 'PATCH', path, { status: 'cancelled', reason: 'Item finished' })).status, 200);
  const saved = (await call(a.admin, 'GET', '/orders')).orders.find((o) => o._id === order._id);
  assert.equal(saved.cancel.reason, 'Item finished');
  assert.equal(saved.cancel.byName, 'Login admin');
  const { logs } = await call(a.admin, 'GET', '/reports/activity');
  assert.ok(logs.some((l) => l.action === 'order.cancel' && l.name === 'Login admin' && /Reason: Item finished$/.test(l.details)));
});

test('the dashboard hears about an open location check and a missing PIN', async () => {
  const safe = async () => (await call(a.admin, 'GET', '/restaurant')).restaurant.safe;
  assert.deepEqual(await safe(), { location: false, discountPin: false });
  assert.equal((await call(a.admin, 'PATCH', `/auth/staff/${a.admin.id}/pin`, { pin: '4821', password: a.admin.password })).status, 200);
  assert.equal((await safe()).discountPin, true);
});
