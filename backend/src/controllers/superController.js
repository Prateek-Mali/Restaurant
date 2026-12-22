const mongoose = require('mongoose');
const Restaurant = require('../models/Restaurant');
const User = require('../models/User');
const Table = require('../models/Table');
const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const Payment = require('../models/Payment');
const ErrorLog = require('../models/ErrorLog');
const Ingredient = require('../models/Ingredient');
const StockLog = require('../models/StockLog');
const { httpError } = require('../utils/tenant');

// Everything here is for the platform owner (role superadmin) only.

const EDITABLE = ['name', 'ownerName', 'ownerPhone', 'ownerEmail', 'city', 'status', 'paidUntil', 'upiId', 'address', 'gstin', 'fssai', 'logoUrl'];

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function pick(body) {
  const out = {};
  for (const key of EDITABLE) if (body[key] !== undefined) out[key] = body[key] === '' ? null : body[key];
  return out;
}

async function findRestaurant(id) {
  const restaurant = await Restaurant.findById(id);
  if (!restaurant) throw httpError(404, 'Restaurant not found');
  return restaurant;
}

// Groups a per-restaurant aggregation into a { restaurantId: value } map.
function byRestaurant(rows, field) {
  return Object.fromEntries(rows.map((r) => [String(r._id), r[field]]));
}

// GET /api/super/restaurants — every restaurant with live numbers, so the owner
// can see at a glance who is busy, who went quiet and who has errors.
async function listRestaurants(req, res) {
  const today = startOfToday();
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [restaurants, tables, staff, todayOrders, lastOrders, errors] = await Promise.all([
    Restaurant.find().sort({ createdAt: -1 }),
    Table.aggregate([{ $group: { _id: '$restaurant', count: { $sum: 1 } } }]),
    User.aggregate([{ $match: { restaurant: { $ne: null } } }, { $group: { _id: '$restaurant', count: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: { createdAt: { $gte: today }, status: { $ne: 'cancelled' } } },
      { $group: { _id: '$restaurant', count: { $sum: 1 }, revenue: { $sum: { $subtract: ['$totalAmount', { $ifNull: ['$discount', 0] }] } } } },
    ]),
    Order.aggregate([{ $group: { _id: '$restaurant', last: { $max: '$createdAt' } } }]),
    ErrorLog.aggregate([
      { $match: { createdAt: { $gte: dayAgo }, restaurant: { $ne: null } } },
      { $group: { _id: '$restaurant', count: { $sum: 1 } } },
    ]),
  ]);

  const tableCount = byRestaurant(tables, 'count');
  const staffCount = byRestaurant(staff, 'count');
  const ordersToday = byRestaurant(todayOrders, 'count');
  const revenueToday = byRestaurant(todayOrders, 'revenue');
  const lastOrderAt = byRestaurant(lastOrders, 'last');
  const errors24h = byRestaurant(errors, 'count');

  res.json({
    success: true,
    restaurants: restaurants.map((r) => {
      const id = String(r._id);
      return {
        ...r.toObject(),
        blockReason: r.blockReason(),
        stats: {
          tables: tableCount[id] || 0,
          staff: staffCount[id] || 0,
          ordersToday: ordersToday[id] || 0,
          revenueToday: revenueToday[id] || 0,
          lastOrderAt: lastOrderAt[id] || null,
          errors24h: errors24h[id] || 0,
        },
      };
    }),
  });
}

// POST /api/super/restaurants — creates a restaurant and its first admin login
// in one step. Body: restaurant fields + admin: { name, email, password }.
async function createRestaurant(req, res) {
  const { admin } = req.body;
  if (!req.body.name) throw httpError(400, 'Restaurant name is required');
  if (!admin?.name || !admin?.email || !admin?.password) {
    throw httpError(400, 'Owner login needs a name, email and password');
  }
  if (admin.password.length < 6) throw httpError(400, 'Password must be at least 6 characters');
  if (await User.exists({ email: admin.email.toLowerCase() })) {
    throw httpError(409, 'A user with this email already exists');
  }

  const restaurant = await Restaurant.create(pick(req.body));
  try {
    await User.create({
      name: admin.name,
      email: admin.email.toLowerCase(),
      password: admin.password,
      role: 'admin',
      restaurant: restaurant._id,
    });
  } catch (err) {
    // No half-created restaurants without a login.
    await Restaurant.deleteOne({ _id: restaurant._id });
    throw err;
  }

  res.status(201).json({ success: true, restaurant });
}

// GET /api/super/restaurants/:id — one restaurant with its staff and recent errors.
async function getRestaurant(req, res) {
  const restaurant = await findRestaurant(req.params.id);
  const [staff, tables, menuItems, totals, recentErrors] = await Promise.all([
    User.find({ restaurant: restaurant._id }).sort({ createdAt: 1 }),
    Table.countDocuments({ restaurant: restaurant._id }),
    MenuItem.countDocuments({ restaurant: restaurant._id }),
    Order.aggregate([
      { $match: { restaurant: restaurant._id, status: 'paid' } },
      { $group: { _id: null, revenue: { $sum: { $subtract: ['$totalAmount', { $ifNull: ['$discount', 0] }] } }, orders: { $sum: 1 } } },
    ]),
    ErrorLog.find({ restaurant: restaurant._id }).sort({ createdAt: -1 }).limit(20),
  ]);

  res.json({
    success: true,
    restaurant: { ...restaurant.toObject(), blockReason: restaurant.blockReason() },
    staff,
    stats: {
      tables,
      menuItems,
      lifetimeRevenue: totals[0]?.revenue || 0,
      paidOrders: totals[0]?.orders || 0,
    },
    recentErrors,
  });
}

// PATCH /api/super/restaurants/:id — edit details, suspend/resume, set paidUntil.
async function updateRestaurant(req, res) {
  const restaurant = await findRestaurant(req.params.id);
  Object.assign(restaurant, pick(req.body));
  await restaurant.save();
  res.json({ success: true, restaurant: { ...restaurant.toObject(), blockReason: restaurant.blockReason() } });
}

// DELETE /api/super/restaurants/:id — removes the restaurant and ALL its data.
// The caller must send the exact restaurant name as confirmName, so a stray
// click can't wipe a customer.
async function deleteRestaurant(req, res) {
  const restaurant = await findRestaurant(req.params.id);
  if (req.body?.confirmName !== restaurant.name) {
    throw httpError(400, 'Type the restaurant name exactly to confirm deletion');
  }

  const filter = { restaurant: restaurant._id };
  await Promise.all([
    Order.deleteMany(filter),
    Payment.deleteMany(filter),
    MenuItem.deleteMany(filter),
    Table.deleteMany(filter),
    User.deleteMany(filter),
    ErrorLog.deleteMany(filter),
    Ingredient.deleteMany(filter),
    StockLog.deleteMany(filter),
  ]);
  await Restaurant.deleteOne({ _id: restaurant._id });

  res.json({ success: true, message: `${restaurant.name} and all its data were deleted` });
}

// POST /api/super/restaurants/:id/staff — add another login to a restaurant.
async function addStaff(req, res) {
  const restaurant = await findRestaurant(req.params.id);
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) throw httpError(400, 'name, email and password are required');
  if (!User.STAFF_ROLES.includes(role)) throw httpError(400, 'role must be one of: ' + User.STAFF_ROLES.join(', '));
  if (await User.exists({ email: email.toLowerCase() })) throw httpError(409, 'A user with this email already exists');

  const user = await User.create({ name, email: email.toLowerCase(), password, role, restaurant: restaurant._id });
  res.status(201).json({ success: true, user });
}

