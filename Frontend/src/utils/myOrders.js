// The orders to collect made in this browser, newest first: only their secret codes are kept, the rest comes from the server.
// ponytail: another phone or a cleared browser starts empty; a history that follows the customer needs a login by OTP.
const KEEP = 20;
const key = (restaurantId) => `myOrders:${restaurantId}`;

export function myOrders(restaurantId) {
  try {
    const codes = JSON.parse(localStorage.getItem(key(restaurantId)));
    return Array.isArray(codes) ? codes : [];
  } catch {
    return []; // storage is blocked
  }
}
function save(restaurantId, codes) {
  try { localStorage.setItem(key(restaurantId), JSON.stringify(codes.slice(0, KEEP))); } catch { /* storage is blocked: the link still works */ }
}
export function rememberOrder(restaurantId, code) {
  const codes = myOrders(restaurantId);
  if (!codes.includes(code)) save(restaurantId, [code, ...codes]);
}
export const forgetOrders = (restaurantId, gone) => save(restaurantId, myOrders(restaurantId).filter((c) => !gone.includes(c)));

// What the customer reads for each step: [title, line].
export const STEP = {
  unpaid: ['Pay to place your order', ''],
  sent: ['Checking your payment', 'The restaurant will check it and call you to confirm. Please answer the call.'],
  confirmed: ['Order confirmed', 'Your payment is received. We start cooking in time for you.'],
  cooking: ['Your food is being made', ''],
  ready: ['Your order is ready', 'Come and collect it at the counter.'],
  collected: ['Collected', 'Enjoy your meal.'],
  cancelled: ['Order cancelled', ''],
};
export const DONE = ['collected', 'cancelled'];
