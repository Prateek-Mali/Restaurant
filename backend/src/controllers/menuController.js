const { logAction } = require('../utils/activity');
const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const crypto = require('crypto');
const Restaurant = require('../models/Restaurant');
const { MENU_TAXONOMY, taxonomyFor, categoryPath } = require('../config/menuTaxonomy');
const { resolveTableContext, openRestaurant, httpError } = require('../utils/tenant');
const { fail } = require('../utils/fail');
const { TIME, ruleFor } = require('../utils/happyHour');
const { withInside, openCombo, comboText, setCombo } = require('../utils/combo');

// Sorting by the category path keeps a section's items together in a sensible order.
const SORT = { top: -1, section: 1, group: 1, subgroup: 1, name: 1 };

// Adds the human-readable trail ("Main Menu · Veg · Rajasthani") so clients don't
// each have to re-derive it from the taxonomy.
function withPath(item, taxonomy) {
  return { ...item.toObject(), categoryPath: categoryPath(taxonomy, item) };
}

const myTaxonomy = async (req) => taxonomyFor(await Restaurant.findById(req.restaurantId).select('categories'));

// GET /api/menu/taxonomy — public. ?tableId= gives that restaurant's categories, a staff login
// its own; anything else the built-in ones (a closed restaurant's notice comes from the menu itself).
// The menu's shape, so the admin form and the
// customer's browsing tabs are always built from the same definition the server
// validates against.
async function getTaxonomy(req, res) {
  const { tableId } = req.query;
  if (tableId) {
    const found = await resolveTableContext(tableId).catch((err) => {
      if (err.statusCode) return null; // wrong QR or closed restaurant
      throw err;
    });
    return res.json({ success: true, taxonomy: taxonomyFor(found?.restaurant) });
  }
  res.json({ success: true, taxonomy: req.restaurantId ? await myTaxonomy(req) : taxonomyFor(null) });
}

const inSection = (taxonomy, section) => (typeof section === 'string' && Object.hasOwn(taxonomy, section) ? taxonomy[section].groups : null);

// PUT /api/menu/categories { section, key, label } — admin. Without a key it adds a category;
// with one it renames (a built-in category too).
async function saveCategory(req, res) {
  const { section, key } = req.body || {};
  const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
  if (!label || label.length > 40) return fail(res, 400, 'Type a category name (up to 40 letters)');

  const restaurant = await Restaurant.findById(req.restaurantId);
  const groups = inSection(taxonomyFor(restaurant), section);
  if (!groups) return fail(res, 400, 'Pick where this category belongs');
  if (key !== undefined && (typeof key !== 'string' || !Object.hasOwn(groups, key))) return fail(res, 404, 'Category not found');
  if (Object.entries(groups).some(([k, g]) => k !== key && g.label.toLowerCase() === label.toLowerCase())) return fail(res, 409, `There is already a category called ${label} here`);

  const old = key && groups[key].label;
  const mine = restaurant.categories.find((c) => c.section === section && c.key === key);
  if (mine) mine.label = label;
  else {
    if (restaurant.categories.length >= 60) return fail(res, 400, 'You can have up to 60 own categories');
    restaurant.categories.push({ section, key: key || `c-${crypto.randomBytes(4).toString('hex')}`, label });
  }
  await restaurant.save();
  await logAction(req, 'menu.category', key ? `Category ${old} renamed to ${label}` : `Added category ${label}`);
  res.json({ success: true, taxonomy: taxonomyFor(restaurant) });
}

// DELETE /api/menu/categories/:section/:key — admin. Removes an own category that has no dishes,
// or gives a renamed built-in one its first name back.
async function deleteCategory(req, res) {
  const { section, key } = req.params;
  const restaurant = await Restaurant.findById(req.restaurantId);
  const mine = restaurant.categories.find((c) => c.section === section && c.key === key);
  if (!mine) return fail(res, 404, 'Category not found');
  if (!MENU_TAXONOMY[section]?.groups[key]) {
    const dishes = await MenuItem.countDocuments({ restaurant: req.restaurantId, section, group: key });
    if (dishes) return fail(res, 409, `${mine.label} still has ${dishes} ${dishes === 1 ? 'dish' : 'dishes'}. Move or delete ${dishes === 1 ? 'it' : 'them'} first.`);
  }
  const { label } = mine;
  restaurant.categories.pull(mine);
  await restaurant.save();
  await logAction(req, 'menu.category', `Removed category name ${label}`);
  res.json({ success: true, taxonomy: taxonomyFor(restaurant) });
}

