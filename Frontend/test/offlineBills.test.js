// The real code of the payment screen, with a made-up server. Run: npm test
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.window = Object.assign(new EventTarget(), { location: { pathname: '/haiku/payments' } });
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

let vite; let api; let q;
let answer; // what the server does with a request
let asked; // the boxes that opened
let typed; // what is typed in them, null = Cancel
globalThis.fakeAskBox = async (box) => { asked.push({ ...box, waiting: q.billList.all('r').length }); return typed; };

before(async () => {
  const fake = { name: 'fake-box', enforce: 'pre', resolveId: (id) => (id.endsWith('/askBox') ? '\0box' : null), load: (id) => (id === '\0box' ? 'export const askBox = (b) => globalThis.fakeAskBox(b);' : null) };
  vite = await createServer({ configFile: false, root: new URL('..', import.meta.url).pathname.replaceAll('%20', ' '), plugins: [fake], server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  api = (await vite.ssrLoadModule('/src/services/api.js')).default;
  q = await vite.ssrLoadModule('/src/utils/offlineOrders.js');
  api.defaults.adapter = async (config) => {
    const { status, data } = await answer(config);
    const response = { status, data, headers: {}, config };
    if (status < 400) return response;
    throw Object.assign(new Error(`status ${status}`), { config, response });
  };
});
after(() => vite.close());
beforeEach(() => { store.clear(); asked = []; typed = null; navigator.onLine = true; });

const bill = { table: { _id: 't1', tableNumber: 5 }, orders: [{ _id: 'o1' }], payable: 0, discount: { type: 'percent', value: 100 }, payMode: 'cash', print: {}, about: 'Table 5: ₹150 discount on a bill of ₹150' };
const needs = { status: 403, data: { code: 'APPROVAL_NEEDED', message: 'Needs a reason', pin: true } };

test('a big discount is asked while the bill is open, and Cancel keeps it open', async () => {
  answer = () => needs;
  const r = await q.sendBill('r', bill);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].waiting, 0); // not put aside while the box is open
  assert.match(asked[0].text, /Table 5.*₹150/);
  assert.equal(r.refused, 'Needs a reason');
  assert.equal(q.billList.all('r').length, 0);
});

test('with the reason and the PIN the same bill is saved', async () => {
  typed = ['Food was cold', '4826'];
  answer = (c) => (c.headers['X-Admin-Pin'] === '4826' && decodeURIComponent(c.headers['X-Discount-Reason']) === 'Food was cold' ? { status: 200, data: { bill: { billNo: 7 } } } : needs);
  assert.equal((await q.sendBill('r', bill)).sent.bill.billNo, 7);
});

test('a bill the server refuses is not kept as an offline bill', async () => {
  for (const status of [400, 403, 409, 429, 500]) {
    answer = () => ({ status, data: { message: `Why ${status}` } });
    assert.equal((await q.sendBill('r', bill)).refused, `Why ${status}`);
    assert.equal(q.billList.all('r').length, 0);
  }
});

test('only a network failure keeps the bill on the device, and it is sent once later', async () => {
  answer = () => { throw new Error('Network Error'); };
  assert.match((await q.sendBill('r', bill)).offline.billNo, /^OFF-/);
  answer = () => ({ status: 503, data: '<html>' });
  assert.ok((await q.sendBill('r', bill)).offline);
  navigator.onLine = false;
  answer = () => assert.fail('nothing is sent without internet');
  assert.ok((await q.sendBill('r', bill)).offline);
  assert.equal(q.billList.all('r').every((b) => b.offlineNo && b.body.offlineNo === b.offlineNo), true);
  navigator.onLine = true;
  const sent = [];
  answer = (c) => { sent.push(JSON.parse(c.data).clientId); return { status: 200, data: {} }; };
  await q.sendWaiting('r');
  assert.equal(new Set(sent).size, 3);
  assert.equal(q.billList.all('r').length, 0);
});

