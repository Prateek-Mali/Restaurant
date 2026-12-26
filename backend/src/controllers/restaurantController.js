const Restaurant = require('../models/Restaurant');
const Settings = require('../models/Settings');
const User = require('../models/User');
const { httpError, locationOn } = require('../utils/tenant');
const { logAction } = require('../utils/activity');
const { pinOk, DISCOUNT_LIMIT } = require('../utils/payPin');

// What an owner may change themselves. Status, plan and paid-until stay with the super admin.
const OWNER_FIELDS = ['name', 'ownerName', 'ownerPhone', 'ownerEmail', 'city', 'address', 'gstin', 'gstPercent', 'fssai', 'upiId', 'upiKind', 'logoUrl', 'phone', 'openAt', 'closeAt', 'discountLimit', 'chefBills'];
const LABELS = { name: 'name', ownerName: 'owner name', ownerPhone: 'owner phone', ownerEmail: 'owner email', city: 'city', address: 'address', gstin: 'GSTIN', gstPercent: 'GST rate', fssai: 'FSSAI', upiId: 'UPI ID', upiKind: 'UPI ID type', logoUrl: 'logo', phone: 'public phone', openAt: 'opening time', closeAt: 'closing time', discountLimit: 'discount limit', chefBills: 'payments by the chef' };
const DAY = 24 * 60 * 60 * 1000;

// These show a value also when none is saved.
const shownOf = (r) => ({ gstPercent: String(r.gstPercent ?? 5), discountLimit: String(r.discountLimit ?? DISCOUNT_LIMIT) });

// Safety switches that are open, shown in "Do this now" on the dashboard.
async function openChecks(r) {
  const limit = r.discountLimit ?? DISCOUNT_LIMIT;
  const pin = limit >= 100 || (await User.exists({ role: 'admin', active: true, $or: [{ restaurant: r._id }, { outlets: r._id }], payPin: { $type: 'string' } }));
  return { location: r.qrOrdering === false || locationOn(r), discountPin: Boolean(pin) };
}

function details(r, settings) {
  const daysLeft = r.paidUntil ? Math.ceil((r.paidUntil.getTime() + DAY - Date.now()) / DAY) - 1 : null; // 0 = ends today
  return {
    id: r._id,
    ...Object.fromEntries(OWNER_FIELDS.map((f) => [f, r[f] || ''])),
    ...shownOf(r),
    plan: r.plan || '',
    paidUntil: r.paidUntil,
    daysLeft,
    remind: daysLeft !== null && daysLeft <= settings.remindDays,
    supportPhone: settings.supportPhone,
    supportEmail: settings.supportEmail,
  };
}

// GET /api/restaurant — admin: my restaurant's details, plan and who to call for help.
async function getMine(req, res) {
  const [r, settings] = await Promise.all([Restaurant.findById(req.restaurantId), Settings.load()]);
  res.json({ success: true, restaurant: { ...details(r, settings), safe: await openChecks(r) } });
}

// PATCH /api/restaurant — admin. Only the fields that were sent change.
async function updateMine(req, res) {
  const r = await Restaurant.findById(req.restaurantId);
  const sent = OWNER_FIELDS.filter((f) => req.body?.[f] !== undefined);
  if (sent.some((f) => typeof req.body[f] !== 'string' || req.body[f].length > 300)) throw httpError(400, 'Please type shorter text');
  if (sent.includes('name') && !req.body.name.trim()) throw httpError(400, 'Restaurant name is required');
  const shown = shownOf(r);
  for (const f of sent) if ((shown[f] ?? (r[f] || '')) !== req.body[f].trim()) r[f] = req.body[f].trim() || null;
  if (!r.openAt !== !r.closeAt) throw httpError(400, 'Fill both the opening and the closing time, or leave both empty');
  const changed = r.modifiedPaths().filter((f) => LABELS[f]);
  if (['upiId', 'discountLimit', 'chefBills'].some((f) => changed.includes(f)) && !(await pinOk(req, res))) return; // or anyone at an open admin screen could send the money to themselves
  await r.save();
  // The UPI ID decides where customers' money goes, so the log says what it became. The same for the GST rate.
  if (changed.length) await logAction(req, 'restaurant.edit', `Changed ${changed.map((f) => ({ upiId: `UPI ID to ${r.upiId || 'none'}`, gstPercent: `GST rate to ${r.gstPercent ?? 5}%`, discountLimit: `discount limit to ${r.discountLimit ?? DISCOUNT_LIMIT}%`, chefBills: `payments by the chef to ${r.chefBills ? 'allowed' : 'not allowed'}`, upiKind: `UPI ID type to ${r.upiKind || 'personal'}` }[f] || LABELS[f])).join(', ')}`);
  res.json({ success: true, restaurant: details(r, await Settings.load()) });
}

module.exports = { getMine, updateMine };
