// The payment PIN: a staff member's own 4 to 6 digits, asked every time money is confirmed. So a guest who picks up
// an unlocked staff phone can't mark a bill as paid. The admin sets it in Staff; a login without one works as before.
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { logAction } = require('./activity');

const TRIES = 5;
const WAIT = 15 * 60 * 1000;
const wrong = new Map(); // user id → times of wrong PINs. ponytail: in memory, fine for one server

const refuse = (res, status, code, message) => {
  res.status(status).json({ success: false, code, message });
  return false;
};

// Checks a PIN, five tries in 15 minutes. right: does it fit? key: whose tries. Gives 'ok', 'wrong', 'last' (now locked) or 'locked'.
async function tryPin(key, right) {
  const recent = (wrong.get(key) || []).filter((t) => Date.now() - t < WAIT);
  if (recent.length >= TRIES) return 'locked';
  wrong.set(key, [...recent, Date.now()]); // counted before the check, so many guesses at once don't slip through
  if (!(await right())) return recent.length + 1 === TRIES ? 'last' : 'wrong';
  wrong.delete(key);
  return 'ok';
}

// true: go on. false: the answer is already sent. The app then asks for the PIN and sends the same request again with it.
async function pinOk(req, res) {
  const { payPin } = (await User.findById(req.user._id).select('+payPin')) || {};
  if (!payPin) return true;
  const pin = req.get('x-pay-pin');
  if (!pin) return refuse(res, 403, 'PIN_NEEDED', 'Not saved: enter your payment PIN.');

  const found = await tryPin(String(req.user._id), () => bcrypt.compare(pin, payPin));
  if (found === 'ok') return true;
  if (found === 'locked') return refuse(res, 429, 'PIN_LOCKED', 'Too many wrong PINs. Wait 15 minutes, or ask another staff member to do it.');
  if (found === 'last') await logAction(req, 'blocked.pin', `${req.user.name}: ${TRIES} wrong payment PINs, locked for 15 minutes`);
  return refuse(res, 403, 'PIN_WRONG', 'Not saved: that PIN is not right.');
}

// A discount above the admin's limit (discountLimit on the restaurant, in percent) needs a reason and an admin's payment PIN.
// The app gets APPROVAL_NEEDED, asks, and sends the same bill again with both. Gives {} (nothing needed),
// { reason, by }, or { refused: { status, body } }.
const DISCOUNT_LIMIT = 50; // until the admin sets one
async function approveDiscount(req, discount, total, limit = DISCOUNT_LIMIT) {
  if (discount <= (total * (limit ?? DISCOUNT_LIMIT)) / 100 + 0.005) return {};
  const no = (status, code, message) => ({ refused: { status, body: { success: false, code, message, pin: req.user.role !== 'admin' } } });
  const above = `A discount above ${limit ?? DISCOUNT_LIMIT}%`;
  let reason = '';
  try { reason = decodeURIComponent(req.get('x-discount-reason') || '').trim().slice(0, 200); } catch { /* not a text of ours */ }
  if (req.user.role === 'admin') return reason.length < 3 ? no(403, 'APPROVAL_NEEDED', `Not saved: ${above.toLowerCase()} needs a reason.`) : { reason, by: req.user.name }; // their own PIN was asked before this
  const mine = req.restaurantId;
  const admins = await User.find({ role: 'admin', active: true, $or: [{ restaurant: mine }, { outlets: mine }], payPin: { $type: 'string' } }).select('+payPin name');
  if (!admins.length) return no(403, 'APPROVAL_ADMIN', `Not saved: ${above.toLowerCase()} can only be given by the admin. To approve it here, the admin first sets a payment PIN in Staff.`);
  const pin = req.get('x-admin-pin');
  if (!pin || reason.length < 3) return no(403, 'APPROVAL_NEEDED', `Not saved: ${above.toLowerCase()} needs a reason and the admin's PIN.`);
  let by;
  const found = await tryPin(`discount:${req.user._id}`, async () => {
    for (const a of admins) if (await bcrypt.compare(pin, a.payPin)) { by = a.name; return true; }
    return false;
  });
  if (found === 'ok') return { reason, by };
  if (found === 'locked') return no(429, 'APPROVAL_LOCKED', 'Too many wrong PINs. Wait 15 minutes, or let the admin give this discount.');
  if (found === 'last') await logAction(req, 'blocked.pin', `${req.user.name}: ${TRIES} wrong admin PINs for a discount, locked for 15 minutes`);
  return no(403, 'APPROVAL_WRONG', "Not saved: that is not the admin's PIN.");
}

const needPin = async (req, res, next) => { if (await pinOk(req, res)) next(); };

// What is wrong with a new PIN, or null.
function pinProblem(pin) {
  if (typeof pin !== 'string' || !/^\d{4,6}$/.test(pin)) return 'The PIN needs 4 to 6 digits';
  if (/^(\d)\1+$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'That PIN is too easy to guess. Pick another one';
  return null;
}
const hashPin = (pin) => bcrypt.hash(pin, 10);

module.exports = { approveDiscount, DISCOUNT_LIMIT, pinOk, needPin, pinProblem, hashPin };