test('a saved bill sent in the background never opens the discount box', async () => {
  navigator.onLine = false;
  await q.sendBill('r', bill);
  navigator.onLine = true;
  answer = () => needs;
  await q.sendWaiting('r');
  assert.equal(asked.length, 0);
  const [b] = q.billList.all('r');
  assert.equal(b.error, 'Needs a reason');
  q.billList.patch('r', b.clientId, { error: undefined }); // Try again: now a person is there
  await q.sendWaiting('r', b.clientId);
  assert.equal(asked.length, 1);
});

test('buy soon: below zero first, then below the alert level; 0 without a level is not low', async () => {
  const { byNeed, isLow, notStocked } = await vite.ssrLoadModule('/src/services/ingredientService.js');
  const list = [['fine', 500, 100], ['none', 0, 0], ['low', 50, 100], ['minus', -5, 0], ['empty', 0, 100], ['more minus', -90, 100]].map(([name, stock, alertAt]) => ({ name, stock, alertAt }));
  assert.deepEqual(list.filter(isLow).sort(byNeed).map((i) => i.name), ['more minus', 'minus', 'empty', 'low']);
  assert.deepEqual(list.filter(notStocked).map((i) => i.name), ['none']);
});

test('waiting time is easy to read', async () => {
  const { formatElapsedLabel: f } = await vite.ssrLoadModule('/src/utils/formatElapsedTime.js');
  assert.deepEqual([0, 1, 59, 60, 607].map(f), ['Just now', '1 min', '59 min', '1 h 0 min', '10 h 7 min']);
});

test('an error says what to do next, and never shows words for a programmer', async () => {
  const { apiMessage } = await vite.ssrLoadModule('/src/utils/apiMessage.js');
  const said = (message) => apiMessage(message && { response: { data: { message } } } || {}, 'Could not save. Try again.');
  assert.match(said('Table not found'), /^Table not found\. .*Refresh/);
  assert.equal(said('Bad bill id'), 'Could not save. Try again.');
  assert.equal(said(''), 'Could not save. Try again.');
  assert.equal(said('Confirm this order first.'), 'Confirm this order first.');
});

test('an order being sent is not "not in the kitchen yet" until it fails or takes over 5 seconds', () => {
  const o = (secondsAgo, more) => ({ madeAt: new Date(Date.now() - secondsAgo * 1000).toISOString(), ...more });
  assert.equal(q.isSending(o(1)), true);
  assert.equal(q.isSending(o(6)), false);
  assert.equal(q.isSending(o(1, { failed: true })), false);
  navigator.onLine = false;
  assert.equal(q.isSending(o(1)), false);
});

test('an order that fails is marked at once and stays on the device', async () => {
  answer = () => { throw new Error('Network Error'); };
  await q.sendOrder('r', { tableId: 't', items: [] });
  assert.equal(q.orderList.all('r')[0].failed, true);
});

test('one number for the same order', async () => {
  const { orderName } = await vite.ssrLoadModule('/src/utils/printKot.js');
  assert.deepEqual([{ orderNo: 43 }, { token: 7 }].map(orderName), ['Order 43', 'Token 7']);
  assert.match(orderName({ createdAt: new Date() }), /^Order of \d/);
});

test('quick bill: Takeaway is the first choice, with or without a takeaway table', async () => {
  const { billPlaces } = await vite.ssrLoadModule('/src/utils/quickBill.js');
  const t = (tableNumber, area) => ({ _id: `t${tableNumber}`, tableNumber, tableId: `q${tableNumber}`, area });
  assert.deepEqual(billPlaces([t(1), t(2, 'Garden')], 'r').map((p) => p._id), ['takeaway', 't1', 't2']);
  assert.deepEqual(billPlaces([t(1), t(9, 'Takeaway')], 'r').map((p) => p._id), ['t9', 't1']);
  assert.equal(billPlaces([], 'r').length, 1);
});

