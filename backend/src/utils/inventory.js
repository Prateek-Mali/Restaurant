const Order = require('../models/Order');
const MenuItem = require('../models/MenuItem');
const Ingredient = require('../models/Ingredient');

// Takes each order's ingredients out of stock once, when cooking starts (or when it's
// settled without ever going through the kitchen). The stockUsed flag is set atomically,
// so a second call for the same order does nothing.
async function useIngredients(orderIds) {
  for (const id of orderIds) {
    const order = await Order.findOneAndUpdate({ _id: id, stockUsed: { $ne: true } }, { stockUsed: true });
    if (!order) continue;

    const dishes = await MenuItem.find({ _id: { $in: order.items.map((i) => i.menuItem) } }).select('recipe');
    const recipes = new Map(dishes.map((d) => [String(d._id), d.recipe || []]));
    const need = new Map();
    for (const item of order.items) {
      for (const r of recipes.get(String(item.menuItem)) || []) {
        const key = String(r.ingredient);
        need.set(key, (need.get(key) || 0) + r.qty * item.quantity * (item.portion ?? 1));
      }
    }
    if (!need.size) continue;
    await Ingredient.bulkWrite(
      [...need].map(([ingredient, qty]) => ({
        // restaurant in the filter: a recipe can never touch another restaurant's stock
        updateOne: { filter: { _id: ingredient, restaurant: order.restaurant }, update: { $inc: { stock: -qty } } },
      }))
    );
  }
}

module.exports = { useIngredients };
