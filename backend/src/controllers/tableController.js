const { logAction } = require('../utils/activity');
const Restaurant = require('../models/Restaurant');
const { randomUUID } = require('crypto');
const Table = require('../models/Table');
const Order = require('../models/Order');
const Reservation = require('../models/Reservation');
const ActivityLog = require('../models/ActivityLog');
const { generateTableQR } = require('../utils/generateQR');
const { resolveTableContext, locationOn, locationProblem } = require('../utils/tenant');
const { getIO, kitchenRoom } = require('../config/socket');
const { WAITER_CALL } = require('../sockets/orderEvents');
const { rateOf } = require('../utils/bills');
const { fail } = require('../utils/fail');
const { upiPay } = require('../utils/upi');
const { W, H, PARTS, blocker, roomOf, placed } = require('../utils/floorPlan');

// GET / PATCH /api/tables/location — the restaurant's spot for the location check (admin).
// PATCH { lat, lng, radius } to set, { off: true } to turn the check off, { on: true } to turn it on again at the saved spot.
async function getLocation(req, res) {
  const r = await Restaurant.findById(req.restaurantId).select('geoLat geoLng geoRadius geoOff');
  res.json({ success: true, on: locationOn(r), lat: r.geoLat, lng: r.geoLng, radius: r.geoRadius || 100 });
}
async function setLocation(req, res) {
  const { lat, lng, radius, off, on } = req.body || {};
  let update;
  if (off === true) update = { geoOff: true };
  else if (on === true) {
    if (!(await Restaurant.exists({ _id: req.restaurantId, geoLat: { $ne: null } }))) return fail(res, 400, 'Set the restaurant\'s spot first');
    update = { geoOff: false };
  }
  else {
    if (![lat, lng, radius].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return fail(res, 400, 'Bad location');
    if (radius < 30 || radius > 1000) return fail(res, 400, 'Distance must be 30 to 1000 m');
    update = { geoLat: lat, geoLng: lng, geoRadius: Math.round(radius), geoOff: false };
  }
  const r = await Restaurant.findByIdAndUpdate(req.restaurantId, update, { returnDocument: 'after' });
  await logAction(req, 'qr.location', !locationOn(r) ? 'Location check turned OFF' : `Location check ON, ${r.geoRadius} m`);
  res.json({ success: true, on: locationOn(r), lat: r.geoLat, lng: r.geoLng, radius: r.geoRadius });
}

// POST /api/tables/call/:tableId { reason } — public: the customer's "Call waiter" button.
// Rings on the staff screens of that restaurant. Once a minute per table.
// ponytail: last-call times live in memory (reset on restart); fine for a 1-minute limit.
const lastCall = new Map();
const CALL_REASONS = { water: 'Water', bill: 'Bill please', help: 'Needs help' };
async function callWaiter(req, res) {
  const { table, restaurant } = await resolveTableContext(req.params.tableId);
  const wait = 60000 - (Date.now() - (lastCall.get(String(table._id)) || 0));
  if (wait > 0) return fail(res, 429, `Waiter already called. You can call again in ${Math.ceil(wait / 1000)} s.`);
  lastCall.set(String(table._id), Date.now());
  const reason = CALL_REASONS[req.body?.reason] || CALL_REASONS.help;
  getIO().to(kitchenRoom(restaurant._id)).emit(WAITER_CALL, { id: `${table._id}-${Date.now()}`, tableNumber: table.tableNumber, area: table.area, reason, at: new Date() });
  res.json({ success: true });
}

// The QR image is derived from the table's current id + FRONTEND_URL, never stored.
// Storing it meant every saved QR silently rotted the moment the site URL changed,
// and old tables kept pointing at dead deployments until manually regenerated.
async function withFreshQR(table) {
  return { ...table.toObject(), qrCodeUrl: await generateTableQR(table.tableId) };
}

const SEATS = [2, 4, 6]; // table types: round, square, long

// POST /api/tables — admin-only
async function createTable(req, res) {
  const { tableNumber, seats } = req.body;

  if (!tableNumber) return fail(res, 400, 'tableNumber is required');
  if (seats !== undefined && !SEATS.includes(seats)) return fail(res, 400, 'Table type must be 2, 4 or 6 seats');

  const existing = await Table.findOne({ restaurant: req.restaurantId, tableNumber });
  if (existing) return fail(res, 409, 'There is already a table with this number. Pick another number.');

  const table = await Table.create({ restaurant: req.restaurantId, tableNumber, seats, tableId: randomUUID() });
  await logAction(req, 'table.add', `Added Table ${table.tableNumber}`);

  res.status(201).json({ success: true, table: await withFreshQR(table) });
}

// GET /api/tables/resolve/:tableId — public. Lets the customer pages show their
// table number and the restaurant's name. Refuses suspended/expired restaurants.
async function resolveTable(req, res) {
  const { table, restaurant } = await resolveTableContext(req.params.tableId);
  res.json({
    success: true,
    table: {
      tableNumber: table.tableNumber,
      tableId: table.tableId,
      status: table.status,
      restaurantName: restaurant.name,
      qrOrdering: restaurant.qrOrdering !== false,
      needsLocation: locationOn(restaurant),
      upiId: restaurant.upiId || null,
      address: restaurant.address || null,
      gstin: restaurant.gstin || null,
      gstPercent: rateOf(restaurant),
      fssai: restaurant.fssai || null,
      logoUrl: restaurant.logoUrl || null,
      theme: restaurant.theme || 'new',
    },
  });
}

// GET /api/tables/resolve/:tableId/pay-qr?amount=250 — public. The QR code (and link) on the customer's bill, for the total shown there.
async function payQr(req, res) {
  const { table, restaurant } = await resolveTableContext(req.params.tableId);
  const amount = Number(req.query.amount);
  if (!restaurant.upiId) return fail(res, 404, 'No UPI ID. Please pay at the counter.');
  if (!(amount > 0 && amount <= 1000000)) return fail(res, 400, 'Bad amount');
  res.json({ success: true, ...(await upiPay(restaurant, amount, `Table ${table.tableNumber} bill`)) });
}

// POST /api/tables/resolve/:tableId/near { lat, lng, accuracy } — public. Lets the menu warn
// a far-away customer early. Placing the order still checks again on the server.
async function checkNear(req, res) {
  const { restaurant } = await resolveTableContext(req.params.tableId);
  const problem = locationProblem(restaurant, req.body || {});
  res.json({ success: true, ok: !problem, ...(problem || {}) });
}

// GET /api/tables/qr-ordering — admin or waiter
async function getQrOrdering(req, res) {
  const restaurant = await Restaurant.findById(req.restaurantId).select('qrOrdering');
  res.json({ success: true, qrOrdering: restaurant.qrOrdering !== false });
}

// PATCH /api/tables/qr-ordering { on } — admin or waiter
async function setQrOrdering(req, res) {
  const restaurant = await Restaurant.findByIdAndUpdate(req.restaurantId, { qrOrdering: Boolean(req.body.on) }, { returnDocument: 'after' });
  await logAction(req, 'qr.ordering', `QR ordering turned ${restaurant.qrOrdering ? 'ON' : 'OFF'}`);
  res.json({ success: true, qrOrdering: restaurant.qrOrdering });
}

// PATCH /api/tables/theme { theme: 'new' | 'classic' | 'chilli' } — admin
async function setTheme(req, res) {
  const theme = ['classic', 'chilli'].includes(req.body.theme) ? req.body.theme : 'new';
  await Restaurant.findByIdAndUpdate(req.restaurantId, { theme });
  await logAction(req, 'theme', `Colours set to ${theme}`);
  res.json({ success: true, theme });
}

// GET /api/tables — admin-only
async function getAllTables(req, res) {
  const tables = await Table.find({ restaurant: req.restaurantId }).sort({ tableNumber: 1 });
  const withQR = await Promise.all(tables.map(withFreshQR));
  res.json({ success: true, tables: withQR });
}

// PATCH /api/tables/:id/regenerate-qr — admin-only. Rotates the table's secret id,
// which invalidates any previously printed QR (use if one is compromised).
async function regenerateQR(req, res) {
  const table = await Table.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!table) return fail(res, 404, 'Table not found');

  table.tableId = randomUUID();
  await table.save();
  await logAction(req, 'table.newqr', `New QR for Table ${table.tableNumber} (old QR stops working)`);

  res.json({ success: true, table: await withFreshQR(table) });
}

