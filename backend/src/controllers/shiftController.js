const Restaurant = require('../models/Restaurant');
const Shift = require('../models/Shift');
const User = require('../models/User');
const { logAction } = require('../utils/activity');
const { fail } = require('../utils/fail');
const { oneByOne } = require('../utils/oneByOne');
const { metresBetween } = require('../utils/tenant');

const HOUR = 3600 * 1000;
const LONGEST = 16 * HOUR; // open longer than this = End work was forgotten
const openOf = (req) => Shift.findOne({ user: req.user._id, restaurant: req.restaurantId, outAt: null, inAt: { $gt: new Date(Date.now() - LONGEST) } }).sort({ inAt: -1 });
const mine = (s) => (s ? { inAt: s.inAt } : null); // the distance is for the admin only
const said = (at) => at.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Metres from the restaurant's saved spot, when both are known.
async function awayOf(req) {
  const { lat, lng } = req.body?.location || {};
  if (![lat, lng].every(Number.isFinite)) return undefined;
  const r = await Restaurant.findById(req.restaurantId).select('geoLat geoLng');
  return r?.geoLat == null ? undefined : Math.round(metresBetween(r.geoLat, r.geoLng, lat, lng));
}

// GET /api/shifts/me, POST /api/shifts/start and /stop { location? } — any staff login, only for itself. The time is the server's.
// No shift in the answer at all = the admin has attendance off, so the screen shows no bar.
const isOn = async (req) => (await Restaurant.findById(req.restaurantId).select('attendance'))?.attendance === true;
async function getMine(req, res) {
  res.json({ success: true, shift: (await isOn(req)) ? mine(await openOf(req)) : undefined });
}
const start = (req, res) => oneByOne(`shift:${req.user._id}`, async () => { // a double tap starts one shift
  if (!(await isOn(req))) return fail(res, 403, 'Attendance is turned off. Refresh the page.');
  const s = (await openOf(req)) || (await Shift.create({ restaurant: req.restaurantId, user: req.user._id, name: req.user.name, inAt: new Date(), inAway: await awayOf(req) }));
  res.json({ success: true, shift: mine(s) });
});
const stop = (req, res) => oneByOne(`shift:${req.user._id}`, async () => {
  const s = await openOf(req);
  if (s) {
    s.outAt = new Date();
    s.outAway = await awayOf(req);
    await s.save();
  }
  res.json({ success: true, shift: null });
});

// GET / PATCH /api/shifts/on { on } — admin: the switch. Turning it off ends the work that is still running.
async function getOn(req, res) {
  res.json({ success: true, on: await isOn(req) });
}
async function setOn(req, res) {
  const on = req.body?.on === true;
  await Restaurant.updateOne({ _id: req.restaurantId }, { attendance: on });
  if (!on) await Shift.updateMany({ restaurant: req.restaurantId, outAt: null, inAt: { $gt: new Date(Date.now() - LONGEST) } }, { outAt: new Date(), fixedBy: req.user.name });
  await logAction(req, 'staff.attendance', `Attendance turned ${on ? 'ON' : 'OFF'}`);
  res.json({ success: true, on });
}

// GET /api/shifts?month=2026-12 — admin. A shift belongs to the day it started (India time).
async function list(req, res) {
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month) ? req.query.month : new Date(Date.now() + 5.5 * HOUR).toISOString().slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const firstOf = (n) => new Date(Date.UTC(y, n, 1) - 5.5 * HOUR);
  const [shifts, staff] = await Promise.all([
    Shift.find({ restaurant: req.restaurantId, inAt: { $gte: firstOf(m - 1), $lt: firstOf(m) } }).sort({ inAt: -1 }).limit(3000),
    User.find({ restaurant: req.restaurantId }).select('name role').sort({ name: 1 }),
  ]);
  res.json({ success: true, month, shifts, staff: staff.map((u) => ({ id: u._id, name: u.name, role: u.role })) });
}

// The times an admin typed. Gives back { inAt, outAt } or a message.
function readTimes({ inAt, outAt }) {
  if (typeof inAt !== 'string' || (outAt != null && typeof outAt !== 'string')) return 'Enter the start time';
  const a = new Date(inAt);
  const b = outAt ? new Date(outAt) : null;
  if (Number.isNaN(+a) || (b && Number.isNaN(+b))) return 'Enter a correct date and time';
  if (Math.max(a, b || 0) > Date.now() + 60000) return 'This time has not come yet';
  if (b && b <= a) return 'The end must be after the start';
  if (b && b - a > 24 * HOUR) return 'One shift can be up to 24 hours';
  return { inAt: a, outAt: b };
}

// POST /api/shifts { user, inAt, outAt } and PATCH /api/shifts/:id { inAt, outAt } — admin: someone forgot the button.
async function add(req, res) {
  const { user } = req.body || {};
  const who = typeof user === 'string' && (await User.findOne({ _id: user, restaurant: req.restaurantId }).catch(() => null));
  if (!who) return fail(res, 400, 'Choose a staff member');
  const times = readTimes(req.body);
  if (typeof times === 'string') return fail(res, 400, times);
  if (!times.outAt) return fail(res, 400, 'Enter the end time');
  const s = await Shift.create({ ...times, restaurant: req.restaurantId, user: who._id, name: who.name, fixedBy: req.user.name });
  await logAction(req, 'staff.shift', `Added work time of ${s.name}: ${said(s.inAt)} to ${said(s.outAt)}`);
  res.status(201).json({ success: true, shift: s });
}
async function update(req, res) {
  const times = readTimes(req.body || {});
  if (typeof times === 'string') return fail(res, 400, times);
  const s = await Shift.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId }, { ...times, fixedBy: req.user.name }, { returnDocument: 'before' }).catch(() => null);
  if (!s) return fail(res, 404, 'Work time not found');
  await logAction(req, 'staff.shift', `Changed work time of ${s.name}: was ${said(s.inAt)} to ${s.outAt ? said(s.outAt) : 'not ended'}, now ${said(times.inAt)} to ${times.outAt ? said(times.outAt) : 'not ended'}`);
  res.json({ success: true });
}
async function remove(req, res) {
  const s = await Shift.findOneAndDelete({ _id: req.params.id, restaurant: req.restaurantId }).catch(() => null);
  if (!s) return fail(res, 404, 'Work time not found');
  await logAction(req, 'staff.shift', `Removed work time of ${s.name}: ${said(s.inAt)} to ${s.outAt ? said(s.outAt) : 'not ended'}`);
  res.json({ success: true });
}

module.exports = { getOn, setOn, getMine, start, stop, list, add, update, remove };
