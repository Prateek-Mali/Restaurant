import orderService from '../services/orderService';

// Staff orders that work without internet. Every order is saved on this phone first, then sent;
// it leaves the phone only when the server has it. Its own id (clientId) lets the server skip repeats.
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const queueKey = (rid) => `owQueue:${rid}`;
const HOLD_MS = 60 * 60000; // older than this: ask first, the table may be long gone

export const waitingOrders = (rid) => read(queueKey(rid), []);
export const isOld = (o) => !o.sendAnyway && Date.now() - new Date(o.madeAt) > HOLD_MS;
export function changeOrders(rid, fn) {
  localStorage.setItem(queueKey(rid), JSON.stringify(fn(waitingOrders(rid))));
  window.dispatchEvent(new Event('owQueue'));
}
export const removeOrder = (rid, id) => changeOrders(rid, (q) => q.filter((o) => o.clientId !== id));
export const patchOrder = (rid, id, patch) => changeOrders(rid, (q) => q.map((o) => (o.clientId === id ? { ...o, ...patch } : o)));

const busy = new Set();
// Returns 'sent', 'waiting' (stays on the phone, tried again), or { refused: message }.
async function sendOne(rid, o) {
  if (busy.has(o.clientId) || !navigator.onLine) return 'waiting';
  busy.add(o.clientId);
  try {
    // A slow server may still save it after 12 s; the next try then just gets the same order back.
    await orderService.placeOrder({ tableId: o.tableId, items: o.items, clientId: o.clientId, madeAt: o.madeAt }, { timeout: 12000 });
    removeOrder(rid, o.clientId);
    return 'sent';
  } catch (err) {
    const status = err.response?.status;
    if (status === 401) patchOrder(rid, o.clientId, { note: 'Sign out and sign in again to send it.' });
    if (!status || status === 401 || status >= 500) return 'waiting';
    return { refused: err.response.data?.message || 'The server did not accept this order', again: status === 429 };
  } finally {
    busy.delete(o.clientId);
  }
}

// The order screen's "Send to kitchen". A refusal comes back to that screen, so the waiter can fix it there.
export async function sendOrder(rid, order) {
  const id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  const o = { ...order, clientId: id, madeAt: new Date().toISOString() };
  changeOrders(rid, (q) => [...q, o]);
  const result = await sendOne(rid, o);
  if (result.refused) removeOrder(rid, id);
  return result;
}

export async function sendWaiting(rid) {
  for (const o of waitingOrders(rid)) {
    if (o.error || isOld(o)) continue;
    const result = await sendOne(rid, o);
    if (result.refused && !result.again) patchOrder(rid, o.clientId, { error: result.refused });
  }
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
