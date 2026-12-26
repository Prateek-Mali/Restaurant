import orderService from '../services/orderService';
import { formatCurrency } from './formatCurrency';

// Staff orders and table bills that work without internet. Each is saved on this device first, then sent;
// it leaves the device only when the server has it. Its own id (clientId) lets the server skip repeats.
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const HOLD_MS = 60 * 60000; // older than this: ask first, the table may be long gone
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);

// Two lists on this device, per restaurant: orders for the kitchen, and paid table bills.
const listOf = (name) => {
  const all = (rid) => read(`${name}:${rid}`, []);
  const change = (rid, fn) => {
    localStorage.setItem(`${name}:${rid}`, JSON.stringify(fn(all(rid))));
    window.dispatchEvent(new Event('owQueue'));
  };
  return {
    all,
    add: (rid, x) => change(rid, (q) => [...q, x]),
    remove: (rid, id) => change(rid, (q) => q.filter((x) => x.clientId !== id)),
    patch: (rid, id, patch) => change(rid, (q) => q.map((x) => (x.clientId === id ? { ...x, ...patch } : x))),
  };
};
export const orderList = listOf('owQueue');
export const billList = listOf('owBills');
// Just being sent: the button says Sending…, nothing else, until it fails or takes over 5 seconds.
const SLOW_MS = 5000;
export const isSending = (o) => navigator.onLine && !o.failed && !o.error && Date.now() - new Date(o.madeAt) < SLOW_MS;
export const isOld = (o) => !o.sendAnyway && Date.now() - new Date(o.madeAt) > HOLD_MS;

// The network failed: no answer at all, or only the host's page that the server can't be reached.
export const noAnswer = (err) => !err.response || [502, 503, 504].includes(err.response.status);
export const discountAbout = (table, off, total) => (off > 0 ? `${table}: ${formatCurrency(off)} discount on a bill of ${formatCurrency(total)}` : `${table}: ${formatCurrency(total)}`);

const busy = new Set();
// Returns { sent: reply }, {} (stays on the device, tried again), or { refused: message }.
async function sendOne(list, rid, x, post, config) {
  if (busy.has(x.clientId) || !navigator.onLine) return {};
  busy.add(x.clientId);
  try {
    // A slow server may still save it after 12 s; the next try then just gets the same reply back.
    const sent = await post(x, { timeout: 12000, ...config });
    list.remove(rid, x.clientId);
    return { sent };
  } catch (err) {
    const status = err.response?.status;
    if (status === 401) list.patch(rid, x.clientId, { note: 'Sign out and sign in again to send it.' });
    if (!status || status === 401 || status >= 500) {
      list.patch(rid, x.clientId, { failed: true });
      return {};
    }
    return { refused: err.response.data?.message || 'The server did not accept it', again: status === 429 };
  } finally {
    busy.delete(x.clientId);
  }
}
const postOrder = (o, config) => orderService.placeOrder({ tableId: o.tableId, items: o.items, clientId: o.clientId, madeAt: o.madeAt, kitchenTold: o.given }, config);
const postBill = (b, config) => orderService.checkoutTable(b.table._id, b.body, config);

// Saved on the device first, then sent. A refusal comes back to the screen, so it can be fixed there.
async function sendNew(list, rid, x, post) {
  list.add(rid, x);
  const result = await sendOne(list, rid, x, post);
  if (result.refused) list.remove(rid, x.clientId);
  return result;
}
export const sendOrder = (rid, order) => sendNew(orderList, rid, { ...order, clientId: newId(), madeAt: new Date().toISOString() }, postOrder);

const needsOrders = (rid, b) => orderList.all(rid).some((o) => b.body.clientIds.includes(o.clientId));
// Straight to the server, so the bill stays open on the screen until it is saved. Returns { sent }, or { refused: why }.
// Only when the network fails it is kept on this device, with a paper number: { offline: the bill to print }.
export async function sendBill(rid, { table, orders, payable, discount, payMode, payments, guests, guestPhone, print, about }) {
  const clientId = newId();
  const body = { orderIds: orders.filter((o) => !o.waiting).map((o) => o._id), clientIds: orders.filter((o) => o.waiting).map((o) => o._id), discount, payMode, payments, guests, guestPhone, clientId, printedTotal: payable };
  // Orders of this bill that are still on this device go up first, however old they are.
  body.clientIds.forEach((id) => orderList.patch(rid, id, { sendAnyway: true }));
  if (body.clientIds.length) await sendWaiting(rid);
  const refusedOrder = orderList.all(rid).find((x) => x.error && body.clientIds.includes(x.clientId));
  if (refusedOrder) return { refused: `An order on this bill was not accepted: ${refusedOrder.error} Correct that order first.` };
  const b = { clientId, table, body, payable, payMode, payments, madeAt: new Date().toISOString() };
  if (navigator.onLine && !needsOrders(rid, b)) {
    try {
      // A slow server may still save it after 12 s: sent again later with the same id, it is saved once.
      return { sent: await postBill(b, { timeout: 12000, about }) };
    } catch (err) {
      if (!noAnswer(err)) return { refused: err.response.data?.message || 'The server could not save this bill. Please try again.' };
    }
  }
  const offlineNo = nextOfflineNo();
  billList.add(rid, { ...b, offlineNo, body: { ...body, offlineNo, madeAt: b.madeAt } }); // the time it was paid, not the time it is sent
  return { offline: { ...print, billNo: offlineNo, date: b.madeAt } };
}

// asked: the id of the bill whose Try again was tapped. Only that one may open the box for a big discount.
export async function sendWaiting(rid, asked) {
  for (const o of orderList.all(rid)) {
    if (o.error || isOld(o)) continue;
    const result = await sendOne(orderList, rid, o, postOrder);
    if (result.refused && !result.again) orderList.patch(rid, o.clientId, { error: result.refused });
  }
  if (busy.has('bills')) return; // still asking for the PIN
  busy.add('bills');
  let pin; // typed once for all waiting bills
  try {
    for (const b of billList.all(rid)) {
      if (b.error || needsOrders(rid, b)) continue;
      const result = await sendOne(billList, rid, b, postBill, { headers: pin && { 'X-Pay-Pin': pin }, onPin: (p) => { pin = p; }, about: b.clientId === asked ? `Table ${b.table.tableNumber}: ${formatCurrency(b.payable)}` : undefined });
      if (result.refused) billList.patch(rid, b.clientId, { error: result.refused });
    }
  } finally {
    busy.delete('bills');
  }
}

// Bill numbers on paper while offline: this device's own series, e.g. OFF-K7Q-0004 (Quick bill uses it too).
export function nextOfflineNo() {
  let device = localStorage.getItem('qbDevice');
  if (!device) {
    device = Math.random().toString(36).slice(2, 5).toUpperCase();
    localStorage.setItem('qbDevice', device);
  }
  const n = Number(localStorage.getItem('qbSeq') || 0) + 1;
  localStorage.setItem('qbSeq', String(n));
  return `OFF-${device}-${String(n).padStart(4, '0')}`;
}

// Last seen tables, their open orders, and one menu per area (areas can have their own prices).
const seenKey = (rid) => `owSeen:${rid}`;
export const seen = (rid) => ({ tables: [], tabs: {}, menus: {}, ...read(seenKey(rid), {}) });
export function remember(rid, part) {
  const old = seen(rid);
  try {
    localStorage.setItem(seenKey(rid), JSON.stringify({ ...old, ...part, menus: { ...old.menus, ...part.menus } }));
  } catch {
    /* phone storage full: works online as before */
  }
}
