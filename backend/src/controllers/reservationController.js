const mongoose = require('mongoose');
const Reservation = require('../models/Reservation');
const Restaurant = require('../models/Restaurant');
const { getIO, kitchenRoom } = require('../config/socket');
const Table = require('../models/Table');
const { logAction } = require('../utils/activity');
const { startOfIndianDay } = require('../utils/dailySummary');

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
  const r = await Restaurant.findByIdAndUpdate(req.restaurantId, { onlineBooking: req.body?.on === true }, { new: true });
  await logAction(req, 'booking.online', `Online booking turned ${r.onlineBooking ? 'ON' : 'OFF'}`);
  res.json({ success: true, on: r.onlineBooking });
}

// ---- Public "Book a table" page (no login) ----
async function openRestaurant(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  const r = await Restaurant.findById(id).select('name onlineBooking status paidUntil');
  return r && !r.blockReason() ? r : null;
}

// GET /api/reservations/public/:restaurantId
async function publicInfo(req, res) {
  const r = await openRestaurant(req.params.restaurantId);
  if (!r) return res.status(404).json({ success: false, message: 'Restaurant not found' });
  res.json({ success: true, name: r.name, on: r.onlineBooking === true });
}

// POST /api/reservations/public/:restaurantId — a customer asks for a table; staff confirm it.
// ponytail: per-visitor limit kept in memory (resets on restart): 3 requests an hour.
const recent = new Map();
async function publicRequest(req, res) {
  const r = await openRestaurant(req.params.restaurantId);
  if (!r) return res.status(404).json({ success: false, message: 'Restaurant not found' });
  if (!r.onlineBooking) return res.status(403).json({ success: false, message: 'This restaurant is not taking online bookings right now. Please call them.' });

  const { name, phone, people, at, note } = req.body || {};
  if (typeof name !== 'string' || !name.trim()) return res.status(400).json({ success: false, message: 'Enter your name' });
  if (typeof phone !== 'string' || !/^\+?[\d\s-]{8,16}$/.test(phone.trim())) return res.status(400).json({ success: false, message: 'Enter a valid phone number' });
  if (!Number.isInteger(people) || people < 1 || people > 50) return res.status(400).json({ success: false, message: 'People must be 1 to 50' });
  if (note !== undefined && typeof note !== 'string') return res.status(400).json({ success: false, message: 'Bad note' });
  const when = new Date(at);
  if (typeof at !== 'string' || Number.isNaN(when.getTime())) return res.status(400).json({ success: false, message: 'Pick a date and time' });
  if (when < Date.now() + 30 * 60 * 1000) return res.status(400).json({ success: false, message: 'Pick a time at least 30 minutes from now' });
  if (when > Date.now() + 60 * DAY) return res.status(400).json({ success: false, message: 'You can book up to 60 days ahead' });

  const now = Date.now();
  const mine = (recent.get(req.ip) || []).filter((t) => now - t < 3600 * 1000);
  if (mine.length >= 3) return res.status(429).json({ success: false, message: 'Too many booking requests. Please call the restaurant.' });
  const waiting = await Reservation.countDocuments({ restaurant: r._id, status: 'requested', createdAt: { $gte: new Date(now - DAY) } });
  if (waiting >= 100) return res.status(429).json({ success: false, message: 'Too many booking requests today. Please call the restaurant.' });

  const booking = await Reservation.create({ restaurant: r._id, name, phone, people, at: when, note: note || '', status: 'requested', source: 'online', by: 'Online' });
  recent.set(req.ip, [...mine, now]);
  getIO().to(kitchenRoom(r._id)).emit('booking_request', { id: String(booking._id), name: booking.name, people, at: booking.at });
  res.status(201).json({ success: true });
}

// POST /api/reservations
async function createReservation(req, res) {
  const data = await clean(req.body || {}, req.restaurantId);
  if (typeof data === 'string') return res.status(400).json({ success: false, message: data });
  if (!data.name || !data.people || !data.at) return res.status(400).json({ success: false, message: 'Name, people, date and time are needed' });
  delete data.status;
  const r = await Reservation.create({ ...data, restaurant: req.restaurantId, by: req.user.name });
  await logAction(req, 'booking.add', `${r.name}, ${r.people} people, ${when(r.at)}`);
  res.status(201).json({ success: true, reservation: await r.populate('table', 'tableNumber area') });
}

// PATCH /api/reservations/:id — edit, or mark seated / cancelled / no-show
async function updateReservation(req, res) {
  const data = await clean(req.body || {}, req.restaurantId);
  if (typeof data === 'string') return res.status(400).json({ success: false, message: data });
  const r = await Reservation.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId }, data, { new: true, runValidators: true })
    .populate('table', 'tableNumber area')
    .catch(() => null);
  if (!r) return res.status(404).json({ success: false, message: 'Booking not found' });
  await logAction(req, 'booking.edit', `${r.name} (${when(r.at)}): ${data.status || 'details changed'}`);
  res.json({ success: true, reservation: r });
}

module.exports = { getReservations, createReservation, updateReservation, getOnline, setOnline, publicInfo, publicRequest };
