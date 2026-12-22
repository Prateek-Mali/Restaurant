const { logAction } = require('../utils/activity');
const MenuItem = require('../models/MenuItem');
const { MENU_TAXONOMY, categoryPath } = require('../config/menuTaxonomy');
const { resolveTableContext, httpError } = require('../utils/tenant');

// Sorting by the category path keeps a section's items together in a sensible order.
const SORT = { section: 1, group: 1, subgroup: 1, name: 1 };

// Adds the human-readable trail ("Main Menu · Veg · Rajasthani") so clients don't
// each have to re-derive it from the taxonomy.
function withPath(item) {
  return { ...item.toObject(), categoryPath: categoryPath(item) };
}

// GET /api/menu/taxonomy — public. The menu's shape, so the admin form and the
// customer's browsing tabs are always built from the same definition the server
// validates against.
async function getTaxonomy(req, res) {
  res.json({ success: true, taxonomy: MENU_TAXONOMY });
}

// GET /api/menu?tableId= — public. The menu of the restaurant that owns the
// scanned table. Optional ?section= &group= &subgroup= filters.
async function getMenu(req, res) {
  const { tableId, section, group, subgroup } = req.query;
  if (!tableId) throw httpError(400, 'tableId is required');
  const { restaurant, table } = await resolveTableContext(tableId);

  const filter = { restaurant: restaurant._id, isAvailable: true };
  if (section) filter.section = section;
  if (group) filter.group = group;
  if (subgroup) filter.subgroup = subgroup;

  const items = await MenuItem.find(filter).select('-recipe').sort(SORT); // recipes are the owner's business
  // Each customer sees the price for their table's area; the area list itself stays private.
  const priced = items.map((i) => {
    const out = withPath(i);
    out.price = i.priceIn(table.area);
    delete out.areaPrices;
    return out;
  });
  res.json({ success: true, items: priced });
}

// GET /api/menu/all — admin-only. Includes unavailable items for menu management.
async function getAllMenuItems(req, res) {
  const items = await MenuItem.find({ restaurant: req.restaurantId }).sort(SORT);
  res.json({ success: true, items: items.map(withPath) });
}

// Keeps only rows with an ingredient and an amount above 0.
function cleanRecipe(recipe) {
  return Array.isArray(recipe) ? recipe.filter((r) => r && r.ingredient && Number(r.qty) > 0).map((r) => ({ ingredient: r.ingredient, qty: Number(r.qty) })) : [];
}

// POST /api/menu — admin-only
async function createMenuItem(req, res) {
  const { name, description, price, section, group, subgroup, imageUrl, isAvailable, isVeg, nameHi, descriptionHi, stock, recipe, variants, addons, areaPrices, station } = req.body;

  if (!name || price === undefined || !section || !group) {
    return res.status(400).json({ success: false, message: 'name, price, section and group are required' });
  }

  // The model's pre-validate hook checks that section/group/subgroup actually
  // exist together in the taxonomy.
  const item = await MenuItem.create({
    restaurant: req.restaurantId,
    name,
    description,
    price,
    section,
    group,
    subgroup: subgroup || null,
    imageUrl,
    isAvailable,
    isVeg,
    nameHi,
    descriptionHi,
    stock,
    recipe: cleanRecipe(recipe),
    variants,
    addons,
    areaPrices,
    station,
  });

  await logAction(req, 'menu.add', `Added ${item.name} at ₹${item.price}`);
  res.status(201).json({ success: true, item: withPath(item) });
}

// PUT /api/menu/:id — admin-only
async function updateMenuItem(req, res) {
  const item = await MenuItem.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!item) {
    return res.status(404).json({ success: false, message: 'Menu item not found' });
  }

  // Loaded and saved rather than findByIdAndUpdate: document pre('validate') hooks
  // don't run on update queries, so the taxonomy check would be skipped entirely and
  // an edit could park an item in a category that doesn't exist.
  // Snapshot for the staff action log (the admin form sends every field, so compare values).
  const LOGGED = ['name', 'price', 'isAvailable', 'stock', 'variants', 'addons', 'areaPrices'];
  const before = Object.fromEntries(LOGGED.map((f) => [f, JSON.stringify(item.toObject()[f] ?? null)]));
  const fields = ['name', 'description', 'price', 'section', 'group', 'subgroup', 'imageUrl', 'isAvailable', 'isVeg', 'nameHi', 'descriptionHi', 'stock', 'variants', 'addons', 'areaPrices', 'station'];
  for (const field of fields) {
    if (req.body[field] !== undefined) item[field] = req.body[field];
  }
  if (req.body.recipe !== undefined) item.recipe = cleanRecipe(req.body.recipe);
  // Moving an item to a section that takes no subgroup must clear the stale one.
  if (req.body.subgroup === '' || req.body.subgroup === null) item.subgroup = null;

  // Restocked: put a sold-out dish back on the menu.
  if (item.isModified('stock') && item.stock > 0) item.isAvailable = true;

  await item.save();
  const after = item.toObject();
  const changed = (f) => JSON.stringify(after[f] ?? null) !== before[f];
  const changes = [];
  if (changed('name')) changes.push(`renamed from ${JSON.parse(before.name)}`);
  if (changed('price')) changes.push(`price ₹${JSON.parse(before.price)} → ₹${item.price}`);
  if (changed('isAvailable')) changes.push(item.isAvailable ? 'back on menu' : 'marked sold out');
  if (changed('stock')) changes.push(`stock → ${item.stock ?? 'no limit'}`);
  if (changed('variants')) changes.push('sizes changed');
  if (changed('addons')) changes.push('add-ons changed');
  if (changed('areaPrices')) changes.push('area prices changed');
  if (changes.length) await logAction(req, 'menu.edit', `${item.name}: ${changes.join(', ')}`);
  res.json({ success: true, item: withPath(item) });
}

// DELETE /api/menu/:id — admin-only
async function deleteMenuItem(req, res) {
  const item = await MenuItem.findOneAndDelete({ _id: req.params.id, restaurant: req.restaurantId });
  if (!item) {
    return res.status(404).json({ success: false, message: 'Menu item not found' });
  }
  await logAction(req, 'menu.delete', `Deleted ${item.name} (₹${item.price})`);
  res.json({ success: true, message: 'Menu item deleted' });
}

// PATCH /api/menu/:id/toggle-availability — admin or chef
async function toggleAvailability(req, res) {
  const item = await MenuItem.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!item) {
    return res.status(404).json({ success: false, message: 'Menu item not found' });
  }

  item.isAvailable = !item.isAvailable;
  await item.save();
  await logAction(req, 'menu.availability', `${item.name}: ${item.isAvailable ? 'back on menu' : 'marked sold out'}`);

  res.json({ success: true, item: withPath(item) });
}

module.exports = {
  getTaxonomy,
  getMenu,
  getAllMenuItems,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  toggleAvailability,
};
