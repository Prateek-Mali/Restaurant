const mongoose = require('mongoose');
const { logAction } = require('../utils/activity');
const Ingredient = require('../models/Ingredient');
const MenuItem = require('../models/MenuItem');
const PurchaseOrder = require('../models/PurchaseOrder');
const StockLog = require('../models/StockLog');
const { fail } = require('../utils/fail');
const { dateFilter } = require('../utils/dateFilter');

const FIELDS = ['name', 'unit', 'stock', 'alertAt', 'cost', 'useBy', 'supplierName', 'supplierPhone'];
const pick = (body) => Object.fromEntries(FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));

// GET /api/ingredients
async function getIngredients(req, res) {
  const ingredients = await Ingredient.find({ restaurant: req.restaurantId }).sort({ name: 1 });
  res.json({ success: true, ingredients });
}

// POST /api/ingredients
async function createIngredient(req, res) {
  if (!req.body.name) return fail(res, 400, 'Name is required');
  const ingredient = await Ingredient.create({ ...pick(req.body), restaurant: req.restaurantId });
  res.status(201).json({ success: true, ingredient });
}

const log = (req, ingredient, type, qty, note, extra) =>
  StockLog.create({
    restaurant: req.restaurantId,
    ingredient: ingredient._id,
    name: ingredient.name,
    unit: ingredient.unit,
    type,
    qty,
    cost: ingredient.cost || 0,
    note,
    by: req.user.name,
    ...extra,
  });

// PUT /api/ingredients/:id — edit, or set stock to the real counted amount
async function updateIngredient(req, res) {
  const before = await Ingredient.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!before) return fail(res, 404, 'Ingredient not found');
  const ingredient = await Ingredient.findOneAndUpdate({ _id: before._id, restaurant: req.restaurantId }, pick(req.body), {
    returnDocument: 'after',
    runValidators: true,
  });
  const change = ingredient.stock - before.stock;
  if (req.body.stock !== undefined && change) {
    await log(req, ingredient, 'count', change, undefined, { was: before.stock });
    await logAction(req, 'stock.count', `${ingredient.name}: ${before.stock} → ${ingredient.stock} ${ingredient.unit} (counted)`);
  }
  if (req.body.cost !== undefined && before.cost !== ingredient.cost) await logAction(req, 'stock.cost', `${ingredient.name}: cost ₹${before.cost} → ₹${ingredient.cost} per ${ingredient.unit}`);
  res.json({ success: true, ingredient });
}

// Goods received: stock + qty (atomic, safe while orders cook), new cost if given. null = no such ingredient.
async function receive(req, id, qty, cost, supplier, useBy) {
  const update = { $inc: { stock: qty }, $set: { ...(cost > 0 && { cost }), ...(useBy !== undefined && { useBy }) } };
  const ingredient = await Ingredient.findOneAndUpdate({ _id: id, restaurant: req.restaurantId }, update, { returnDocument: 'after', runValidators: true });
  if (!ingredient) return null;
  await log(req, ingredient, 'received', qty, supplier ? `From ${supplier}` : undefined, { supplier: supplier || ingredient.supplierName });
  await logAction(req, 'stock.received', `${ingredient.name}: ${qty} ${ingredient.unit} received`);
  return ingredient;
}

// PATCH /api/ingredients/:id/add
async function addStock(req, res) {
  const qty = Number(req.body.qty);
  if (!(qty > 0)) return fail(res, 400, 'Quantity must be more than 0');
  const ingredient = await receive(req, req.params.id, qty, Number(req.body.cost), undefined, typeof req.body.useBy === 'string' ? req.body.useBy : undefined);
  if (!ingredient) return fail(res, 404, 'Ingredient not found');
  res.json({ success: true, ingredient });
}

// GET /api/ingredients/purchase-orders — newest first
async function getPurchaseOrders(req, res) {
  // ponytail: last 100 only; add paging if owners need older ones
  const orders = await PurchaseOrder.find({ restaurant: req.restaurantId }).sort({ createdAt: -1 }).limit(100);
  res.json({ success: true, orders });
}

// Body lines → Map of ingredient id → { qty, cost }, same ingredient twice is added up. null = a bad line.
function readLines(items) {
  if (!Array.isArray(items) || !items.length || items.length > 200) return null;
  const lines = new Map();
  for (const i of items) {
    const id = String(i?.ingredient);
    const qty = Number(i?.qty);
    const cost = Number(i?.cost) || 0;
    if (!mongoose.isValidObjectId(id) || !Number.isFinite(qty) || qty < 0 || !Number.isFinite(cost) || cost < 0) return null;
    lines.set(id, { qty: qty + (lines.get(id)?.qty || 0), cost });
  }
  return lines;
}

