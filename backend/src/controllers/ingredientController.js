const { logAction } = require('../utils/activity');
const Ingredient = require('../models/Ingredient');
const MenuItem = require('../models/MenuItem');
const StockLog = require('../models/StockLog');

const FIELDS = ['name', 'unit', 'stock', 'alertAt', 'cost', 'supplierName', 'supplierPhone'];
const pick = (body) => Object.fromEntries(FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));

// GET /api/ingredients
async function getIngredients(req, res) {
  const ingredients = await Ingredient.find({ restaurant: req.restaurantId }).sort({ name: 1 });
  res.json({ success: true, ingredients });
}

// POST /api/ingredients
async function createIngredient(req, res) {
  if (!req.body.name) return res.status(400).json({ success: false, message: 'Name is required' });
  const ingredient = await Ingredient.create({ ...pick(req.body), restaurant: req.restaurantId });
  res.status(201).json({ success: true, ingredient });
}

const log = (req, ingredient, type, qty, note) =>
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
  });

// PUT /api/ingredients/:id — edit, or set stock to the real counted amount
async function updateIngredient(req, res) {
  const before = await Ingredient.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!before) return res.status(404).json({ success: false, message: 'Ingredient not found' });
  const ingredient = await Ingredient.findOneAndUpdate({ _id: before._id, restaurant: req.restaurantId }, pick(req.body), {
    new: true,
    runValidators: true,
  });
  const change = ingredient.stock - before.stock;
  if (req.body.stock !== undefined && change) {
    await log(req, ingredient, 'count', change);
    await logAction(req, 'stock.count', `${ingredient.name}: ${before.stock} → ${ingredient.stock} ${ingredient.unit} (counted)`);
  }
  if (req.body.cost !== undefined && before.cost !== ingredient.cost) await logAction(req, 'stock.cost', `${ingredient.name}: cost ₹${before.cost} → ₹${ingredient.cost} per ${ingredient.unit}`);
  res.json({ success: true, ingredient });
}

// PATCH /api/ingredients/:id/add — goods received: stock + qty (atomic, safe while orders cook)
async function addStock(req, res) {
  const qty = Number(req.body.qty);
  if (!(qty > 0)) return res.status(400).json({ success: false, message: 'Quantity must be more than 0' });
  const update = { $inc: { stock: qty } };
  if (Number(req.body.cost) > 0) update.$set = { cost: Number(req.body.cost) };
  const ingredient = await Ingredient.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId }, update, { new: true });
  if (!ingredient) return res.status(404).json({ success: false, message: 'Ingredient not found' });
  await log(req, ingredient, 'received', qty);
  await logAction(req, 'stock.received', `${ingredient.name}: ${qty} ${ingredient.unit} received`);
  res.json({ success: true, ingredient });
}

// PATCH /api/ingredients/:id/waste — spoiled or thrown away: stock − qty, with a reason
async function wasteStock(req, res) {
  const qty = Number(req.body.qty);
  if (!(qty > 0)) return res.status(400).json({ success: false, message: 'Quantity must be more than 0' });
  const note = typeof req.body.note === 'string' ? req.body.note.slice(0, 200) : undefined;
  const ingredient = await Ingredient.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId }, { $inc: { stock: -qty } }, { new: true });
  if (!ingredient) return res.status(404).json({ success: false, message: 'Ingredient not found' });
  await log(req, ingredient, 'waste', qty, note);
  await logAction(req, 'stock.waste', `${ingredient.name}: ${qty} ${ingredient.unit} thrown away${note ? ` (${note})` : ''}`);
  res.json({ success: true, ingredient });
}

// GET /api/ingredients/history?startDate&endDate — received, waste and count lines, newest first
async function getHistory(req, res) {
  const filter = { restaurant: req.restaurantId };
  const { startDate, endDate } = req.query;
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(String(startDate));
    if (endDate) filter.createdAt.$lte = new Date(String(endDate));
  }
  // ponytail: last 1000 lines only; add paging if a restaurant ever needs more in one range
  const history = await StockLog.find(filter).sort({ createdAt: -1 }).limit(1000);
  res.json({ success: true, history });
}

// DELETE /api/ingredients/:id — also removes it from every recipe
async function deleteIngredient(req, res) {
  const ingredient = await Ingredient.findOneAndDelete({ _id: req.params.id, restaurant: req.restaurantId });
  if (!ingredient) return res.status(404).json({ success: false, message: 'Ingredient not found' });
  await MenuItem.updateMany({ restaurant: req.restaurantId }, { $pull: { recipe: { ingredient: ingredient._id } } });
  await logAction(req, 'stock.delete', `Deleted ingredient ${ingredient.name}`);
  res.json({ success: true });
}

module.exports = { getIngredients, createIngredient, updateIngredient, addStock, wasteStock, getHistory, deleteIngredient };