// GET /api/menu/happy-hour — admin.
async function getHappyHour(req, res) {
  const { happyHour } = await Restaurant.findById(req.restaurantId).select('happyHour');
  res.json({ success: true, happyHour });
}

// PUT /api/menu/happy-hour { on, percent, from, to, days, groups } — admin.
async function saveHappyHour(req, res) {
  const { on, percent, from, to, days, groups } = req.body || {};
  if (typeof on !== 'boolean') return fail(res, 400, 'Turn happy hour on or off');
  if (!Number.isInteger(percent) || percent < 1 || percent > 90) return fail(res, 400, 'The discount must be a whole number from 1 to 90 %');
  if (![from, to].every((t) => typeof t === 'string' && TIME.test(t)) || from === to) return fail(res, 400, 'Pick a start time and a different end time');
  if (!Array.isArray(days) || !days.length || days.length > 7 || !days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) return fail(res, 400, 'Pick at least one day');
  const restaurant = await Restaurant.findById(req.restaurantId);
  const taxonomy = taxonomyFor(restaurant);
  const known = Object.entries(taxonomy).flatMap(([s, { groups: g }]) => Object.keys(g).map((k) => `${s}/${k}`));
  if (!Array.isArray(groups) || !groups.every((g) => known.includes(g))) return fail(res, 400, 'Pick the categories again');
  restaurant.happyHour = { on, percent, from, to, days: [...new Set(days)].sort(), groups: [...new Set(groups)] };
  await restaurant.save();
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const { happyHour } = restaurant;
  await logAction(req, 'menu.happy', on ? `Happy hour on: ${percent}% off, ${from} to ${to}, ${happyHour.days.length === 7 ? 'every day' : happyHour.days.map((d) => names[d]).join(', ')}, ${groups.length ? `${happyHour.groups.length} categories` : 'whole menu'}` : 'Happy hour turned off');
  res.json({ success: true, happyHour });
}

// Adds what a combo contains, in words, or why it can't be sold now.
function withCombo(out, item, dishes, area) {
  delete out.combo;
  if (!item.combo?.length) return out;
  const { parts, problem, soldOut, separately } = openCombo(item, dishes, area);
  out.comboText = comboText(parts);
  out.comboProblem = problem || (soldOut && `${soldOut} is sold out`) || undefined;
  if (separately > out.price) out.oldPrice = separately;
  return out;
}
const withContents = (text, description) => [text, description].filter(Boolean).join('. ');

// The most ordered dishes of the last 60 days: Map of dish id -> place (1 is the top). A dish
// needs 3 sold, so a new restaurant doesn't call its only order popular.
// ponytail: counted on every menu open; cache it for a few minutes if a restaurant gets very busy.
async function popularDishes(restaurantId) {
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
  const top = await Order.aggregate([
    { $match: { restaurant: restaurantId, status: { $ne: 'cancelled' }, createdAt: { $gte: since } } },
    { $unwind: '$items' },
    { $group: { _id: '$items.menuItem', sold: { $sum: '$items.quantity' } } },
    { $match: { sold: { $gte: 3 } } },
    { $sort: { sold: -1, _id: 1 } },
    { $limit: 8 },
  ]);
  return new Map(top.map((d, i) => [String(d._id), i + 1]));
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

  const [items, popular] = await Promise.all([
    MenuItem.find(filter).select('-recipe').sort(SORT), // recipes are the owner's business
    popularDishes(restaurant._id).catch(() => new Map()), // only decoration: the menu must open without it
  ]);
  // Each customer sees the price for their table's area; the area list itself stays private.
  const taxonomy = taxonomyFor(restaurant);
  const dishes = await withInside(items, restaurant._id);
  const priced = items.map((i) => {
    const out = withPath(i, taxonomy);
    out.price = i.priceIn(table.area);
    delete out.areaPrices;
    withCombo(out, i, dishes, table.area);
    if (out.comboText) out.description = withContents(out.comboText, i.description);
    const happy = ruleFor(restaurant, i);
    if (happy) out.happy = happy; // the normal price goes out with the rule: the screen lowers it when the time comes
    if (popular.has(String(i._id))) out.popular = popular.get(String(i._id));
    return out;
  });
  res.json({ success: true, items: priced.filter((i) => !i.comboProblem) });
}