// POST /api/ingredients/purchase-orders { supplierName, supplierPhone, items: [{ ingredient, qty }] }
async function createPurchaseOrder(req, res) {
  const lines = readLines(req.body.items);
  if (!lines || [...lines.values()].some((l) => l.qty <= 0)) return fail(res, 400, 'Pick at least one ingredient, with a quantity above 0');
  const found = await Ingredient.find({ _id: { $in: [...lines.keys()] }, restaurant: req.restaurantId });
  if (found.length !== lines.size) return fail(res, 400, 'One of these ingredients was deleted. Please reload the page.');
  const order = await PurchaseOrder.create({
    restaurant: req.restaurantId,
    supplierName: String(req.body.supplierName || ''),
    supplierPhone: String(req.body.supplierPhone || ''),
    items: found.map((i) => ({ ingredient: i._id, name: i.name, unit: i.unit, cost: i.cost || 0, qty: lines.get(String(i._id)).qty })),
    by: req.user.name,
  });
  res.status(201).json({ success: true, order });
}

// Only an open order can be closed. null = it was already received or cancelled.
const closeOrder = (req, status) =>
  PurchaseOrder.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId, status: 'open' }, { status, closedAt: new Date() }, { returnDocument: 'after' });

// PATCH /api/ingredients/purchase-orders/:id/receive { items: [{ ingredient, qty, cost }] } — what really came (0 = did not come)
async function receivePurchaseOrder(req, res) {
  const lines = readLines(req.body.items);
  if (!lines || ![...lines.values()].some((l) => l.qty > 0)) return fail(res, 400, 'Enter how much came');
  // Closing it first means two taps (or two phones) can never add the stock twice.
  const order = await closeOrder(req, 'received');
  if (!order) return fail(res, 409, 'This order is already received or cancelled');
  // ponytail: a short delivery closes the order; order the rest again if it is still needed
  for (const item of order.items) {
    const l = lines.get(String(item.ingredient));
    if (!l || !(l.qty > 0)) continue;
    if (!(await receive(req, item.ingredient, l.qty, l.cost, order.supplierName))) continue;
    item.received = l.qty;
    if (l.cost > 0) item.cost = l.cost;
  }
  await order.save();
  res.json({ success: true, order });
}

// PATCH /api/ingredients/purchase-orders/:id/cancel
async function cancelPurchaseOrder(req, res) {
  const order = await closeOrder(req, 'cancelled');
  if (!order) return fail(res, 409, 'This order is already received or cancelled');
  res.json({ success: true, order });
}

// PATCH /api/ingredients/:id/waste — spoiled or thrown away: stock − qty, with a reason
async function wasteStock(req, res) {
  const qty = Number(req.body.qty);
  if (!(qty > 0)) return fail(res, 400, 'Quantity must be more than 0');
  const note = typeof req.body.note === 'string' ? req.body.note.slice(0, 200) : undefined;
  const ingredient = await Ingredient.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId }, { $inc: { stock: -qty } }, { returnDocument: 'after' });
  if (!ingredient) return fail(res, 404, 'Ingredient not found');
  await log(req, ingredient, 'waste', qty, note);
  await logAction(req, 'stock.waste', `${ingredient.name}: ${qty} ${ingredient.unit} thrown away${note ? ` (${note})` : ''}`);
  res.json({ success: true, ingredient });
}

// GET /api/ingredients/history?startDate&endDate — received, waste and count lines, newest first
async function getHistory(req, res) {
  // ponytail: last 1000 lines only; add paging if a restaurant ever needs more in one range
  const history = await StockLog.find({ restaurant: req.restaurantId, ...dateFilter(req.query) }).sort({ createdAt: -1 }).limit(1000);
  res.json({ success: true, history });
}

// DELETE /api/ingredients/:id — also removes it from every recipe
async function deleteIngredient(req, res) {
  const ingredient = await Ingredient.findOneAndDelete({ _id: req.params.id, restaurant: req.restaurantId });
  if (!ingredient) return fail(res, 404, 'Ingredient not found');
  await MenuItem.updateMany({ restaurant: req.restaurantId }, { $pull: { recipe: { ingredient: ingredient._id } } });
  await logAction(req, 'stock.delete', `Deleted ingredient ${ingredient.name}`);
  res.json({ success: true });
}

module.exports = { getPurchaseOrders, createPurchaseOrder, receivePurchaseOrder, cancelPurchaseOrder, getIngredients, createIngredient, updateIngredient, addStock, wasteStock, getHistory, deleteIngredient };
