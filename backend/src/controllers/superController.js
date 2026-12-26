const mongoose = require('mongoose');
const Restaurant = require('../models/Restaurant');
const { mailReady } = require('../utils/dailySummary');
const { sendVerify, NO_MAIL } = require('../utils/verifyEmail');
const User = require('../models/User');
const Table = require('../models/Table');
const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const ErrorLog = require('../models/ErrorLog');
const Ingredient = require('../models/Ingredient');
const PurchaseOrder = require('../models/PurchaseOrder');
const StockLog = require('../models/StockLog');
const CashCheck = require('../models/CashCheck');
const DayClose = require('../models/DayClose');
const Expense = require('../models/Expense');
const Photo = require('../models/Photo');
const Settings = require('../models/Settings');
const { startOfIndianDay } = require('../utils/dailySummary');
const { sendRenewed } = require('../utils/planMail');
const { soldIn, SOLD_AT } = require('../utils/dateFilter');
const { billsToSave, sendBills } = require('../utils/billsCsv');
const { httpError } = require('../utils/tenant');
const { recheckStaff } = require('../config/socket');

// Everything here is for the platform owner (role superadmin) only.

const EDITABLE = ['name', 'ownerName', 'ownerPhone', 'ownerEmail', 'city', 'status', 'paidUntil', 'upiId', 'upiKind', 'address', 'gstin', 'gstPercent', 'fssai', 'logoUrl'];