// PATCH /api/tables/:id/area — admin-only. Sets the table's area (empty = normal prices).
async function setArea(req, res) {
  if (typeof req.body.area !== 'string') return fail(res, 400, 'area must be text');
  const table = await Table.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!table) return fail(res, 404, 'Table not found');
  const oldArea = table.area;
  table.area = req.body.area;
  await table.save();
  if (oldArea !== table.area) await logAction(req, 'table.area', `Table ${table.tableNumber}: area "${oldArea || '-'}" → "${table.area || '-'}"`);
  res.json({ success: true, table: await withFreshQR(table) });
}

// PATCH /api/tables/:id/seats { seats: 2 | 4 | 6 } — admin-only. Sets the table's type.
async function setSeats(req, res) {
  const { seats } = req.body || {};
  if (!SEATS.includes(seats)) return fail(res, 400, 'Table type must be 2, 4 or 6 seats');
  const table = await Table.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId }, { seats }, { returnDocument: 'after' });
  if (!table) return fail(res, 404, 'Table not found');
  await logAction(req, 'table.seats', `Table ${table.tableNumber}: ${seats} seats`);
  res.json({ success: true, table: await withFreshQR(table) });
}

// GET /api/tables/floor-plan — admin-only. Where each table stands, and which parts of the room are shown.
async function getFloorPlan(req, res) {
  const [restaurant, tables] = await Promise.all([
    Restaurant.findById(req.restaurantId).select('floorPlan'),
    Table.find({ restaurant: req.restaurantId }).sort({ tableNumber: 1 }),
  ]);
  const room = roomOf(restaurant);
  res.json({ success: true, room, tables: placed(tables, room) });
}

