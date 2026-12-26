const mongoose = require('mongoose');
const { logAction } = require('../utils/activity');
const Ingredient = require('../models/Ingredient');
const MenuItem = require('../models/MenuItem');
const PurchaseOrder = require('../models/PurchaseOrder');
const StockLog = require('../models/StockLog');
const { fail } = require('../utils/fail');
const { dateFilter } = require('../utils/dateFilter');
const { oneByOne } = require('../utils/oneByOne');
const { usual, freshUntil, inKitchen } = require('../utils/shelfLife');

const FIELDS = ['name', 'unit', 'stock', 'alertAt', 'cost', 'shelfDays', 'useBy', 'supplierName', 'supplierPhone'];
const pick = (body) => Object.fromEntries(FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));

// GET /api/ingredients
async function getIngredients(req, res) {
  const list = await Ingredient.find({ restaurant: req.restaurantId }).sort({ name: 1 }).lean();
  // useBy: the soonest date in the kitchen. usualDays: the shelf life when the admin set none, usualFrom: where it was published.
  res.json({ success: true, ingredients: list.map(({ batches, ...i }) => ({ ...i, useBy: inKitchen({ ...i, batches }).soonest, usualDays: usual(i.name)?.days ?? null, usualFrom: usual(i.name)?.from })) });
}

// "Milk", " milk" and "MILK" are the same ingredient.
const plain = (name) => String(name).trim().replace(/\s+/g, ' ').toLowerCase();
const nameTaken = async (req, name) => (await Ingredient.find({ restaurant: req.restaurantId }).select('name').lean()).find((i) => plain(i.name) === plain(name) && String(i._id) !== req.params.id)?.name;

// POST /api/ingredients — one after another, or a double tap would save the same name twice.
const createIngredient = (req, res) => oneByOne(`ingredient:${req.restaurantId}`, () => addIngredient(req, res));
async function addIngredient(req, res) {
  if (typeof req.body.name !== 'string' || !req.body.name.trim()) return fail(res, 400, 'Name is required');
  const taken = await nameTaken(req, req.body.name);
  if (taken) return fail(res, 409, `${taken} is already in your stock. Use Received to add to it.`);
  const fields = pick(req.body);
  const ingredient = await Ingredient.create({ ...fields, useBy: fields.useBy || (fields.stock > 0 ? freshUntil(fields) : ''), restaurant: req.restaurantId });
  await logAction(req, 'stock.add', `${ingredient.name}: ${ingredient.stock} ${ingredient.unit}${ingredient.cost ? `, ₹${ingredient.cost} per ${ingredient.unit}` : ''}`);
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
  // Only when the name changes: two that already have the same name can still be edited.
  const taken = req.body.name !== undefined && plain(req.body.name) !== plain(before.name) && (await nameTaken(req, req.body.name));
  if (taken) return fail(res, 409, `${taken} is already in your stock.`);
  const fields = pick(req.body);
  // A new date is for all that is in the kitchen. The same date sent back changes nothing.
  if (fields.useBy === inKitchen(before).soonest) delete fields.useBy;
  else if (fields.useBy !== undefined) fields.batches = [];
  const ingredient = await Ingredient.findOneAndUpdate({ _id: before._id, restaurant: req.restaurantId }, fields, {
    returnDocument: 'after',
    runValidators: true,
  });
  const change = ingredient.stock - before.stock;
  if (req.body.stock !== undefined && change) {
    if (ingredient.unit === before.unit) await log(req, ingredient, 'count', change, undefined, { was: before.stock }); // kg changed to g is no missing stock
    await logAction(req, 'stock.count', `${ingredient.name}: ${before.stock} → ${ingredient.stock} ${ingredient.unit} (counted)`);
  }
  if (req.body.cost !== undefined && before.cost !== ingredient.cost) await logAction(req, 'stock.cost', `${ingredient.name}: cost ₹${before.cost} → ₹${ingredient.cost} per ${ingredient.unit}`);
  res.json({ success: true, ingredient });
}

// Goods received: stock + qty (atomic, safe while orders cook), new cost if given, use-before date if given, else from the shelf life. null = no such ingredient.
async function receive(req, id, qty, cost, supplier, useBy) {
  const before = await Ingredient.findOne({ _id: id, restaurant: req.restaurantId }).lean();
  if (!before) return null;
  const update = {
    $inc: { stock: qty },
    $set: { ...(cost > 0 && { cost }), ...(!inKitchen(before).older && { useBy: '' }) },
    $push: { batches: { $each: [{ qty, useBy: useBy || freshUntil(before) }], $slice: -30 } },
  };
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
  const { useBy } = req.body;
  if (useBy && !/^\d{4}-\d{2}-\d{2}$/.test(useBy)) return fail(res, 400, 'Pick the use-before date again');
  const ingredient = await receive(req, req.params.id, qty, Number(req.body.cost), undefined, useBy);
  if (!ingredient) return fail(res, 404, 'Ingredient not found');
  res.json({ success: true, ingredient });
}

// POST /api/ingredients/start-dates — stock that has no date yet counts as fresh today.
async function startDates(req, res) {
  const list = await Ingredient.find({ restaurant: req.restaurantId, stock: { $gt: 0 } }).lean();
  const none = list.filter((i) => !inKitchen(i).soonest && freshUntil(i));
  if (none.length) await Ingredient.bulkWrite(none.map((i) => ({ updateOne: { filter: { _id: i._id, restaurant: req.restaurantId }, update: { useBy: freshUntil(i), batches: [] } } })));
  await logAction(req, 'stock.dates', `Use-before dates started today for ${none.length} ingredients`);
  res.json({ success: true, count: none.length });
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
  // Checked in the same step: more than there is can never be thrown away, also not by two phones at once.
  const ingredient = await Ingredient.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId, stock: { $gte: qty } }, { $inc: { stock: -qty } }, { returnDocument: 'after' });
  if (!ingredient) {
    const it = await Ingredient.findOne({ _id: req.params.id, restaurant: req.restaurantId });
    return it ? fail(res, 400, it.stock > 0 ? `Only ${Number(it.stock.toFixed(3))} ${it.unit} of ${it.name} in stock` : `There is no ${it.name} in stock`) : fail(res, 404, 'Ingredient not found');
  }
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

module.exports = { startDates, getPurchaseOrders, createPurchaseOrder, receivePurchaseOrder, cancelPurchaseOrder, getIngredients, createIngredient, updateIngredient, addStock, wasteStock, getHistory, deleteIngredient };
