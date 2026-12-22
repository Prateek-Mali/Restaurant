/* Import ingredients + recipes for one restaurant from a JSON file:
 *   { "ingredients": [{ name, unit, stock?, alertAt?, cost?, supplierName?, supplierPhone? }],
 *     "recipes":     [{ dish, price, ingredient, qty }] }
 * Run: node scripts/import-recipes.js recipes.json --restaurant "TMC" [--dry-run]
 * - Ingredients are matched by name (case ignored); existing stock is kept when the file has none.
 * - A dish is matched by name + price and its recipe is replaced. Dishes not in the file are left alone.
 * - Nothing is written if any row is wrong. */
require('dotenv').config();
const fs = require('fs');
const mongoose = require('mongoose');
const Restaurant = require('../src/models/Restaurant');
const Ingredient = require('../src/models/Ingredient');
const MenuItem = require('../src/models/MenuItem');

const args = process.argv.slice(2);
const file = args[0];
const restName = args[args.indexOf('--restaurant') + 1];
const dryRun = args.includes('--dry-run');
if (!file || !args.includes('--restaurant')) {
  console.log('Usage: node scripts/import-recipes.js recipes.json --restaurant "TMC" [--dry-run]');
  process.exit(1);
}

const num = (v) => (v === '' || v == null ? null : Number(v));
const key = (s) => String(s).trim().toLowerCase();

(async () => {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errors = [];

  const ings = new Map();
  for (const r of data.ingredients) {
    if (!['g', 'ml', 'pcs'].includes(r.unit)) errors.push(`Ingredient ${r.name}: unit must be g, ml or pcs`);
    if (ings.has(key(r.name))) errors.push(`Ingredient ${r.name} is listed twice`);
    ings.set(key(r.name), r);
  }
  const recipes = new Map(); // "dish|price" -> [{ingredient, qty}]
  for (const r of data.recipes) {
    const qty = num(r.qty);
    if (!ings.has(key(r.ingredient))) errors.push(`${r.dish} ${r.price}: ${r.ingredient} is not in the ingredient list`);
    if (!(qty > 0)) errors.push(`${r.dish} ${r.price}: ${r.ingredient} qty must be a number above 0`);
    const k = `${key(r.dish)}|${Number(r.price)}`;
    const rows = recipes.get(k) || [];
    if (rows.some((x) => key(x.ingredient) === key(r.ingredient))) errors.push(`${r.dish} ${r.price}: ${r.ingredient} is listed twice`);
    rows.push({ ingredient: r.ingredient, qty });
    recipes.set(k, rows);
  }

  await mongoose.connect(process.env.MONGO_URI);
  const restaurant = await Restaurant.findOne({ name: restName });
  if (!restaurant) errors.push(`Restaurant "${restName}" not found`);
  const dishes = restaurant ? await MenuItem.find({ restaurant: restaurant._id }) : [];
  const matched = new Set();
  for (const d of dishes) if (recipes.has(`${key(d.name)}|${d.price}`)) matched.add(`${key(d.name)}|${d.price}`);
  for (const k of recipes.keys()) if (!matched.has(k)) errors.push(`No dish on the menu for "${k.replace('|', '" at ₹')}`);

  if (errors.length) {
    console.log(`Not imported. ${errors.length} problem(s):\n- ` + errors.join('\n- '));
    return mongoose.disconnect().then(() => process.exit(1));
  }

  // Ingredients: update by name, or create.
  const existing = new Map((await Ingredient.find({ restaurant: restaurant._id })).map((i) => [key(i.name), i]));
  let created = 0, updated = 0;
  const idOf = new Map();
  for (const r of ings.values()) {
    const fields = { name: r.name.trim(), unit: r.unit, alertAt: num(r.alertAt) || 0, cost: num(r.cost) || 0 };
    if (r.supplierName) fields.supplierName = r.supplierName;
    if (r.supplierPhone) fields.supplierPhone = String(r.supplierPhone);
    if (num(r.stock) != null) fields.stock = num(r.stock);
    let doc = existing.get(key(r.name));
    if (doc) { doc.set(fields); updated++; } else { doc = new Ingredient({ restaurant: restaurant._id, ...fields }); created++; }
    if (!dryRun) await doc.save();
    idOf.set(key(r.name), doc._id);
  }

  // Recipes: replace on every matched dish (both copies if a dish is listed twice at one price).
  let dishCount = 0;
  for (const d of dishes) {
    const rows = recipes.get(`${key(d.name)}|${d.price}`);
    if (!rows) continue;
    d.recipe = rows.map((x) => ({ ingredient: idOf.get(key(x.ingredient)), qty: x.qty }));
    if (!dryRun) await d.save();
    dishCount++;
  }

  const skipped = dishes.filter((d) => !recipes.has(`${key(d.name)}|${d.price}`)).map((d) => `${d.name} ₹${d.price}`);
  console.log(`${dryRun ? '[dry run] Would import' : 'Imported'} for ${restaurant.name}:`);
  console.log(`- ingredients: ${created} new, ${updated} updated`);
  console.log(`- recipes set on ${dishCount} dishes`);
  if (skipped.length) console.log(`- dishes with no recipe in the file (left as they were): ${skipped.join(', ')}`);
  await mongoose.disconnect();
})();
