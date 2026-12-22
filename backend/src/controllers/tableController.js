const { logAction } = require('../utils/activity');
const Restaurant = require('../models/Restaurant');
const { v4: uuidv4 } = require('uuid');
const Table = require('../models/Table');
const { generateTableQR } = require('../utils/generateQR');
const { resolveTableContext } = require('../utils/tenant');

// The QR image is derived from the table's current id + FRONTEND_URL, never stored.
// Storing it meant every saved QR silently rotted the moment the site URL changed,
// and old tables kept pointing at dead deployments until manually regenerated.
async function withFreshQR(table) {
  return { ...table.toObject(), qrCodeUrl: await generateTableQR(table.tableId) };
}

// POST /api/tables — admin-only
async function createTable(req, res) {
  const { tableNumber } = req.body;

  if (!tableNumber) {
    return res.status(400).json({ success: false, message: 'tableNumber is required' });
  }

  const existing = await Table.findOne({ restaurant: req.restaurantId, tableNumber });
  if (existing) {
    return res.status(409).json({ success: false, message: 'A table with this number already exists' });
  }

  const table = await Table.create({ restaurant: req.restaurantId, tableNumber, tableId: uuidv4() });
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
      upiId: restaurant.upiId || null,
      address: restaurant.address || null,
      gstin: restaurant.gstin || null,
      fssai: restaurant.fssai || null,
      logoUrl: restaurant.logoUrl || null,
    },
  });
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

// DELETE /api/tables/:id — admin-only
async function deleteTable(req, res) {
  const table = await Table.findOneAndDelete({ _id: req.params.id, restaurant: req.restaurantId });
  if (!table) {
    return res.status(404).json({ success: false, message: 'Table not found' });
  }
  await logAction(req, 'table.delete', `Deleted Table ${table.tableNumber}`);
  res.json({ success: true, message: 'Table deleted' });
}

module.exports = { getQrOrdering, setQrOrdering, createTable, getAllTables, getTableById, resolveTable, regenerateQR, setArea, deleteTable };