async function findStaff(req) {
  const user = await User.findOne({ _id: req.params.userId, restaurant: req.params.id });
  if (!user) throw httpError(404, 'Staff member not found');
  return user;
}

// PATCH /api/super/restaurants/:id/staff/:userId — reset password and/or
// turn a login on or off. Body: { password?, active? }.
async function updateStaff(req, res) {
  const user = await findStaff(req);
  const { password, active } = req.body;
  if (password !== undefined) {
    if (password.length < 6) throw httpError(400, 'Password must be at least 6 characters');
    user.password = password;
  }
  if (active !== undefined) user.active = Boolean(active);
  await user.save();
  res.json({ success: true, user });
}

// DELETE /api/super/restaurants/:id/staff/:userId
async function deleteStaff(req, res) {
  const user = await findStaff(req);
  await user.deleteOne();
  res.json({ success: true, message: 'Staff member removed' });
}

// GET /api/super/errors — the latest 200, newest first. Old ones expire by TTL.
async function listErrors(req, res) {
  const errors = await ErrorLog.find().sort({ createdAt: -1 }).limit(200).populate('restaurant', 'name');
  res.json({ success: true, errors });
}

// GET /api/super/health — is the platform itself OK?
async function getHealth(req, res) {
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [restaurants, activeRestaurants, ordersToday, errors24h] = await Promise.all([
    Restaurant.countDocuments(),
    Restaurant.countDocuments({ status: 'active' }),
    Order.countDocuments({ createdAt: { $gte: startOfToday() } }),
    ErrorLog.countDocuments({ createdAt: { $gte: dayAgo } }),
  ]);
  const DB_STATES = ['disconnected', 'connected', 'connecting', 'disconnecting'];

  res.json({
    success: true,
    health: {
      database: DB_STATES[mongoose.connection.readyState] || 'unknown',
      uptimeSeconds: Math.round(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      restaurants,
      activeRestaurants,
      ordersToday,
      errors24h,
    },
  });
}

module.exports = {
  listRestaurants,
  createRestaurant,
  getRestaurant,
  updateRestaurant,
  deleteRestaurant,
  addStaff,
  updateStaff,
  deleteStaff,
  listErrors,
  getHealth,
};