const SOLD = { $subtract: ['$totalAmount', { $ifNull: ['$discount', 0] }] }; // what the customer really paid
const NET = { $divide: [SOLD, { $add: [1, { $divide: [{ $ifNull: ['$gstPercent', 5] }, 100] }] }] }; // without the GST inside it
const dayAgo = () => new Date(Date.now() - 24 * 60 * 60 * 1000);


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
  const [restaurants, tables, staff, todayOrders, todaySales, lastOrders, errors] = await Promise.all([
    Restaurant.find().sort({ createdAt: -1 }),
    Table.aggregate([{ $group: { _id: '$restaurant', count: { $sum: 1 } } }]),
    User.aggregate([{ $match: { restaurant: { $ne: null } } }, { $group: { _id: '$restaurant', count: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: { createdAt: { $gte: startOfIndianDay() }, status: { $ne: 'cancelled' } } },
      { $group: { _id: '$restaurant', count: { $sum: 1 } } },
    ]),
    Order.aggregate([{ $match: { status: 'paid', ...soldIn({ $gte: startOfIndianDay() }) } }, { $group: { _id: '$restaurant', revenue: { $sum: SOLD } } }]),
    Order.aggregate([{ $group: { _id: '$restaurant', last: { $max: '$createdAt' } } }]),
    ErrorLog.aggregate([
      { $match: { createdAt: { $gte: dayAgo() }, restaurant: { $ne: null } } },
      { $group: { _id: '$restaurant', count: { $sum: 1 } } },
    ]),
  ]);

  const tableCount = byRestaurant(tables, 'count');
  const staffCount = byRestaurant(staff, 'count');
  const ordersToday = byRestaurant(todayOrders, 'count');
  const revenueToday = byRestaurant(todaySales, 'revenue');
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
  if (typeof admin.email !== 'string') throw httpError(400, 'Enter a valid email');
  if (await User.exists({ email: admin.email.toLowerCase() })) {
    throw httpError(409, 'A user with this email already exists');
  }

  const restaurant = await Restaurant.create(pick(req.body));
  let owner;
  try {
    owner = await User.create({
      mustVerify: mailReady() || undefined,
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

  const mail = await sendVerify(owner);
  res.status(201).json({ success: true, restaurant, linkSent: Boolean(mail.sent) });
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
      { $group: { _id: null, revenue: { $sum: SOLD }, orders: { $sum: 1 } } },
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

// The day a plan ends if it is renewed now: after the time already paid for, or from today when
// that is over (or was never set). 31 Jan + 1 month = 28 Feb.
function planEnd(paidUntil, months, now = Date.now()) {
  const today = new Date(now + 5.5 * 60 * 60 * 1000); // the date in India
  today.setUTCHours(0, 0, 0, 0);
  const from = paidUntil && paidUntil > today ? paidUntil : today;
  const end = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(from.getUTCDate(), lastDay));
  return end;
}

// POST /api/super/restaurants/:id/renew { planId } — the owner paid: move paid-until on by the plan.
async function renewRestaurant(req, res) {
  const [restaurant, settings] = await Promise.all([findRestaurant(req.params.id), Settings.load()]);
  const plan = settings.plans.find((p) => String(p._id) === req.body?.planId);
  if (!plan) throw httpError(400, 'Pick a plan');
  restaurant.paidUntil = planEnd(restaurant.paidUntil, plan.months);
  restaurant.plan = plan.name;
  await restaurant.save();
  sendRenewed(restaurant).catch((e) => console.error('Renewed email:', e.message)); // the renewal never waits for it
  res.json({ success: true, restaurant: { ...restaurant.toObject(), blockReason: restaurant.blockReason() } });
}

// GET / PUT /api/super/settings — plans, support contact, free trial and reminder days.
async function getSettings(req, res) {
  res.json({ success: true, settings: await Settings.load() });
}
async function saveSettings(req, res) {
  const settings = await Settings.load();
  for (const f of ['supportPhone', 'supportEmail', 'trialDays', 'remindDays', 'plans', 'otpTestPhone', 'otpTestCode']) if (req.body?.[f] !== undefined) settings[f] = req.body[f];
  await settings.save();
  res.json({ success: true, settings });
}

// GET /api/super/restaurants/:id/bills — every bill as a CSV file.
async function downloadBills(req, res) {
  const { _id } = await findRestaurant(req.params.id);
  await sendBills(res, _id, { done: (billsSaved) => Restaurant.updateOne({ _id }, { billsSaved }) });
}

// DELETE /api/super/restaurants/:id — removes the restaurant and its data, but never its bills.
// The caller must send the exact restaurant name as confirmName, so a stray
// click can't wipe a customer.
async function deleteRestaurant(req, res) {
  const restaurant = await findRestaurant(req.params.id);
  if (req.body?.confirmName !== restaurant.name) {
    throw httpError(400, 'Type the restaurant name exactly to confirm deletion');
  }

  if ((restaurant.billsSaved || 0) !== (await billsToSave(restaurant._id))) throw httpError(409, 'Download all bills first');

  // An owner of several outlets keeps their login: move it to another outlet, then unlink this one.
  for (const owner of await User.find({ restaurant: restaurant._id, role: 'admin', 'outlets.1': { $exists: true } })) {
    owner.restaurant = owner.outlets.find((o) => !o.equals(restaurant._id));
    await owner.save();
  }
  await User.updateMany({ outlets: restaurant._id }, { $pull: { outlets: restaurant._id } });

  // Bill and ActivityLog are left out on purpose: they are kept for 8 years.
  const everything = [Order, MenuItem, Table, User, ErrorLog, require('../models/CollectOrder'), Ingredient, StockLog, CashCheck, DayClose, Expense, PurchaseOrder, Photo, ...['Reservation', 'Shift', 'Waiting'].map((name) => require(`../models/${name}`))];
  await Promise.all(everything.map((model) => model.deleteMany({ restaurant: restaurant._id })));
  await Restaurant.deleteOne({ _id: restaurant._id });

  res.json({ success: true, message: `${restaurant.name} was deleted. Its bills are kept.` });
}

// POST /api/super/restaurants/:id/staff — add another login to a restaurant.
async function addStaff(req, res) {
  const restaurant = await findRestaurant(req.params.id);
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) throw httpError(400, 'name, email and password are required');
  if (typeof email !== 'string') throw httpError(400, 'Enter a valid email');
  if (!User.STAFF_ROLES.includes(role)) throw httpError(400, 'role must be one of: ' + User.STAFF_ROLES.join(', '));
  if (await User.exists({ email: email.toLowerCase() })) throw httpError(409, 'A user with this email already exists');

  const user = await User.create({ name, email: email.toLowerCase(), password, role, restaurant: restaurant._id, mustVerify: mailReady() || undefined });
  const mail = await sendVerify(user);
  res.status(201).json({ success: true, user, linkSent: Boolean(mail.sent) });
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
  const { password, active, name, email, role, outlets } = req.body;
  let next; // a new login email: used only after its link was opened, the old one works until then
  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim()) throw httpError(400, 'Enter a name');
    user.name = name.trim();
  }
  if (email !== undefined) {
    const e = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!/^\S+@\S+\.\S+$/.test(e)) throw httpError(400, 'Enter a valid email');
    if (e !== user.email && (await User.exists({ email: e }))) throw httpError(409, 'Another login already uses this email');
    if (e !== user.email && !mailReady()) throw httpError(503, NO_MAIL);
    if (e !== user.email) next = e;
  }
  if (role !== undefined) {
    if (!User.STAFF_ROLES.includes(role)) throw httpError(400, 'Pick a role');
    user.role = role;
  }
  if (outlets !== undefined || user.role !== 'admin') {
    const others = user.role === 'admin' && Array.isArray(outlets) ? [...new Set(outlets.map(String))].filter((o) => o !== String(user.restaurant)) : [];
    if (others.some((o) => !mongoose.isValidObjectId(o)) || (await Restaurant.countDocuments({ _id: { $in: others } })) !== others.length) throw httpError(400, 'One of these restaurants does not exist');
    user.outlets = others.length ? [user.restaurant, ...others] : [];
  }
  if (password !== undefined) {
    if (typeof password !== 'string') throw httpError(400, 'Enter a password');
    if (password.length < 8) throw httpError(400, 'Password must be at least 8 characters');
    user.password = password;
  }
  if (active !== undefined) user.active = Boolean(active);
  await user.save();
  const link = next ? await sendVerify(user, next) : null;
  await recheckStaff(user._id);
  res.json({ success: true, user, link: link && { to: next, sent: link.sent, reason: link.reason } });
}

