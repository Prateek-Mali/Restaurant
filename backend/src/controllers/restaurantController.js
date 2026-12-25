const Restaurant = require('../models/Restaurant');
const Settings = require('../models/Settings');
const { httpError } = require('../utils/tenant');
const { logAction } = require('../utils/activity');
const { pinOk } = require('../utils/payPin');

// What an owner may change themselves. Status, plan and paid-until stay with the super admin.
const OWNER_FIELDS = ['name', 'ownerName', 'ownerPhone', 'ownerEmail', 'city', 'address', 'gstin', 'gstPercent', 'fssai', 'upiId', 'upiKind', 'logoUrl', 'phone', 'openAt', 'closeAt'];
const LABELS = { name: 'name', ownerName: 'owner name', ownerPhone: 'owner phone', ownerEmail: 'owner email', city: 'city', address: 'address', gstin: 'GSTIN', gstPercent: 'GST rate', fssai: 'FSSAI', upiId: 'UPI ID', upiKind: 'UPI ID type', logoUrl: 'logo', phone: 'public phone', openAt: 'opening time', closeAt: 'closing time' };
const DAY = 24 * 60 * 60 * 1000;

function details(r, settings) {
  const daysLeft = r.paidUntil ? Math.ceil((r.paidUntil.getTime() + DAY - Date.now()) / DAY) - 1 : null; // 0 = ends today
  return {
    id: r._id,
    ...Object.fromEntries(OWNER_FIELDS.map((f) => [f, r[f] || ''])),
    gstPercent: String(r.gstPercent ?? 5),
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
  res.json({ success: true, restaurant: details(r, settings) });
}

// PATCH /api/restaurant — admin. Only the fields that were sent change.
async function updateMine(req, res) {
  const r = await Restaurant.findById(req.restaurantId);
  const sent = OWNER_FIELDS.filter((f) => req.body?.[f] !== undefined);
  if (sent.some((f) => typeof req.body[f] !== 'string' || req.body[f].length > 300)) throw httpError(400, 'Please type shorter text');
  if (sent.includes('name') && !req.body.name.trim()) throw httpError(400, 'Restaurant name is required');
  for (const f of sent) if ((r[f] || '') !== req.body[f].trim()) r[f] = req.body[f].trim() || null;
  if (!r.openAt !== !r.closeAt) throw httpError(400, 'Fill both the opening and the closing time, or leave both empty');
  const changed = r.modifiedPaths().filter((f) => LABELS[f]);
  if (changed.includes('upiId') && !(await pinOk(req, res))) return; // or anyone at an open admin screen could send the money to themselves
  await r.save();
  // The UPI ID decides where customers' money goes, so the log says what it became. The same for the GST rate.
  if (changed.length) await logAction(req, 'restaurant.edit', `Changed ${changed.map((f) => ({ upiId: `UPI ID to ${r.upiId || 'none'}`, gstPercent: `GST rate to ${r.gstPercent ?? 5}%`, upiKind: `UPI ID type to ${r.upiKind || 'personal'}` }[f] || LABELS[f])).join(', ')}`);
  res.json({ success: true, restaurant: details(r, await Settings.load()) });
}

module.exports = { getMine, updateMine };
