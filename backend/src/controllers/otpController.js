const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const Restaurant = require('../models/Restaurant');
const Settings = require('../models/Settings');
const { resolveTableContext } = require('../utils/tenant');
const { logAction } = require('../utils/activity');
const { visitorIp } = require('../utils/visitorIp');
const { fail } = require('../utils/fail');

// Customer's mobile number checked with a one-time code (OTP) before the first order.
// FAST2SMS_KEY set: a real SMS goes out (paid, per message).
// Test number + test code saved by the super admin (Plans & settings): that one number gets that fixed code and no SMS. For demos.
// Neither set: the check cannot be turned on, and is skipped if it was on.
const LIFE = 5 * 60 * 1000;
const WAIT = 30 * 1000; // between two codes to one number
const WINDOW = 10 * 60 * 1000;
const SENDS = 5; // codes to one number in WINDOW
const VISITOR_SENDS = 60; // from one internet address in WINDOW: guests share the Wi-Fi
const TRIES = 5; // wrong tries per code

const tenDigits = (v) => (typeof v === 'string' ? v.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '') : '');
const isMobile = (p) => /^[6-9]\d{9}$/.test(p);
// { phone, code } or null when the super admin has not filled in both.
async function testLogin() {
  const { otpTestPhone: phone, otpTestCode: code } = await Settings.load();
  return phone && code ? { phone, code } : null;
}
const otpMode = async () => (process.env.FAST2SMS_KEY ? 'live' : (await testLogin()) ? 'test' : 'off');

// ponytail: kept in memory like the other limits, so a restart asks for a new code; move to the database with several servers.
const codes = new Map(); // '<restaurant>:<phone>' → { code, until, wrong }
const sends = new Map(); // 'p:<phone>' or 'ip:<address>' → times
const recent = (key) => (sends.get(key) || []).filter((t) => Date.now() - t < WINDOW);

// Fast2SMS "OTP" route. Written from their API format; not tried with a real key yet.
async function sendSms(phone, code) {
  const r = await fetch('https://www.fast2sms.com/dev/bulkV2', {
    method: 'POST',
    headers: { authorization: process.env.FAST2SMS_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ route: 'otp', variables_values: code, numbers: phone }),
    signal: AbortSignal.timeout(10000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || body.return !== true) throw new Error(`SMS not sent (${r.status})`);
}

// POST /api/tables/resolve/:tableId/otp { phone } — public
async function sendOtp(req, res) {
  const { restaurant } = await resolveTableContext(req.params.tableId);
  const phone = tenDigits(req.body?.phone);
  if (!isMobile(phone)) return fail(res, 400, 'Enter a 10-digit mobile number');
  if (!restaurant.askOtp) return fail(res, 400, 'This restaurant does not ask for a mobile number');

  const demo = await testLogin();
  const test = phone === demo?.phone;
  if (!test && !process.env.FAST2SMS_KEY) return res.status(503).json({ success: false, code: 'SMS_OFF', message: 'Test mode: SMS is not connected yet, so only the test number works.' });

  const [mine, visitor] = [`p:${phone}`, `ip:${visitorIp(req)}`];
  const last = recent(mine);
  const left = last.length ? Math.ceil((last[last.length - 1] + WAIT - Date.now()) / 1000) : 0;
  if (left > 0) return fail(res, 429, `Please wait ${left} seconds before asking for a new code`);
  if ((!test && last.length >= SENDS) || recent(visitor).length >= VISITOR_SENDS) return fail(res, 429, 'Too many codes asked. Please wait 10 minutes or ask a waiter.');
  if (sends.size > 10000) sends.clear(); // keep memory small under a flood
  if (codes.size > 10000) codes.clear();
  [mine, visitor].forEach((k) => sends.set(k, [...recent(k), Date.now()]));

  const code = test ? demo.code : String(crypto.randomInt(1e6)).padStart(6, '0');
  if (!test) {
    try {
      await sendSms(phone, code);
    } catch (err) {
      console.error(err.message);
      return fail(res, 502, 'Could not send the SMS. Please try again or ask a waiter.');
    }
  }
  codes.set(`${restaurant._id}:${phone}`, { code, until: Date.now() + LIFE, wrong: 0 });
  res.json({ success: true, test });
}

// The proof a phone keeps for 30 days. Without an SMS key (demo) it is good for 2 minutes and the page
// uses it for one order, so the number is asked every time. Its own secret, so it can never be used as a staff login.
const secret = () => `${process.env.JWT_SECRET}:guest-phone`;

// POST /api/tables/resolve/:tableId/otp/check { phone, code } — public
async function checkOtp(req, res) {
  const { restaurant } = await resolveTableContext(req.params.tableId);
  const phone = tenDigits(req.body?.phone);
  const key = `${restaurant._id}:${phone}`;
  const saved = codes.get(key);
  if (!saved || saved.until < Date.now()) {
    codes.delete(key);
    return fail(res, 400, 'This code has expired. Please ask for a new one.');
  }
  if (saved.wrong >= TRIES) return fail(res, 429, 'Too many wrong codes. Please ask for a new one.');
  if (req.body?.code !== saved.code) {
    saved.wrong += 1;
    return fail(res, 400, saved.wrong >= TRIES ? 'Too many wrong codes. Please ask for a new one.' : 'Wrong code. Please check it and try again.');
  }
  codes.delete(key); // works once
  res.json({ success: true, phoneToken: jwt.sign({ phone, r: String(restaurant._id) }, secret(), { expiresIn: '30d' }) });
}

// Must a customer of this restaurant show a checked number?
const needsPhone = async (restaurant) => Boolean(restaurant.askOtp) && (await otpMode()) !== 'off';

// The checked number in a phone's proof, or null (missing, changed, too old, or from another restaurant).
function provenPhone(restaurant, token) {
  try {
    const { phone, r } = jwt.verify(token, secret(), { maxAge: process.env.FAST2SMS_KEY ? '30d' : '2m' });
    return r === String(restaurant._id) ? phone : null;
  } catch {
    return null;
  }
}

// GET / PATCH /api/tables/phone-check { on } — admin
async function getPhoneCheck(req, res) {
  const r = await Restaurant.findById(req.restaurantId).select('askOtp');
  res.json({ success: true, on: Boolean(r.askOtp), mode: await otpMode() });
}
async function setPhoneCheck(req, res) {
  const on = Boolean(req.body?.on);
  const mode = await otpMode();
  if (on && mode === 'off') return fail(res, 400, 'Connect an SMS company first. Without it, customers could not get their code.');
  await Restaurant.updateOne({ _id: req.restaurantId }, { askOtp: on });
  await logAction(req, 'qr.phone', `Mobile number check (OTP) turned ${on ? 'ON' : 'OFF'}`);
  res.json({ success: true, on, mode });
}

module.exports = { sendOtp, checkOtp, needsPhone, provenPhone, getPhoneCheck, setPhoneCheck };
