const MenuItem = require('../models/MenuItem');
const { httpError } = require('./tenant');

// A combo is a dish with its own price that contains other dishes: burger + cold drink for ₹149.
// The dishes inside are looked up fresh each time, so their stock, recipe and station always count.

// Map of id → dish, for these dishes and everything inside their combos.
async function withInside(items, restaurantId) {
  const ids = items.flatMap((i) => (i.combo || []).map((c) => c.menuItem));
  const inside = ids.length ? await MenuItem.find({ _id: { $in: ids }, restaurant: restaurantId }) : [];
  return new Map([...inside, ...items].map((d) => [String(d._id), d]));
}

// What is in a combo now: { parts, problem, soldOut, separately }.
function openCombo(item, dishes, area) {
  const out = { parts: [], problem: null, soldOut: null, separately: 0 };
  for (const c of item.combo || []) {
    const d = dishes.get(String(c.menuItem));
    const size = d?.variants?.length ? d.variants.find((v) => v.name === c.variant) : null;
    if (!d) return { ...out, problem: 'A dish in this combo was deleted' };
    if (d.variants?.length && !size) return { ...out, problem: `Pick a size for ${d.name} in this combo` };
    if (!d.isAvailable) out.soldOut ||= d.name;
    out.separately += (size ? size.price : d.priceIn(area)) * c.qty;
    out.parts.push({ menuItem: d._id, name: size ? `${size.name} ${d.name}` : d.name, qty: c.qty, portion: size?.portion ?? 1, station: d.station || '' });
  }
  return out;
}

const comboText = (parts) => parts.map((p) => (p.qty > 1 ? `${p.qty} ${p.name}` : p.name)).join(' + ');

// Every dish an order line uses, for stock and recipes: the line itself, and what is in its combo.
const dishesIn = (line) => [
  { menuItem: line.menuItem, quantity: line.quantity, portion: line.portion ?? 1 },
  ...(line.parts || []).map((p) => ({ menuItem: p.menuItem, quantity: line.quantity * p.qty, portion: p.portion ?? 1 })),
];

// Checks the admin's combo and puts it on the dish. Its food mark follows what is inside.
async function setCombo(item, combo) {
  if (!Array.isArray(combo) || combo.length > 10) throw httpError(400, 'A combo can have up to 10 dishes');
  const rows = combo.map((c) => ({ menuItem: String(c?.menuItem), variant: typeof c?.variant === 'string' && c.variant ? c.variant : undefined, qty: Number(c?.qty) }));
  if (rows.some((c) => !/^[0-9a-f]{24}$/.test(c.menuItem))) throw httpError(400, 'Pick every dish in the combo');
  if (rows.some((c) => !Number.isInteger(c.qty) || c.qty < 1 || c.qty > 20)) throw httpError(400, 'How many of each dish: 1 to 20');
  item.combo = rows;
  if (!rows.length) return;
  if (item.variants?.length) throw httpError(400, 'A combo has one price, so it can\'t have sizes');
  const dishes = await withInside([item], item.restaurant);
  if (rows.some((c) => c.menuItem === String(item._id) || dishes.get(c.menuItem)?.combo?.length)) throw httpError(400, 'A combo can\'t have another combo inside');
  if (await MenuItem.exists({ restaurant: item.restaurant, 'combo.menuItem': item._id })) throw httpError(400, 'This dish is inside a combo, so it can\'t be a combo itself');
  const { problem } = openCombo(item, dishes);
  if (problem) throw httpError(400, problem);
  const marks = rows.map((c) => dishes.get(c.menuItem).isVeg);
  item.isVeg = marks.includes(false) ? false : marks.every((v) => v === true) ? true : null;
}

module.exports = { withInside, openCombo, comboText, dishesIn, setCombo };
