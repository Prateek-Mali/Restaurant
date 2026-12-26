const { limiter, MIN } = require('../utils/limit');
const crypto = require('crypto');
const mongoose = require('mongoose');
const Reservation = require('../models/Reservation');
const Restaurant = require('../models/Restaurant');
const { getIO, kitchenRoom } = require('../config/socket');
const Table = require('../models/Table');
const MenuItem = require('../models/MenuItem');
const ActivityLog = require('../models/ActivityLog');
const { logAction } = require('../utils/activity');
const { startOfIndianDay } = require('../utils/dailySummary');
const { rateOf } = require('../utils/bills');
const { fail } = require('../utils/fail');
const { takesCollect } = require('../models/CollectOrder');
const { openRestaurant } = require('../utils/tenant');
const { oneByOne } = require('../utils/oneByOne');
const { visitorIp } = require('../utils/visitorIp');
const { roomOf, placed } = require('../utils/floorPlan');

const when = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// Only these fields, each checked; a table must belong to this restaurant.
async function clean(body, restaurantId) {
  const out = {};
  for (const f of ['name', 'phone', 'note']) {
    if (body[f] === undefined) continue;
    if (typeof body[f] !== 'string') return `${f} must be text`;
    out[f] = body[f];
  }
  if (body.people !== undefined) {
    if (!Number.isInteger(body.people) || body.people < 1 || body.people > 100) return 'People must be 1 to 100';
    out.people = body.people;
  }
  if (body.at !== undefined) {
    const at = new Date(body.at);
    if (typeof body.at !== 'string' || Number.isNaN(at.getTime())) return 'Pick a date and time';
    out.at = at;
  }
  if (body.status !== undefined) {
    if (!['requested', 'booked', 'seated', 'cancelled', 'noshow'].includes(body.status)) return 'Bad status';
    out.status = body.status;
  }
  if (body.table !== undefined) {
    if (body.table === null || body.table === '') out.table = null;
    else {
      const t = typeof body.table === 'string' && (await Table.findOne({ _id: body.table, restaurant: restaurantId }).catch(() => null));
      if (!t) return 'Table not found';
      out.table = t._id;
    }
  }
  return out;
}

const DAY = 24 * 3600 * 1000;
const dayStart = (s) => startOfIndianDay(/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? new Date(`${s}T12:00:00+05:30`) : new Date());

// GET /api/reservations?from=YYYY-MM-DD&to=YYYY-MM-DD (or ?date=) — bookings in those days (India time).
// GET /api/reservations?requests=1 — online requests still waiting for a yes/no.
async function getReservations(req, res) {
  const filter = { restaurant: req.restaurantId };
  if (req.query.requests) {
    filter.status = 'requested';
    filter.at = { $gte: new Date(Date.now() - 3 * 3600 * 1000) };
  } else {
    const from = dayStart(req.query.from || req.query.date);
    let to = new Date(dayStart(req.query.to || req.query.from || req.query.date).getTime() + DAY);
    if (to <= from || to - from > 42 * DAY) to = new Date(from.getTime() + DAY);
    filter.at = { $gte: from, $lt: to };
  }
  const list = await Reservation.find(filter).populate('table', 'tableNumber area').sort({ at: 1 }).limit(1000);
  res.json({ success: true, reservations: list });
}

// GET / PATCH /api/reservations/online — is the public "Book a table" page on?
async function getOnline(req, res) {
  const r = await Restaurant.findById(req.restaurantId).select('onlineBooking');
  res.json({ success: true, on: r?.onlineBooking === true });
}
async function setOnline(req, res) {
  const r = await Restaurant.findByIdAndUpdate(req.restaurantId, { onlineBooking: req.body?.on === true }, { returnDocument: 'after' });
  await logAction(req, 'booking.online', `Online booking turned ${r.onlineBooking ? 'ON' : 'OFF'}`);
  res.json({ success: true, on: r.onlineBooking });
}