// DELETE /api/super/restaurants/:id/staff/:userId
async function deleteStaff(req, res) {
  const user = await findStaff(req);
  await user.deleteOne();
  await recheckStaff(user._id);
  res.json({ success: true, message: 'Staff member removed' });
}

// GET /api/super/earnings?from=YYYY-MM-DD&to=YYYY-MM-DD — money of every restaurant, India days.
// Per restaurant: sales per day, orders, raw material cost (from recipes), profit, the same
// number of days just before (to compare), stock value now, goods bought, waste and expenses (rent, salary) in the range.
// Sales = what customers paid (after discount, GST included); profit = sales without GST − raw cost (expenses not taken off).
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const istDay = (d) => new Date(`${d}T00:00:00+05:30`);
const getEarnings = (req, res) => sendEarnings(req, res); // not passed on directly: the router would send its `next` as ids
// GET /api/reports/outlets?from&to — the same numbers, only for the outlets of this owner.
const getMyOutlets = (req, res) => sendEarnings(req, res, req.user.outlets.length ? req.user.outlets : [req.user.restaurant]);

async function sendEarnings(req, res, ids) {
  const { from, to } = req.query;
  if (!DAY.test(from || '') || !DAY.test(to || '') || from > to) throw httpError(400, 'Pick a from and to date');
  const start = istDay(from);
  const end = new Date(istDay(to).getTime() + 86400000);
  const span = end - start;
  if (span > 400 * 86400000) throw httpError(400, 'Pick at most about a year');
  const prevStart = new Date(start.getTime() - span);
  const mine = ids ? { restaurant: { $in: ids } } : {};
  const sold = (range) => ({ ...mine, status: 'paid', ...soldIn(range) });

  const [restaurants, perDay, prev, lines, ingredients, stockMoves, spent] = await Promise.all([
    Restaurant.find(ids ? { _id: { $in: ids } } : {}).select('name status paidUntil').sort({ createdAt: 1 }),
    Order.aggregate([
      { $match: sold({ $gte: start, $lt: end }) },
      { $group: { _id: { r: '$restaurant', d: { $dateToString: { format: '%Y-%m-%d', date: SOLD_AT, timezone: 'Asia/Kolkata' } } }, sales: { $sum: SOLD }, net: { $sum: NET }, orders: { $sum: 1 } } },
    ]),
    Order.aggregate([{ $match: sold({ $gte: prevStart, $lt: start }) }, { $group: { _id: '$restaurant', sales: { $sum: SOLD } } }]),
    Order.aggregate([
      { $match: sold({ $gte: start, $lt: end }) },
      { $unwind: '$items' },
      // Each line's own dish, and the dishes inside it when it is a combo.
      { $project: { restaurant: 1, d: { $dateToString: { format: '%Y-%m-%d', date: SOLD_AT, timezone: 'Asia/Kolkata' } }, n: '$items.quantity', used: { $concatArrays: [[{ menuItem: '$items.menuItem', portion: '$items.portion', qty: 1 }], { $ifNull: ['$items.parts', []] }] } } },
      { $unwind: '$used' },
      { $group: { _id: { r: '$restaurant', m: '$used.menuItem', d: '$d' }, plates: { $sum: { $multiply: ['$n', '$used.qty', { $ifNull: ['$used.portion', 1] }] } } } },
    ]),
    Ingredient.find(mine).select('restaurant stock cost'),
    StockLog.aggregate([
      { $match: { ...mine, createdAt: { $gte: start, $lt: end }, type: { $in: ['received', 'waste'] } } },
      { $group: { _id: { r: '$restaurant', t: '$type' }, value: { $sum: { $multiply: ['$qty', '$cost'] } } } },
    ]),
    Expense.aggregate([{ $match: { ...mine, day: { $gte: from, $lte: to } } }, { $group: { _id: '$restaurant', total: { $sum: '$amount' } } }]),
  ]);

  // Raw cost of one plate of each sold dish = its recipe × today's ingredient prices.
  const costOf = Object.fromEntries(ingredients.map((i) => [String(i._id), i.cost || 0]));
  const dishes = await MenuItem.find({ _id: { $in: lines.map((l) => l._id.m) } }).select('recipe');
  const plate = Object.fromEntries(dishes.map((m) => [String(m._id), (m.recipe || []).reduce((t, x) => t + x.qty * (costOf[String(x.ingredient)] || 0), 0)]));

  const days = [];
  for (let t = start.getTime(); t < end.getTime(); t += 86400000) days.push(new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
  const row = {};
  restaurants.forEach((r) => (row[r._id] = { id: r._id, name: r.name, status: r.status, closed: !!r.blockReason(), byDay: Object.fromEntries(days.map((d) => [d, 0])), costByDay: {}, gstByDay: {}, sales: 0, gst: 0, orders: 0, rawCost: 0, expenses: 0, prevSales: 0, stockValue: 0, bought: 0, wasted: 0 }));
  perDay.forEach((x) => { const r = row[x._id.r]; if (r) { r.byDay[x._id.d] = (r.byDay[x._id.d] || 0) + x.sales; r.gstByDay[x._id.d] = (r.gstByDay[x._id.d] || 0) + x.sales - x.net; r.sales += x.sales; r.gst += x.sales - x.net; r.orders += x.orders; } });
  prev.forEach((x) => row[x._id] && (row[x._id].prevSales = x.sales));
  lines.forEach((x) => {
    const r = row[x._id.r];
    if (!r) return;
    const cost = (plate[String(x._id.m)] || 0) * x.plates;
    r.rawCost += cost;
    r.costByDay[x._id.d] = (r.costByDay[x._id.d] || 0) + cost;
  });
  spent.forEach((x) => row[x._id] && (row[x._id].expenses = x.total));
  ingredients.forEach((i) => row[i.restaurant] && (row[i.restaurant].stockValue += Math.max(i.stock || 0, 0) * (i.cost || 0)));
  stockMoves.forEach((x) => row[x._id.r] && (row[x._id.r][x._id.t === 'received' ? 'bought' : 'wasted'] += x.value));

  const round = (n) => Math.round(n * 100) / 100;
  const list = Object.values(row).map((r) => ({
    ...r,
    byDay: days.map((d) => round(r.byDay[d] || 0)),
    costByDay: days.map((d) => round(r.costByDay[d] || 0)),
    gstByDay: days.map((d) => round(r.gstByDay[d] || 0)),
    gst: round(r.gst),
    expenses: round(r.expenses),
    sales: round(r.sales), rawCost: round(r.rawCost), profit: round(r.sales - r.gst - r.rawCost),
    prevSales: round(r.prevSales), stockValue: round(r.stockValue), bought: round(r.bought), wasted: round(r.wasted),
  }));
  res.json({ success: true, from, to, days, prevFrom: prevStart.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), restaurants: list });
}

// GET /api/super/errors — the latest 200, newest first. Old ones expire by TTL.
async function listErrors(req, res) {
  const errors = await ErrorLog.find().sort({ createdAt: -1 }).limit(200).populate('restaurant', 'name');
  res.json({ success: true, errors });
}

// GET /api/super/health — is the platform itself OK?
async function getHealth(req, res) {
  const [restaurants, activeRestaurants, ordersToday, errors24h] = await Promise.all([
    Restaurant.countDocuments(),
    Restaurant.countDocuments({ status: 'active' }),
    Order.countDocuments({ createdAt: { $gte: startOfIndianDay() } }),
    ErrorLog.countDocuments({ createdAt: { $gte: dayAgo() } }),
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
  renewRestaurant,
  planEnd,
  getSettings,
  saveSettings,
  getEarnings,
  getMyOutlets,
  listRestaurants,
  createRestaurant,
  getRestaurant,
  updateRestaurant,
  deleteRestaurant,
  downloadBills,
  addStaff,
  updateStaff,
  deleteStaff,
  listErrors,
  getHealth,
};
