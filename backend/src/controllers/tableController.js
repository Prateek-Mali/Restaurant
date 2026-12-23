const { logAction } = require('../utils/activity');
const Restaurant = require('../models/Restaurant');
const { v4: uuidv4 } = require('uuid');
const Table = require('../models/Table');
const { generateTableQR } = require('../utils/generateQR');
const { resolveTableContext, locationProblem } = require('../utils/tenant');
const { getIO, kitchenRoom } = require('../config/socket');
const { WAITER_CALL } = require('../sockets/orderEvents');

// GET / PATCH /api/tables/location — the restaurant's spot for the location check (admin).
// PATCH { lat, lng, radius } to set, { off: true } to turn the check off.
async function getLocation(req, res) {
  const r = await Restaurant.findById(req.restaurantId).select('geoLat geoLng geoRadius');
  res.json({ success: true, lat: r.geoLat, lng: r.geoLng, radius: r.geoRadius || 100 });
}
async function setLocation(req, res) {
  const { lat, lng, radius, off } = req.body || {};
  let update;
  if (off === true) update = { geoLat: null, geoLng: null };
  else {
    if (![lat, lng, radius].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return res.status(400).json({ success: false, message: 'Bad location' });
    if (radius < 30 || radius > 1000) return res.status(400).json({ success: false, message: 'Distance must be 30 to 1000 m' });
    update = { geoLat: lat, geoLng: lng, geoRadius: Math.round(radius) };
  }
  const r = await Restaurant.findByIdAndUpdate(req.restaurantId, update, { new: true });
  await logAction(req, 'qr.location', r.geoLat == null ? 'Location check turned OFF' : `Location check ON, ${r.geoRadius} m`);
  res.json({ success: true, lat: r.geoLat, lng: r.geoLng, radius: r.geoRadius });
}

// POST /api/tables/call/:tableId { reason } — public: the customer's "Call waiter" button.
// Rings on the staff screens of that restaurant. Once a minute per table.
// ponytail: last-call times live in memory (reset on restart); fine for a 1-minute limit.
const lastCall = new Map();
const CALL_REASONS = { water: 'Water', bill: 'Bill please', help: 'Needs help' };
async function callWaiter(req, res) {
  const { table, restaurant } = await resolveTableContext(req.params.tableId);
  const wait = 60000 - (Date.now() - (lastCall.get(String(table._id)) || 0));
  if (wait > 0) return res.status(429).json({ success: false, message: `Waiter already called. You can call again in ${Math.ceil(wait / 1000)} s.` });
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

  if (!tableNumber) {
    return res.status(400).json({ success: false, message: 'tableNumber is required' });
  }
  if (seats !== undefined && !SEATS.includes(seats)) return res.status(400).json({ success: false, message: 'Table type must be 2, 4 or 6 seats' });

  const existing = await Table.findOne({ restaurant: req.restaurantId, tableNumber });
  if (existing) {
    return res.status(409).json({ success: false, message: 'A table with this number already exists' });
  }

  const table = await Table.create({ restaurant: req.restaurantId, tableNumber, seats, tableId: uuidv4() });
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
      needsLocation: restaurant.geoLat != null,
      upiId: restaurant.upiId || null,
      address: restaurant.address || null,
      gstin: restaurant.gstin || null,
      fssai: restaurant.fssai || null,
      logoUrl: restaurant.logoUrl || null,
      theme: restaurant.theme || 'new',
    },
  });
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
  const restaurant = await Restaurant.findByIdAndUpdate(req.restaurantId, { qrOrdering: Boolean(req.body.on) }, { new: true });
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

// GET /api/tables/:id — admin-only
async function getTableById(req, res) {
  const table = await Table.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!table) {
    return res.status(404).json({ success: false, message: 'Table not found' });
  }
  res.json({ success: true, table: await withFreshQR(table) });
}

// PATCH /api/tables/:id/regenerate-qr — admin-only. Rotates the table's secret id,
// which invalidates any previously printed QR (use if one is compromised).
async function regenerateQR(req, res) {
  const table = await Table.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!table) {
    return res.status(404).json({ success: false, message: 'Table not found' });
  }

  table.tableId = uuidv4();
  await table.save();
  await logAction(req, 'table.newqr', `New QR for Table ${table.tableNumber} (old QR stops working)`);

  res.json({ success: true, table: await withFreshQR(table) });
}

// PATCH /api/tables/:id/area — admin-only. Sets the table's area (empty = normal prices).
async function setArea(req, res) {
  if (typeof req.body.area !== 'string') return res.status(400).json({ success: false, message: 'area must be text' });
  const table = await Table.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!table) return res.status(404).json({ success: false, message: 'Table not found' });
  const oldArea = table.area;
  table.area = req.body.area;
  await table.save();
  if (oldArea !== table.area) await logAction(req, 'table.area', `Table ${table.tableNumber}: area "${oldArea || '-'}" → "${table.area || '-'}"`);
  res.json({ success: true, table: await withFreshQR(table) });
}

// PATCH /api/tables/:id/seats { seats: 2 | 4 | 6 } — admin-only. Sets the table's type.
async function setSeats(req, res) {
  const { seats } = req.body || {};
  if (!SEATS.includes(seats)) return res.status(400).json({ success: false, message: 'Table type must be 2, 4 or 6 seats' });
  const table = await Table.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId }, { seats }, { new: true });
  if (!table) return res.status(404).json({ success: false, message: 'Table not found' });
  await logAction(req, 'table.seats', `Table ${table.tableNumber}: ${seats} seats`);
  res.json({ success: true, table: await withFreshQR(table) });
}

// DELETE /api/tables/:id — admin-only
async function deleteTable(req, res) {
  const table = await Table.findOneAndDelete({ _id: req.params.id, restaurant: req.restaurantId });
  if (!table) {
    return res.status(404).json({ success: false, message: 'Table not found' });
  }
  await logAction(req, 'table.delete', `Deleted Table ${table.tableNumber}`);
  res.json({ success: true, message: 'Table deleted' });
}

module.exports = { checkNear, setTheme, getLocation, setLocation, callWaiter, getQrOrdering, setQrOrdering, createTable, getAllTables, getTableById, resolveTable, regenerateQR, setArea, setSeats, deleteTable };