// ---- Public "Book a table" page (no login) ----
// GET /api/reservations/public/:restaurantId
async function publicInfo(req, res) {
  const r = await openRestaurant(req.params.restaurantId);
  if (!r) return fail(res, 404, 'Restaurant not found');
  const dishes = await MenuItem.find({ restaurant: r._id, isAvailable: true }).select('name price');
  res.json({ success: true, name: r.name, address: r.address || '', phone: r.phone || '', openAt: r.openAt || '', closeAt: r.closeAt || '', gst: rateOf(r) > 0, theme: r.theme, qr: r.qrOrdering !== false, on: r.onlineBooking === true, collect: takesCollect(r), prices: Object.fromEntries(dishes.map((d) => [d.name, d.price])) });
}

// Is the restaurant open at this moment? No hours saved = always.
const inHours = (r, at) => {
  if (!r.openAt || !r.closeAt || r.openAt === r.closeAt) return true;
  const t = at.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  return r.openAt < r.closeAt ? t >= r.openAt && t < r.closeAt : t >= r.openAt || t < r.closeAt;
};
const time12 = (t) => `${+t.slice(0, 2) % 12 || 12}${t.endsWith(':00') ? '' : t.slice(2)} ${t < '12' ? 'am' : 'pm'}`;

// A booking holds its table for 90 minutes, the length drawn on the Bookings page.
const HOLD = 90 * 60 * 1000;
const heldTables = (restaurant, at) =>
  Reservation.distinct('table', { restaurant, table: { $ne: null }, status: { $in: ['requested', 'booked', 'seated'] }, at: { $gt: new Date(+at - HOLD), $lt: new Date(+at + HOLD) } });

// GET /api/reservations/public/:restaurantId/tables?at=ISO — the floor plan, and which tables are taken then.
// Never add tableId here: it is the secret inside the QR code.
async function publicTables(req, res) {
  const r = await openRestaurant(req.params.restaurantId);
  if (!r) return fail(res, 404, 'Restaurant not found');
  const at = new Date(req.query.at);
  if (typeof req.query.at !== 'string' || Number.isNaN(at.getTime())) return fail(res, 400, 'Pick a date and time');
  const [tables, held] = await Promise.all([Table.find({ restaurant: r._id }).sort({ tableNumber: 1 }), heldTables(r._id, at)]);
  const taken = new Set(held.map(String));
  const room = roomOf(r);
  // n: the table's number under the name the home page uses.
  res.json({ success: true, room, tables: placed(tables, room).map((t) => ({ ...t, n: t.tableNumber, booked: taken.has(String(t._id)) })) });
}

