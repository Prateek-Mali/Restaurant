const mongoose = require('mongoose');
const { SECTIONS, taxonomyFor, subgroupsOf, validateCategory } = require('../config/menuTaxonomy');
const Restaurant = require('./Restaurant');


const menuItemSchema = new mongoose.Schema({
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  // Optional Hindi text; customers who pick हिंदी see these, else the English.
  nameHi: { type: String, trim: true },
  descriptionHi: { type: String, trim: true },
  price: { type: Number, required: true, min: 0 },

  section: { type: String, required: true, enum: SECTIONS },
  group: { type: String, required: true },
  subgroup: { type: String, default: null },

  imageUrl: { type: String },
  // true = veg, false = non-veg, unset = not marked yet.
  isVeg: { type: Boolean },
  isAvailable: { type: Boolean, default: true },
  // The admin wants it first on the menu. true or not there at all: a saved false would sort before the dishes without it.
  top: { type: Boolean, set: (v) => (v === true ? true : undefined) },
  // Portions left. null = not tracked (no limit). Orders lower it; at 0 the dish goes sold out.
  stock: { type: Number, min: 0, default: null },
  // Raw material for ONE plate, e.g. [{ ingredient: paneer, qty: 100 }] in the ingredient's unit.
  recipe: [
    {
      _id: false,
      ingredient: { type: mongoose.Schema.Types.ObjectId, ref: 'Ingredient', required: true },
      qty: { type: Number, required: true, min: 0 },
    },
  ],
  // Optional sizes, e.g. Half ₹160 / Full ₹280. When set, the customer must pick one and its
  // price replaces the dish price. portion scales the recipe (Half = 0.5).
  variants: [{ _id: false, name: { type: String, required: true, trim: true }, price: { type: Number, required: true, min: 0 }, portion: { type: Number, min: 0, default: 1 } }],
  // Optional extras the customer can tick, e.g. Extra cheese ₹30.
  addons: [{ _id: false, name: { type: String, required: true, trim: true }, price: { type: Number, required: true, min: 0 } }],
  // Which counter makes it: e.g. Kitchen, Bar, Tandoor. Empty = Kitchen. Each station's screen shows only its dishes.
  station: { type: String, trim: true, maxlength: 30, default: '' },
  // Optional price per table area, e.g. [{ area: 'AC hall', price: 150 }]. Other areas pay price.
  areaPrices: [{ _id: false, area: { type: String, required: true, trim: true }, price: { type: Number, required: true, min: 0 } }],
  // Not empty = a combo: one price for all these dishes. See utils/combo.js.
  combo: [{ _id: false, menuItem: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem', required: true }, variant: String, qty: { type: Number, default: 1, min: 1 } }],
  createdAt: { type: Date, default: Date.now },
});

menuItemSchema.pre('validate', async function validateTaxonomy() {
  if (!['section', 'group', 'subgroup'].some((f) => this.isModified(f))) return; // sold out, price…: nothing to check
  const taxonomy = taxonomyFor(await Restaurant.findById(this.restaurant).select('categories'));
  if (!subgroupsOf(taxonomy, this.section, this.group).length) this.subgroup = null;

  const error = validateCategory(taxonomy, {
    section: this.section,
    group: this.group,
    subgroup: this.subgroup || undefined,
  });

  if (error) this.invalidate('category', error);
});

// The dish price for a table in this area (area names match ignoring case).
// ponytail: sizes keep their own prices in every area; add per-area size prices if a client needs them.
menuItemSchema.methods.priceIn = function priceIn(area) {
  const a = String(area || '').trim().toLowerCase();
  const hit = a && (this.areaPrices || []).find((p) => p.area.toLowerCase() === a);
  return hit ? hit.price : this.price;
};

// Makes browsing by section/group fast once the menu grows.
menuItemSchema.index({ restaurant: 1, section: 1, group: 1, subgroup: 1 });

module.exports = mongoose.model('MenuItem', menuItemSchema);