// PUT /api/tables/floor-plan { room: { wash, counter, kitchen }, tables: [{ _id, x, y, turn }] } — admin-only.
// Saves the whole plan together. x and y null = no place yet.
async function saveFloorPlan(req, res) {
  const { room, tables: sent } = req.body || {};
  if (!room || !PARTS.every((k) => typeof room[k] === 'boolean') || !Array.isArray(sent)) return fail(res, 400, 'Bad floor plan');
  const inside = (n, max) => Number.isFinite(n) && n >= 0 && n <= max;
  const good = (t) => typeof t?._id === 'string' && typeof t.turn === 'boolean' && ((t.x === null && t.y === null) || (inside(t.x, W) && inside(t.y, H)));
  if (!sent.every(good)) return fail(res, 400, 'Bad table position');

  // Exactly this restaurant's tables, each once. Anything else: another restaurant's, or an old page.
  const tables = await Table.find({ restaurant: req.restaurantId }).sort({ tableNumber: 1 });
  const byId = new Map(sent.map((t) => [t._id, t]));
  if (byId.size !== sent.length || sent.length !== tables.length || !tables.every((t) => byId.has(String(t._id)))) {
    return fail(res, 409, 'The list of tables has changed. Open the floor plan again.');
  }

  const plan = tables.map((t) => {
    const { x, y, turn } = byId.get(String(t._id));
    return { _id: t._id, n: t.tableNumber, seats: t.seats, x, y, turn };
  });
  for (const t of plan.filter((p) => p.x !== null)) {
    const on = blocker(t, plan, room);
    if (on) return fail(res, 400, `Table ${t.n} is on ${on === 'wall' ? 'a wall' : on === 'room' ? 'the entrance, washrooms, counter or kitchen' : `table ${on.n}`}. Move it first.`);
  }

  // ponytail: two writes, not one transaction; if the second fails the admin sees an error and saves again.
  if (plan.length) {
    await Table.bulkWrite(plan.map((t) => ({ updateOne: { filter: { _id: t._id, restaurant: req.restaurantId }, update: t.x === null ? { $unset: { x: 1, y: 1 }, $set: { turn: t.turn } } : { $set: { x: t.x, y: t.y, turn: t.turn } } } })));
  }
  await Restaurant.updateOne({ _id: req.restaurantId }, { floorPlan: Object.fromEntries(PARTS.map((k) => [k, room[k]])) });
  // Every drag saves, so one line per person in 10 minutes is enough for the Activity page.
  const justLogged = await ActivityLog.exists({ restaurant: req.restaurantId, user: req.user._id, action: 'table.plan', createdAt: { $gt: new Date(Date.now() - 10 * 60 * 1000) } });
  if (!justLogged) await logAction(req, 'table.plan', `Floor plan changed, ${plan.length} tables`);
  res.json({ success: true });
}

// DELETE /api/tables/:id — admin-only. Not while it has an unpaid bill or a coming booking: they would lose their table.
async function deleteTable(req, res) {
  const its = { restaurant: req.restaurantId, table: req.params.id };
  if (await Order.exists({ ...its, status: { $nin: ['paid', 'cancelled'] } })) return fail(res, 409, 'This table has an unpaid bill. Settle the bill first, then remove the table.');
  const coming = await Reservation.countDocuments({ ...its, status: { $in: ['requested', 'booked', 'seated'] }, at: { $gt: new Date(Date.now() - 2 * 60 * 60 * 1000) } });
  if (coming) return fail(res, 409, `This table has ${coming} coming ${coming === 1 ? 'booking' : 'bookings'}. Give ${coming === 1 ? 'it' : 'them'} another table on the Bookings page first.`);
  const table = await Table.findOneAndDelete({ _id: req.params.id, restaurant: req.restaurantId });
  if (!table) return fail(res, 404, 'Table not found');
  await logAction(req, 'table.delete', `Deleted Table ${table.tableNumber}`);
  res.json({ success: true, message: 'Table deleted' });
}

module.exports = { checkNear, payQr, setTheme, getLocation, setLocation, callWaiter, getQrOrdering, setQrOrdering, createTable, getAllTables, resolveTable, regenerateQR, setArea, setSeats, getFloorPlan, saveFloorPlan, deleteTable };