// POST /api/reservations/public/:restaurantId — a customer asks for a table; staff confirm it.
// ponytail: per-visitor limit kept in memory (resets on restart): 3 requests an hour.
const recent = new Map();
const lastHour = (map, ip) => (map.get(ip) || []).filter((t) => Date.now() - t < 3600 * 1000);
const asks = limiter(30, 60 * MIN); // also tries that did not become a booking
const publicRequest = (req, res) => asks(visitorIp(req)) ? fail(res, 429, 'Too many booking requests. Please call the restaurant.') : oneByOne('booking', () => takeRequest(req, res)); // or two people could both get a table;
async function takeRequest(req, res) {
  const r = await openRestaurant(req.params.restaurantId);
  if (!r) return fail(res, 404, 'Restaurant not found');
  if (!r.onlineBooking) return fail(res, 403, 'This restaurant is not taking online bookings right now. Please call them.');

  const { name, phone, people, at, note, table } = req.body || {}; // table = its _id or its number, optional
  if (typeof name !== 'string' || !name.trim()) return fail(res, 400, 'Enter your name');
  if (typeof phone !== 'string' || !/^\+?[\d\s-]{8,16}$/.test(phone.trim())) return fail(res, 400, 'Enter a valid phone number');
  if (!Number.isInteger(people) || people < 1 || people > 50) return fail(res, 400, 'People must be 1 to 50');
  if (note !== undefined && typeof note !== 'string') return fail(res, 400, 'Bad note');
  const when = new Date(at);
  if (typeof at !== 'string' || Number.isNaN(when.getTime())) return fail(res, 400, 'Pick a date and time');
  if (when < Date.now() + 30 * 60 * 1000) return fail(res, 400, 'Pick a time at least 30 minutes from now');
  if (when > Date.now() + 60 * DAY) return fail(res, 400, 'You can book up to 60 days ahead');
  if (!inHours(r, when)) return fail(res, 400, `We are open ${time12(r.openAt)} to ${time12(r.closeAt)}. Pick a time in those hours.`);

  const now = Date.now();
  const mine = lastHour(recent, visitorIp(req));
  if (mine.length >= 3) return fail(res, 429, 'Too many booking requests. Please call the restaurant.');
  const waiting = await Reservation.countDocuments({ restaurant: r._id, status: 'requested', createdAt: { $gte: new Date(now - DAY) } });
  if (waiting >= 100) return fail(res, 429, 'Too many booking requests today. Please call the restaurant.');

  // No table picked: give the smallest free one that fits. None fits or none free: staff choose.
  const held = (await heldTables(r._id, when)).map(String);
  let chosen = null;
  if (table === undefined) {
    const fits = await Table.find({ restaurant: r._id }).sort({ tableNumber: 1 });
    chosen = fits.filter((t) => (t.seats || 4) >= people && !held.includes(String(t._id))).sort((a, b) => (a.seats || 4) - (b.seats || 4))[0] || null;
  } else {
    const which = Number.isInteger(table) ? { tableNumber: table } : typeof table === 'string' && mongoose.isValidObjectId(table) && { _id: table };
    chosen = which && (await Table.findOne({ ...which, restaurant: r._id }));
    if (!chosen) return fail(res, 400, 'Table not found. Choose another table.');
    if ((chosen.seats || 4) < people) return fail(res, 400, 'That table is too small. Choose another table.');
    if (held.includes(String(chosen._id))) return fail(res, 409, 'That table was just taken. Choose another table.');
  }

  const code = crypto.randomBytes(24).toString('hex');
  const booking = await Reservation.create({ restaurant: r._id, name, phone, people, at: when, table: chosen?._id || null, note: note || '', status: 'requested', source: 'online', by: 'Online', code });
  recent.set(visitorIp(req), [...mine, now]);
  getIO().to(kitchenRoom(r._id)).emit('booking_request', { id: String(booking._id), name: booking.name, people, at: booking.at });
  res.status(201).json({ success: true, id: booking._id, code });
}

// POST /api/reservations/public/:restaurantId/:id/cancel { phone } — the customer cancels their own request.
async function publicCancel(req, res) {
  const { restaurantId, id } = req.params;
  const phone = req.body?.phone;
  if (typeof phone !== 'string' || !mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(restaurantId)) return fail(res, 400, 'Bad request');
  await cancelOwn(res, { _id: id, restaurant: restaurantId, phone: phone.trim() });
}
async function cancelOwn(res, which) {
  const b = await Reservation.findOneAndUpdate({ ...which, source: 'online', status: { $in: ['requested', 'booked'] } }, { status: 'cancelled' });
  if (!b) return fail(res, 404, 'Could not cancel this booking. Please call the restaurant.');
  await logAction({ restaurantId: b.restaurant, user: { name: 'Online' } }, 'booking.edit', `${b.name} (${when(b.at)}): cancelled by the customer`);
  res.json({ success: true });
}