// GET /api/menu/public/:restaurantId — public. The menu on the restaurant's website.
// Only the fields picked here go out: no recipe, stock or area prices.
async function getPublicMenu(req, res) {
  const restaurant = await openRestaurant(req.params.restaurantId);
  if (!restaurant) return fail(res, 404, 'Restaurant not found');
  const [items, popular] = await Promise.all([
    MenuItem.find({ restaurant: restaurant._id, isAvailable: true }).sort(SORT),
    popularDishes(restaurant._id).catch(() => new Map()),
  ]);
  const sections = Object.entries(taxonomyFor(restaurant)).map(([key, s]) => ({ key, label: s.label }));
  const inside = await withInside(items, restaurant._id);
  const combos = new Map(items.filter((i) => i.combo.length).map((i) => [i, openCombo(i, inside)]));
  const dishes = items.filter((i) => !combos.get(i)?.problem && !combos.get(i)?.soldOut).map((i) => ({
    _id: i._id,
    name: i.name,
    description: withContents(combos.has(i) && comboText(combos.get(i).parts), i.description),
    // A dish with sizes costs what its size costs: show the lowest, as "from".
    price: i.variants.length ? Math.min(...i.variants.map((v) => v.price)) : i.price,
    from: i.variants.length > 0,
    // To order from here (order and collect): sizes, add-ons and the happy hour rule.
    variants: i.variants.map(({ name, price }) => ({ name, price })),
    addons: (i.addons || []).map(({ name, price }) => ({ name, price })),
    happy: ruleFor(restaurant, i) || undefined,
    isVeg: i.isVeg ?? null, // null = not marked; never guess
    imageUrl: i.imageUrl || '',
    section: i.section,
    popular: popular.get(String(i._id)) || null,
    top: i.top,
    // For the same menu screen as at the tables (Frontend/src/utils/outside.js).
    group: i.group,
    subgroup: i.subgroup,
    nameHi: i.nameHi,
    descriptionHi: i.descriptionHi,
    comboText: combos.has(i) ? comboText(combos.get(i).parts) : undefined,
    oldPrice: combos.get(i)?.separately > i.price ? combos.get(i).separately : undefined,
    isAvailable: true,
  }));
  res.json({ success: true, sections, dishes, taxonomy: taxonomyFor(restaurant) });
}

// GET /api/menu/all — admin-only. Includes unavailable items for menu management.
async function getAllMenuItems(req, res) {
  const [items, taxonomy] = await Promise.all([MenuItem.find({ restaurant: req.restaurantId }).sort(SORT), myTaxonomy(req)]);
  const dishes = await withInside(items, req.restaurantId);
  res.json({ success: true, items: items.map((i) => ({ ...withCombo(withPath(i, taxonomy), i, dishes), combo: i.combo })) });
}

// Keeps only rows with an ingredient and an amount above 0.
function cleanRecipe(recipe) {
  return Array.isArray(recipe) ? recipe.filter((r) => r?.ingredient && Number(r.qty) > 0).map((r) => ({ ingredient: r.ingredient, qty: Number(r.qty) })) : [];
}

// What the admin form may set (the recipe is cleaned separately).
const FIELDS = ['name', 'description', 'price', 'section', 'group', 'subgroup', 'imageUrl', 'isAvailable', 'top', 'isVeg', 'nameHi', 'descriptionHi', 'stock', 'variants', 'addons', 'areaPrices', 'station'];

