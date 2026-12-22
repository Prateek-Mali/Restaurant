// Self-check for recipe stock. Runs on a LOCAL throwaway database only.
// Usage: TEST_MONGO_URI=mongodb://127.0.0.1:27027/inventory-check node scripts/check-inventory.js
const assert = require('assert');
const mongoose = require('mongoose');
const Order = require('../src/models/Order');
const MenuItem = require('../src/models/MenuItem');
const Ingredient = require('../src/models/Ingredient');
const { useIngredients } = require('../src/utils/inventory');

const uri = process.env.TEST_MONGO_URI;
if (!uri || !/^mongodb:\/\/(127\.0\.0\.1|localhost)/.test(uri)) {
  console.error('Set TEST_MONGO_URI to a local database (never the live one).');
  process.exit(1);
}

(async () => {
  await mongoose.connect(uri);
  const clear = () => Promise.all([Order.deleteMany({}), MenuItem.deleteMany({}), Ingredient.deleteMany({})]);
  await clear(); // local test database only (checked above)
  const restaurant = new mongoose.Types.ObjectId();
  const other = new mongoose.Types.ObjectId();

  const paneer = await Ingredient.create({ restaurant, name: 'Paneer', unit: 'g', stock: 500 });
  const oil = await Ingredient.create({ restaurant, name: 'Oil', unit: 'ml', stock: 1000 });
  const theirs = await Ingredient.create({ restaurant: other, name: 'Their paneer', unit: 'g', stock: 500 });
  const tikka = await MenuItem.create({
    restaurant, name: 'Paneer Tikka', price: 280, section: 'starters', group: 'hot',
    recipe: [{ ingredient: paneer._id, qty: 100 }, { ingredient: oil._id, qty: 20 }, { ingredient: theirs._id, qty: 100 }],
  });
  const order = await Order.create({ restaurant, table: new mongoose.Types.ObjectId(), items: [{ menuItem: tikka._id, name: 'Paneer Tikka', price: 280, quantity: 3 }] });

  await useIngredients([order._id]);
  assert.strictEqual((await Ingredient.findById(paneer._id)).stock, 200, '500 g − 3 × 100 g = 200 g');
  assert.strictEqual((await Ingredient.findById(oil._id)).stock, 940, '1000 ml − 3 × 20 ml = 940 ml');
  assert.strictEqual((await Ingredient.findById(theirs._id)).stock, 500, "another restaurant's stock is never touched");

  await useIngredients([order._id]);
  assert.strictEqual((await Ingredient.findById(paneer._id)).stock, 200, 'second call for the same order does nothing');

  console.log('inventory check: all passed');
  await clear();
  await mongoose.disconnect();
})().catch((e) => {
  console.error('FAILED:', e.message);
  process.exit(1);
});
