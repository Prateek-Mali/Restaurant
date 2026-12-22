const Reservation = require('../models/Reservation');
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
    if (!['booked', 'seated', 'cancelled', 'noshow'].includes(body.status)) return 'Bad status';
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

// GET /api/reservations?date=YYYY-MM-DD — that day's bookings (India time), by time. Default today.
async function getReservations(req, res) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? new Date(`${req.query.date}T12:00:00+05:30`) : new Date();
  const start = startOfIndianDay(day);
  const end = new Date(start.getTime() + 24 * 3600 * 1000);
  const list = await Reservation.find({ restaurant: req.restaurantId, at: { $gte: start, $lt: end } })
    .populate('table', 'tableNumber area')
    .sort({ at: 1 });
  res.json({ success: true, reservations: list });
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

module.exports = { getReservations, createReservation, updateReservation };