// POST /api/menu — admin-only
async function createMenuItem(req, res) {
  const { name, price, section, group, subgroup, recipe } = req.body;

  if (!name || price === undefined || !section || !group) return fail(res, 400, 'Fill in the name, price and category of the dish');

  // A combo gets its mark from what is inside. Never guessed: a wrong green mark is a real problem for the guest.
  if (!req.body.combo?.length && typeof req.body.isVeg !== 'boolean') return fail(res, 400, 'Choose Veg or Non-veg');

  // Two dishes with one name confuse the guest and the kitchen. sameName: the admin was asked and wants it anyway.
  if (req.body.sameName !== true) {
    const plain = (t) => String(t).trim().replace(/\s+/g, ' ').toLowerCase();
    const same = (await MenuItem.find({ restaurant: req.restaurantId }).select('name price isAvailable').lean()).find((m) => plain(m.name) === plain(name));
    if (same) return res.status(409).json({ success: false, code: 'SAME_NAME', message: `${same.name} is already on the menu at ₹${same.price}${same.isAvailable === false ? ', switched off' : ''}.` });
  }

  // The model's pre-validate hook checks that section/group/subgroup actually
  // exist together in the taxonomy.
  const item = new MenuItem({
    restaurant: req.restaurantId,
    ...Object.fromEntries(FIELDS.map((f) => [f, req.body[f]])),
    subgroup: subgroup || null,
    recipe: cleanRecipe(recipe),
  });
  if (req.body.combo !== undefined) await setCombo(item, req.body.combo);
  await item.save();

  await logAction(req, 'menu.add', `Added ${item.name} at ₹${item.price}`);
  res.status(201).json({ success: true, item: withPath(item, await myTaxonomy(req)) });
}

// PUT /api/menu/:id — admin-only
async function updateMenuItem(req, res) {
  const item = await MenuItem.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!item) return fail(res, 404, 'Menu item not found');

  // Loaded and saved rather than findByIdAndUpdate: document pre('validate') hooks
  // don't run on update queries, so the taxonomy check would be skipped entirely and
  // an edit could park an item in a category that doesn't exist.
  // Snapshot for the staff action log (the admin form sends every field, so compare values).
  const LOGGED = ['name', 'price', 'isAvailable', 'stock', 'variants', 'addons', 'areaPrices', 'combo'];
  const before = Object.fromEntries(LOGGED.map((f) => [f, JSON.stringify(item.toObject()[f] ?? null)]));
  for (const field of FIELDS) if (req.body[field] !== undefined) item[field] = req.body[field];
  if (req.body.recipe !== undefined) item.recipe = cleanRecipe(req.body.recipe);
  // Moving an item to a section that takes no subgroup must clear the stale one.
  if (req.body.subgroup === '' || req.body.subgroup === null) item.subgroup = null;

  // Also when only the sizes were sent: a combo must stay without them.
  if (req.body.combo !== undefined || item.combo.length) await setCombo(item, req.body.combo ?? item.combo);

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
  if (changed('combo')) changes.push('combo dishes changed');
  if (changes.length) await logAction(req, 'menu.edit', `${item.name}: ${changes.join(', ')}`);
  res.json({ success: true, item: withPath(item, await myTaxonomy(req)) });
}

// DELETE /api/menu/:id — admin-only
async function deleteMenuItem(req, res) {
  const mine = { restaurant: req.restaurantId };
  const inside = await MenuItem.find({ ...mine, 'combo.menuItem': String(req.params.id) }).select('name');
  if (inside.length) return fail(res, 409, `This dish is in ${inside.map((c) => c.name).join(', ')}. Change or delete the combo first.`);
  const item = await MenuItem.findOneAndDelete({ ...mine, _id: req.params.id });
  if (!item) return fail(res, 404, 'Menu item not found');
  await logAction(req, 'menu.delete', `Deleted ${item.name} (₹${item.price})`);
  res.json({ success: true, message: 'Menu item deleted' });
}

// PATCH /api/menu/:id/toggle-availability — admin or chef
async function toggleAvailability(req, res) {
  const item = await MenuItem.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!item) return fail(res, 404, 'Menu item not found');

  item.isAvailable = !item.isAvailable;
  await item.save();
  await logAction(req, 'menu.availability', `${item.name}: ${item.isAvailable ? 'back on menu' : 'marked sold out'}`);

  res.json({ success: true, item: withPath(item, await myTaxonomy(req)) });
}

module.exports = {
  getHappyHour,
  saveHappyHour,
  getTaxonomy,
  saveCategory,
  deleteCategory,
  getMenu,
  getPublicMenu,
  getAllMenuItems,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  toggleAvailability,
};
