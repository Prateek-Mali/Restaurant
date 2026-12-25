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

// true: go on. false: the answer is already sent. The app then asks for the PIN and sends the same request again with it.
async function pinOk(req, res) {
  const { payPin } = (await User.findById(req.user._id).select('+payPin')) || {};
  if (!payPin) return true;
  const pin = req.get('x-pay-pin');
  if (!pin) return refuse(res, 403, 'PIN_NEEDED', 'Not saved: enter your payment PIN.');

  const key = String(req.user._id);
  const recent = (wrong.get(key) || []).filter((t) => Date.now() - t < WAIT);
  if (recent.length >= TRIES) return refuse(res, 429, 'PIN_LOCKED', 'Too many wrong PINs. Wait 15 minutes, or ask another staff member to do it.');
  const now = Date.now();
  wrong.set(key, [...recent, now]); // counted before the check, so many guesses at once don't slip through
  if (!(await bcrypt.compare(pin, payPin))) {
    if (recent.length + 1 === TRIES) await logAction(req, 'blocked.pin', `${req.user.name}: ${TRIES} wrong payment PINs, locked for 15 minutes`);
    return refuse(res, 403, 'PIN_WRONG', 'Not saved: that PIN is not right.');
  }
  wrong.delete(key);
  return true;
}

const needPin = async (req, res, next) => { if (await pinOk(req, res)) next(); };

// What is wrong with a new PIN, or null.
function pinProblem(pin) {
  if (typeof pin !== 'string' || !/^\d{4,6}$/.test(pin)) return 'The PIN needs 4 to 6 digits';
  if (/^(\d)\1+$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'That PIN is too easy to guess. Pick another one';
  return null;
}
const hashPin = (pin) => bcrypt.hash(pin, 10);

module.exports = { pinOk, needPin, pinProblem, hashPin };
