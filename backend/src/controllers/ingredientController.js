const Ingredient = require('../models/Ingredient');
const MenuItem = require('../models/MenuItem');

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

// PUT /api/ingredients/:id — edit, or set stock to the real counted amount
async function updateIngredient(req, res) {
  const ingredient = await Ingredient.findOneAndUpdate({ _id: req.params.id, restaurant: req.restaurantId }, pick(req.body), {
    new: true,
    runValidators: true,
  });
  if (!ingredient) return res.status(404).json({ success: false, message: 'Ingredient not found' });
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
  res.json({ success: true, ingredient });
}

// DELETE /api/ingredients/:id — also removes it from every recipe
async function deleteIngredient(req, res) {
  const ingredient = await Ingredient.findOneAndDelete({ _id: req.params.id, restaurant: req.restaurantId });
  if (!ingredient) return res.status(404).json({ success: false, message: 'Ingredient not found' });
  await MenuItem.updateMany({ restaurant: req.restaurantId }, { $pull: { recipe: { ingredient: ingredient._id } } });
  res.json({ success: true });
}

module.exports = { getIngredients, createIngredient, updateIngredient, addStock, deleteIngredient };