// GET /api/reservations/public/booking/:code and POST …/cancel — the customer's private link.
const isCode = (c) => /^[a-f0-9]{48}$/.test(c);
async function publicBooking(req, res) {
  const b = isCode(req.params.code) && (await Reservation.findOne({ code: req.params.code }).populate('table', 'tableNumber seats area'));
  const r = b && (await openRestaurant(b.restaurant));
  if (!r) return fail(res, 404, 'Booking not found');
  const t = b.table && { _id: b.table._id, tableNumber: b.table.tableNumber, seats: b.table.seats || 4, area: b.table.area || '' };
  res.json({ success: true, restaurant: { id: r._id, name: r.name }, booking: { name: b.name, people: b.people, at: b.at, status: b.status, table: t } });
}
async function publicBookingCancel(req, res) {
  if (!isCode(req.params.code)) return fail(res, 404, 'Booking not found');
  await cancelOwn(res, { code: req.params.code });
}

// POST /api/reservations/public/:restaurantId/message { name, reach, text } — shown on the admin's Activity page.
const wrote = new Map();
async function publicMessage(req, res) {
  const r = await openRestaurant(req.params.restaurantId);
  if (!r) return fail(res, 404, 'Restaurant not found');
  const { name, reach, text } = req.body || {};
  if (![name, reach, text].every((v) => typeof v === 'string' && v.trim())) return fail(res, 400, 'Enter your name, phone or email, and message');
  if (name.length > 60 || reach.length > 80) return fail(res, 400, 'Name, phone or email is too long');
  if (text.length > 1000) return fail(res, 400, 'Message is too long (1000 letters max)');
  const mine = lastHour(wrote, visitorIp(req));
  if (mine.length >= 3) return fail(res, 429, 'Too many messages. Please call the restaurant.');
  if ((await ActivityLog.countDocuments({ restaurant: r._id, action: 'message.new', createdAt: { $gte: new Date(Date.now() - DAY) } })) >= 100) return fail(res, 429, 'Too many messages today. Please call the restaurant.');
  await ActivityLog.create({ restaurant: r._id, name: name.trim(), action: 'message.new', details: `${reach.trim()}: ${text.trim()}` });
  wrote.set(visitorIp(req), [...mine, Date.now()]);
  res.status(201).json({ success: true });
}

// POST /api/reservations
const isPast = (at) => at < Date.now() - 60 * 1000; // the minute on the clock still counts
async function createReservation(req, res) {
  const data = await clean(req.body || {}, req.restaurantId);
  if (typeof data === 'string') return fail(res, 400, data);
  if (!data.name || !data.people || !data.at) return fail(res, 400, 'Name, people, date and time are needed');
  if (isPast(data.at)) return fail(res, 400, 'This time is already over. Pick a later time.');
  delete data.status;
  const r = await Reservation.create({ ...data, restaurant: req.restaurantId, by: req.user.name });
  await logAction(req, 'booking.add', `${r.name}, ${r.people} people, ${when(r.at)}`);
  res.status(201).json({ success: true, reservation: await r.populate('table', 'tableNumber area') });
}

// PATCH /api/reservations/:id — edit, or mark seated / cancelled / no-show
async function updateReservation(req, res) {
  const data = await clean(req.body || {}, req.restaurantId);
  if (typeof data === 'string') return fail(res, 400, data);
  // Only a new time: a booking from earlier can still be marked seated or no-show.
  if (data.at && isPast(data.at) && !(await Reservation.exists({ _id: String(req.params.id), restaurant: req.restaurantId, at: data.at }).catch(() => null))) return fail(res, 400, 'This time is already over. Pick a later time.');
  const r = await Reservation.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId }, data, { returnDocument: 'after', runValidators: true })
    .populate('table', 'tableNumber area')
    .catch(() => null);
  if (!r) return fail(res, 404, 'Booking not found');
  await logAction(req, 'booking.edit', `${r.name} (${when(r.at)}): ${data.status || 'details changed'}`);
  res.json({ success: true, reservation: r });
}

module.exports = { getReservations, createReservation, updateReservation, getOnline, setOnline, publicInfo, publicTables, publicRequest, publicCancel, publicBooking, publicBookingCancel, publicMessage, inHours, time12 };