test('where every ₹100 goes has every cost, adds up to 100, and matches the main profit', async () => {
  const { per100 } = await vite.ssrLoadModule('/src/utils/per100.js');
  const costs = (salary, rent, wasted, spent) => ({ salary, fixed: { Rent: rent }, wasted, total: salary + rent + wasted + spent });
  const S = { sales: 10500, gst: 500, rawCost: 3100, profit: 6900 };
  for (const [c, left] of [[costs(1500, 700, 130, 333), 4237], [costs(6000, 3000, 0, 0), -2100]]) {
    const rows = per100(S, c);
    const by = Object.fromEntries(rows.map((r) => [r.key, r]));
    assert.equal(by.profit.amount, left);
    assert.equal(by.profit.share, Math.round((left / S.sales) * 100));
    assert.equal(rows.reduce((s, r) => s + r.share, 0), 100);
    assert.ok(Math.abs(rows.reduce((s, r) => s + r.amount, 0) - S.sales) < 0.01, 'the rupees add up to the sales');
    assert.equal(by.salary.amount, c.salary);
    assert.equal(by.monthly.amount, c.fixed.Rent);
  }
  assert.deepEqual(per100(S, costs(1500, 700, 130, 333)).map((r) => r.key), ['profit', 'raw', 'gst', 'salary', 'monthly', 'expenses', 'wasted']);
  assert.deepEqual(per100({ ...S, sales: 0 }, null), []);
});

test('the profit name says how many dishes have no recipe', async () => {
  const { noRecipe, profitName } = await vite.ssrLoadModule('/src/hooks/useExpenses.js');
  assert.equal(profitName(['rent', noRecipe(2)], false), 'Profit so far, rent not added');
  assert.equal(profitName([noRecipe(2)], true), 'Loss so far, 2 dishes have no recipe');
  assert.equal(profitName([noRecipe(1)], false), 'Profit so far, 1 dish has no recipe');
});

test('the search forgives small spelling mistakes, and a right word stays exact', async () => {
  const { findDishes } = await vite.ssrLoadModule('/src/utils/findDish.js');
  const menu = ['Paneer Tikka', 'Kadhai Paneer', 'Veg Biryani', 'Chicken Biryani', 'Butter Chicken', 'Masala Chai', 'Dal Makhani', 'Jeera Rice', 'Vanilla Ice Cream', 'Garlic Naan', 'Margherita Pizza', 'Manchurian'].map((name) => ({ name }));
  const find = (q) => findDishes(menu, q).map((d) => d.name);
  assert.deepEqual(find('panner'), ['Paneer Tikka', 'Kadhai Paneer']);
  assert.deepEqual(find('biriyani'), ['Veg Biryani', 'Chicken Biryani']);
  assert.deepEqual(find('chiken biriyani'), ['Chicken Biryani']);
  assert.deepEqual(find('piza'), ['Margherita Pizza']);
  assert.deepEqual(find('manchuria'), ['Manchurian']);
  assert.deepEqual(find('chai'), ['Masala Chai']);
  assert.deepEqual(find('rice'), ['Jeera Rice']);
  assert.deepEqual(find('dal'), ['Dal Makhani']);
  assert.deepEqual(find('sushi'), []);
  assert.equal(find('').length, menu.length);
});

test('photos are asked for only as big as they are shown', async () => {
  const { thumb } = await vite.ssrLoadModule('/src/utils/thumb.js');
  assert.equal(thumb('https://commons.wikimedia.org/wiki/Special:FilePath/A.jpg', 250), 'https://commons.wikimedia.org/wiki/Special:FilePath/A.jpg?width=250');
  assert.equal(thumb('https://images.unsplash.com/photo-1?w=640&h=640&fit=crop&q=70&fm=jpg'), 'https://images.unsplash.com/photo-1?w=330&h=330&fit=crop&q=70&auto=format');
  for (const same of ['/api/photos/1', 'https://x.test/a.jpg?w=9', undefined]) assert.equal(thumb(same), same);
});
