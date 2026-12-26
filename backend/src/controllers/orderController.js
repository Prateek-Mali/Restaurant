const Order = require('../models/Order');
const Table = require('../models/Table');
const Restaurant = require('../models/Restaurant');
const MenuItem = require('../models/MenuItem');
const { getIO, kitchenRoom, printAtCounter } = require('../config/socket');
const { limiter, MIN } = require('../utils/limit');
const { visitorIp } = require('../utils/visitorIp');
const { resolveTableContext, locationOn, locationProblem, metresBetween } = require('../utils/tenant');
const crypto = require('crypto');
const mongoose = require('mongoose');
const ActivityLog = require('../models/ActivityLog');
const Bill = require('../models/Bill');
const { PAY_MODES, readPayment, paidByText, saveBill, madeAtOf } = require('../utils/bills');
const { useIngredients } = require('../utils/inventory');
const { logAction } = require('../utils/activity');
const { pinOk, approveDiscount } = require('../utils/payPin');
const { NEW_ORDER, ORDER_STATUS_UPDATED, PAYMENT_UPDATED } = require('../sockets/orderEvents');
const { fail } = require('../utils/fail');
const { needsPhone, provenPhone } = require('./otpController');
const { dateFilter } = require('../utils/dateFilter');
const { oneByOne } = require('../utils/oneByOne');
const { phoneOf, standing, codeProblem, newCode } = require('../utils/tableGuard');
const { isOn, happyPrice, ruleFor } = require('../utils/happyHour');
const { withInside, openCombo, comboText, dishesIn } = require('../utils/combo');

const UNPAID_STATUSES = ['placed', 'preparing', 'ready', 'served'];
const TOKEN_AREA = /takeaway|take away|parcel|counter|pickup/i; // tables whose orders get a pickup token

// Today's next number, atomic: the count + 1, or 1 on a new day. kind: 'token' (takeaway) or 'orderNo' (tables).
async function nextNumber(restaurantId, kind) {
  const [day, seq] = [`${kind}Day`, `${kind}Seq`];
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  for (let i = 0; i < 3; i++) {
    const r =
      (await Restaurant.findOneAndUpdate({ _id: restaurantId, [day]: today }, { $inc: { [seq]: 1 } }, { returnDocument: 'after' })) ||
      (await Restaurant.findOneAndUpdate({ _id: restaurantId, [day]: { $ne: today } }, { [day]: today, [seq]: 1 }, { returnDocument: 'after' }));
    if (r) return r[seq];
  }
  return undefined;
}
const TABLE_FIELDS = 'tableNumber tableId area'; // what the screens need to know about an order's table
const sumOf = (orders) => orders.reduce((sum, o) => sum + o.totalAmount, 0);
// A table's open orders with what tableGuard needs.
const openWithPhones = (table) => Order.find({ table: table._id, status: { $in: UNPAID_STATUSES } }).select('+phone +tableCode +guestPhone').sort({ createdAt: -1 });
// What the kitchen screens get: a paid order that is still cooking shows its kitchen step, and that it is paid.
const forKitchen = (o) => (o.status === 'paid' && o.kitchenStep ? { ...o.toJSON(), status: o.kitchenStep, paid: true } : o);
const itemsText = (items) => items.map((i) => `${i.quantity}× ${i.name}`).join(', ');

// Live update for the kitchen and cashier screens and for the table's own phones.
function tell(restaurantId, tableId, event, data) {
  getIO().to(kitchenRoom(restaurantId)).emit(event, data);
  // The phones only get a sign to load again: the order itself holds staff names. No id: the table was deleted, so no phone to tell
  if (tableId) getIO().to(`table:${tableId}`).emit(event, {});
}

// One order line priced from the menu (size and add-ons come in as names only).
// dishes: the menu, with everything inside the combos. at: when it was ordered, for happy hour.
// Returns the line, or an error message string.
function buildLine(menuItem, requested, { area, dishes, restaurant, at }) {
  const quantity = Number(requested.quantity) || 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    return 'Quantity must be between 1 and 50';
  }
  // Size and add-ons come in as names only; prices are always taken from the menu.
  let name = menuItem.name;
  let price = menuItem.priceIn(area);
  let portion = 1;
  if (menuItem.variants?.length) {
    const v = menuItem.variants.find((x) => x.name === requested.variant);
    if (!v) return `Please pick a size for ${menuItem.name}`;
    name += ` (${v.name})`;
    price = v.price;
    portion = v.portion ?? 1;
  }
  const happy = ruleFor(restaurant, menuItem);
  if (happy && isOn(happy, at)) price = happyPrice(price, happy.percent); // add-ons keep their price
  let parts;
  if (menuItem.combo?.length) {
    const combo = openCombo(menuItem, dishes, area);
    if (combo.problem) return `${menuItem.name} can't be ordered right now`;
    parts = combo.parts;
    name += ` (${comboText(parts)})`;
  }
  const { addons: addonNames = [] } = requested;
  if (!Array.isArray(addonNames) || new Set(addonNames).size !== addonNames.length) {
    return 'Invalid add-ons';
  }
  for (const n of addonNames) {
    const a = (menuItem.addons || []).find((x) => x.name === n);
    if (!a) return `An add-on for ${menuItem.name} is no longer available`;
    price += a.price;
  }
  if (addonNames.length) name += ` + ${addonNames.join(', ')}`;
  return { menuItem: menuItem._id, name, price, quantity, portion, station: menuItem.station || '', ...(parts && { parts }) };
}

// The same, but if happy hour ended in the last 15 minutes, the lower price the person saw still counts.
const more = (price, seen) => Number.isFinite(seen) && price > seen + 0.005;
function linePriced(menuItem, requested, at, seen) {
  const line = buildLine(menuItem, requested, at);
  if (typeof line === 'string' || !more(line.price, seen)) return line;
  const before = buildLine(menuItem, requested, { ...at, at: at.at - 15 * 60 * 1000 });
  return more(before.price, seen) ? line : before;
}

// How many of each dish these lines use, with the ones inside combos: Map of dish id → count.
function countDishes(lines) {
  const count = new Map();
  for (const d of lines.flatMap(dishesIn)) count.set(String(d.menuItem), (count.get(String(d.menuItem)) || 0) + d.quantity);
  return count;
}

// Optional discount on a whole bill: { type: 'amount' | 'percent', value }. Returns ₹ off, or an error string.
// One line as printed on a quick bill, or null if it is not a proper line.
function printedLine(p, { quantity }) {
  const ok = p && typeof p.name === 'string' && p.name.trim() && Number.isFinite(p.price) && p.price >= 0 && p.price <= 1e6 && p.quantity === quantity && Number.isInteger(quantity) && quantity >= 1 && quantity <= 50;
  return ok ? { name: p.name.trim().slice(0, 200), price: p.price, quantity } : null;
}

// Was this dish (or happy hour) changed or deleted by the admin around then? Only then a bill made without internet may
// keep a price the menu does not have. A day before too: that phone may still have shown the older menu.
async function menuChanged(restaurant, madeAt, name) {
  const logs = await ActivityLog.find({ restaurant, action: { $in: ['menu.edit', 'menu.delete', 'menu.happy'] }, createdAt: { $gte: new Date(madeAt.getTime() - 24 * 3600 * 1000) } }).select('action details').lean();
  return logs.some(({ action, details }) => {
    if (action === 'menu.happy') return true;
    const its = action === 'menu.delete' ? details.replace(/^Deleted /, '').replace(/ \(₹[\d.]+\)$/, '') : details.split(': ')[0];
    const before = details.match(/renamed from (.+?)(, |$)/)?.[1];
    return [its, before].some((n) => n && name.startsWith(n));
  });
}

function parseDiscount(d, totalAmount) {
  if (d == null) return 0;
  const { type, value } = d;
  if (!['amount', 'percent'].includes(type) || !Number.isFinite(value) || value < 0 || (type === 'percent' && value > 100)) {
    return 'Discount must be a ₹ amount or a % from 0 to 100';
  }
  const discount = Math.round((type === 'percent' ? (totalAmount * value) / 100 : value) * 100) / 100;
  return discount > totalAmount ? 'Discount is more than the bill' : discount;
}

// Gives dishes with a stock count their portions back. Back on the menu only if they had run out (0):
// a dish someone switched off by hand stays off.
async function giveBack(count) {
  for (const [_id, qty] of count) {
    const ranOut = await MenuItem.updateOne({ _id, stock: 0 }, { $inc: { stock: qty }, isAvailable: true });
    if (!ranOut.modifiedCount) await MenuItem.updateOne({ _id, stock: { $ne: null } }, { $inc: { stock: qty } });
  }
}

// Prices the dishes a customer picked. Gives { lines }, or { status, code, message } when one can't be ordered.
// strict: refuse when a dish costs more than the screen showed.
async function priceCart(restaurant, items, { area, at, strict }) {
  const no = (message, status = 400, code) => ({ status, code, message });
  // Only this restaurant's dishes: an id from another restaurant's menu is treated
  // as nonexistent, so nobody can order across restaurants.
  const menuItems = await MenuItem.find({ _id: { $in: items.map((i) => i?.menuItem) }, restaurant: restaurant._id });
  const dishes = await withInside(menuItems, restaurant._id);
  const lines = [];
  for (const requested of items) {
    const menuItem = dishes.get(requested?.menuItem); // an empty line gets the same reply as an unknown dish
    if (!menuItem || !menuItem.isAvailable) return no(menuItem ? `${menuItem.name} is sold out right now` : 'A dish in your cart is no longer on the menu');
    const line = linePriced(menuItem, requested, { area, dishes, restaurant, at }, requested.price);
    if (typeof line === 'string') return no(line);
    const gone = line.parts && openCombo(menuItem, dishes).soldOut;
    if (gone) return no(`${menuItem.name} is not available: ${gone} is sold out`);
    if (strict && more(line.price, requested.price)) return no(`${menuItem.name} costs ₹${line.price} now. Please check the total and order again.`, 409, 'PRICE_CHANGED');
    if (typeof requested.note === 'string') line.note = requested.note.replace(/\s+/g, ' ').trim().slice(0, 100) || undefined;
    lines.push(line);
  }
  return { lines };
}

// Stock: takes each dish's portions atomically, so two phones can't both get the last one.
// Gives { taken } (for giveBack), or { problem } and nothing is taken.
async function takeStock(lines) {
  const wanted = countDishes(lines);
  const counted = await MenuItem.find({ _id: { $in: [...wanted.keys()] }, stock: { $ne: null } }).select('name');
  const taken = [];
  for (const { _id, name } of counted) {
    const qty = wanted.get(String(_id));
    const ok = await MenuItem.updateOne({ _id, stock: { $gte: qty } }, { $inc: { stock: -qty } });
    if (!ok.modifiedCount) {
      await Promise.all(taken.map(([tid, tqty]) => MenuItem.updateOne({ _id: tid }, { $inc: { stock: tqty } })));
      const left = (await MenuItem.findById(_id).select('stock'))?.stock ?? 0;
      return { problem: left ? `Only ${left} ${name} left` : `${name} is sold out` };
    }
    taken.push([_id, qty]);
  }
  if (taken.length) await MenuItem.updateMany({ _id: { $in: taken.map(([id]) => id) }, stock: 0 }, { isAvailable: false });
  return { taken };
}

// POST /api/orders — public, called by the customer using their tableId
// Customer orders of one table go one after another, or many sent at once would all pass the limit of 3.
const placeOrder = (req, res) => (req.user ? takeOrder(req, res) : oneByOne(`order:${req.body?.tableId}`, () => takeOrder(req, res)));
// Many tables behind one Wi-Fi share an address, so this only stops a flood: the real limits are per table and per phone.
const ordersByVisitor = limiter(60, 10 * MIN);
const lastRefused = new Map(); // table and reason → when it was last written in the log
const MOST_PLATES = 100; // in one customer order; a bigger party orders again or asks a waiter
async function takeOrder(req, res) {
  const { tableId, items } = req.body || {};

  if (!tableId || !Array.isArray(items) || items.length === 0) return fail(res, 400, 'tableId and a non-empty items array are required');

  const { table, restaurant } = await resolveTableContext(tableId);

  if (items.length > 100) return fail(res, 400, 'Too many dishes in one order. Please send it in two orders.');

  // Paused by the admin or a waiter: only this restaurant's staff can still place orders.
  const isStaff = req.user && String(req.user.restaurant) === String(restaurant._id);
  if (!isStaff && ordersByVisitor(visitorIp(req))) return fail(res, 429, 'Too many orders from here. Please wait a few minutes or ask a waiter.');

  // Staff phones give each order their own id, so one sent again after bad internet is saved once.
  const { clientId } = req.body;
  // The cart's own id (sendId): sent again because the reply got lost on bad internet, it is still one order.
  // Mixed with the sender's secret and the dishes, so nobody can guess it and a changed cart is a new order.
  const sender = isStaff ? String(req.user._id) : phoneOf(req);
  const { sendId } = req.body;
  const orderKey = clientId === undefined && sender && typeof sendId === 'string' && /^[\w-]{16,64}$/.test(sendId)
    ? crypto.createHash('sha256').update(JSON.stringify([sender, tableId, sendId, items])).digest('hex')
    : clientId;
  if (orderKey && orderKey !== clientId) {
    const done = await Order.findOne({ restaurant: restaurant._id, clientId: orderKey }).populate('table', TABLE_FIELDS);
    if (done) return res.json({ success: true, order: done });
  }
  let offlineAt;
  if (clientId !== undefined) {
    // Expired login: say so, never save it as a customer's order.
    if (!isStaff) return fail(res, 401, 'Please sign in again to send this order');
    if (typeof clientId !== 'string' || !/^[\w-]{8,64}$/.test(clientId)) return fail(res, 400, 'Bad order id');
    const done = await Order.findOne({ restaurant: restaurant._id, clientId }).populate('table', TABLE_FIELDS);
    if (done) return res.json({ success: true, order: done });
    const age = Date.now() - new Date(req.body.madeAt);
    if (age > (req.body.kitchenTold === true ? 0 : 60 * 1000) && age < 24 * 3600 * 1000) offlineAt = new Date(req.body.madeAt);
  }

  // A refused customer order goes in the Activity log, so the owner can see why it was stopped.
  // One line a minute for each table and reason, or a flood of junk orders would fill the database.
  const refuse = async (status, code, message, why) => {
    const key = `${table._id}:${code}`;
    const quiet = Date.now() - (lastRefused.get(key) || 0) < 60 * 1000;
    if (!quiet) lastRefused.set(key, Date.now());
    if (!quiet) await logAction({ restaurantId: restaurant._id, user: { name: 'Customer', role: 'customer' } }, 'blocked.' + code.toLowerCase(), `Table ${table.tableNumber}: ${why}`);
    return res.status(status).json({ success: false, code, message });
  };

  if (restaurant.qrOrdering === false && !isStaff) {
    return refuse(403, 'ORDERING_PAUSED', "Ordering from the phone is turned off right now. You can still see the menu, but you can't order. Please ask a waiter to take your order.", 'phone ordering is turned off');
  }

  // Location check (only if the admin set the restaurant's spot): the phone must be close by.
  const far = !isStaff && locationProblem(restaurant, req.body.location);
  if (far) {
    const acc = Number.isFinite(req.body.location?.accuracy) ? ` (GPS ±${Math.round(req.body.location.accuracy)} m)` : '';
    const why = far.code === 'TOO_FAR' ? `phone was ${far.away} m away${acc}, limit ${restaurant.geoRadius || 100} m` : 'phone did not share its location';
    return refuse(403, far.code, far.message, why);
  }

  // Only phones on this bill, or with its code, can add to it. A phone that just paid waits.
  const phone = isStaff ? undefined : phoneOf(req);
  let tableCode;
  if (!isStaff) {
    const open = await openWithPhones(table);
    const me = await standing({ restaurantId: restaurant._id, phone, open, anyone: TOKEN_AREA.test(table.area || '') });
    if (me.waitUntil) {
      const mins = Math.ceil((me.waitUntil - Date.now()) / 60000);
      return refuse(429, 'JUST_PAID', `Your bill is paid, thank you! This phone can order again in ${mins} minute${mins === 1 ? '' : 's'}. Want something now? Please ask a waiter.`, 'this phone paid a few minutes ago');
    }
    const problem = me.needCode && codeProblem(tableId, open, req.body.code);
    if (problem?.code === 'CODE_NEEDED') return res.status(403).json({ success: false, ...problem });
    if (problem) return refuse(403, problem.code, problem.message, 'wrong table code');
    tableCode = me.code || (me.needCode ? req.body.code : phone && newCode());
  }

  // Mobile number check (only if the admin turned it on). Not logged: every first order comes here once.
  const guestPhone = isStaff ? undefined : provenPhone(restaurant, req.body.phoneToken) || undefined;
  if (!isStaff && !guestPhone && (await needsPhone(restaurant))) return res.status(403).json({ success: false, code: 'PHONE_NEEDED', message: 'Please check your mobile number to order.' });

  // Stops fake orders: customers of a table can place at most 3 in 10 minutes. Staff have no limit, and theirs don't count.
  // Paid ones don't count: a split bill makes more of them.
  const recentOrders = isStaff ? 0 : await Order.countDocuments({ table: table._id, takenBy: null, status: { $ne: 'paid' }, createdAt: { $gte: new Date(Date.now() - 10 * 60 * 1000) } });
  if (recentOrders >= 3) {
    return refuse(429, 'TOO_MANY_ORDERS', 'Too many orders from this table. Please wait a few minutes or ask a waiter.', 'more than 3 orders in 10 minutes');
  }

  // Never charge more than the screen showed. An order taken without internet is already with the guest: it goes through.
  const cart = await priceCart(restaurant, items, { area: table.area, at: (offlineAt || new Date()).getTime(), strict: clientId === undefined });
  if (cart.message) return res.status(cart.status).json({ success: false, code: cart.code, message: cart.message });
  const orderItems = cart.lines;

  if (!isStaff && orderItems.reduce((sum, l) => sum + l.quantity, 0) > MOST_PLATES) return fail(res, 400, `One order can have up to ${MOST_PLATES} plates. Please ask a waiter for a bigger order.`);

  const { taken, problem: soldOut } = await takeStock(orderItems);
  if (soldOut) return fail(res, 400, soldOut);

  const kind = TOKEN_AREA.test(table.area || '') ? 'token' : 'orderNo';
  const number = { [kind]: await nextNumber(restaurant._id, kind) };
  // Keep the phone's distance on the order, so the admin can see where it was placed from.
  const loc = req.body.location;
  const hasSpot = locationOn(restaurant) && Number.isFinite(loc?.lat) && Number.isFinite(loc?.lng);
  const distanceM = hasSpot ? Math.round(metresBetween(restaurant.geoLat, restaurant.geoLng, loc.lat, loc.lng)) : undefined;
  const gpsAccuracyM = hasSpot && Number.isFinite(loc.accuracy) ? Math.round(loc.accuracy) : undefined;

  let order;
  try {
    order = await Order.create({ restaurant: restaurant._id, table: table._id, items: orderItems, status: 'placed', ...number, distanceM, gpsAccuracyM, guestPhone, phone, tableCode, clientId: orderKey, offlineAt, kitchenTold: (isStaff && req.body.kitchenTold === true) || undefined, acceptedAt: isStaff ? new Date() : undefined, takenBy: isStaff ? req.user._id : undefined, takenByName: isStaff ? req.user.name : 'Customer (QR)' });
  } catch (err) {
    if (err.code !== 11000) throw err; // the same order arrived twice at once: give back the stock, keep the first
    await giveBack(taken);
    return res.json({ success: true, order: await Order.findOne({ restaurant: restaurant._id, clientId: orderKey }).populate('table', TABLE_FIELDS) });
  }

  table.status = 'occupied';
  await table.save();

  const populatedOrder = await order.populate('table', TABLE_FIELDS);

  tell(restaurant._id, tableId, NEW_ORDER, populatedOrder);

  res.status(201).json({ success: true, order: populatedOrder });
}

// GET /api/orders/table/:tableId — public, the customer's open orders. Never older ones: they belong to other guests.
async function getOrdersByTable(req, res) {
  const { table, restaurant } = await resolveTableContext(req.params.tableId);
  const open = await openWithPhones(table);
  const me = await standing({ restaurantId: restaurant._id, phone: phoneOf(req), open, anyone: TOKEN_AREA.test(table.area || '') });

  const orders = await Order.find({ table: table._id, status: { $in: UNPAID_STATUSES } })
    .select('-takenBy -takenByName -distanceM -gpsAccuracyM -clientId -stockUsed')
    .populate('table', TABLE_FIELDS)
    .sort({ createdAt: -1 });
  // The number for their bill: only to the phone that gave it, never to others at the table.
  const guestPhone = phoneOf(req) && open.find((o) => o.phone === phoneOf(req) && o.guestPhone)?.guestPhone;
  // Their newest order was cancelled: say so, instead of letting it vanish. Gone once they order again.
  const last = phoneOf(req) && (await Order.findOne({ table: table._id, phone: phoneOf(req) }).sort({ createdAt: -1 }).select('status updatedAt'));
  const cancelled = (last?.status === 'cancelled' && Date.now() - last.updatedAt < 30 * 60000) || undefined;
  res.json({ success: true, orders, me: { ...me, guestPhone, cancelled } });
}

// Paid, but the food is not served yet. Forgotten there: gone after 12 hours, or yesterday's would never leave.
const paidNotServed = () => ({ status: 'paid', kitchenStep: { $in: ['placed', 'preparing', 'ready'] }, paidAt: { $gt: new Date(Date.now() - 12 * 3600 * 1000) } });

// GET /api/orders/kitchen — chef/admin only. Active orders, oldest first.
async function getKitchenOrders(req, res) {
  const orders = await Order.find({ restaurant: req.restaurantId, $or: [{ status: { $in: ['placed', 'preparing', 'ready'] } }, paidNotServed()] })
    .populate('table', TABLE_FIELDS)
    .sort({ createdAt: 1 });

  res.json({ success: true, orders: orders.map(forKitchen) });
}

// PATCH /api/orders/:id/status — chef, admin; a waiter may confirm, cancel before that, and serve
async function updateOrderStatus(req, res) {
  const { status } = req.body;
  if (![...UNPAID_STATUSES, 'accepted', 'cancelled'].includes(status)) return fail(res, 400, status === 'paid' ? 'Take the payment on the Payments screen, so it gets a bill number' : 'Invalid status value');
  const waiter = req.user.role === 'waiter';
  if (waiter && !['accepted', 'cancelled', 'served'].includes(status)) return fail(res, 403, 'Waiters can only confirm, cancel or serve orders');

  const its = { _id: String(req.params.id), restaurant: req.restaurantId };
  const now = await Order.findOne(its).select('status acceptedAt stockUsed kitchenStep');
  if (!now) return fail(res, 404, 'Order not found');
  // Paid and cancelled are final: undoing them would hide cash from sales or bill a customer twice.
  // Only the cooking of a paid order goes on: that is its kitchenStep, its status stays paid.
  const paid = now.status === 'paid' && Boolean(now.kitchenStep);
  if (paid && status === 'cancelled') return fail(res, 400, 'This order is paid. The admin can cancel its bill in Bills.');
  if (!paid && ['paid', 'cancelled'].includes(now.status)) return fail(res, 400, `This order is already ${now.status} and can't be changed`);

  // Accepted: only noted on the order. Tapped twice, or cooking already began: nothing changes.
  if (status === 'accepted') {
    const order = await Order.findOneAndUpdate({ ...its, status: 'placed', acceptedAt: null }, { acceptedAt: new Date() }, { returnDocument: 'after' }).populate('table', TABLE_FIELDS);
    if (order) tell(req.restaurantId, order.table?.tableId, ORDER_STATUS_UPDATED, order);
    return res.json({ success: true, order: order || (await Order.findOne(its).populate('table', TABLE_FIELDS)) });
  }

  // The waiter looks at the table first: nothing is cooked for a QR order nobody confirmed.
  if (['preparing', 'ready', 'served'].includes(status) && (paid ? now.kitchenStep : now.status) === 'placed' && !now.acceptedAt) return fail(res, 400, 'Confirm this order first.');

  const cancelling = status === 'cancelled';
  const reason = cancelling && typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 100) : '';
  if (cancelling && reason.length < 3) return res.status(400).json({ success: false, code: 'REASON_NEEDED', message: 'Pick why this order is cancelled: Guest left, Wrong order, Item finished or Other.' });
  // A waiter turns away a QR order nobody confirmed yet (an empty table). Later than that it may be cooking or already served.
  const unconfirmed = waiter && cancelling ? { acceptedAt: null } : {};
  if (waiter && cancelling && (now.status !== 'placed' || now.acceptedAt)) return fail(res, 403, 'This order is already confirmed. Ask the admin to cancel it.');
  // Food that was cooked and then "cancelled" is how cash disappears, so only the admin may do it. stockUsed stays when an order is sent back.
  if (cancelling && now.stockUsed && req.user.role !== 'admin') return fail(res, 403, 'The kitchen already cooked this order. Only the admin can cancel it.');
  if (cancelling && now.stockUsed && !(await pinOk(req, res))) return undefined;
  const was = now.status;
  const $set = paid ? { kitchenStep: status } : { status };
  const $unset = {};
  if (paid && status === 'served') { delete $set.kitchenStep; $unset.kitchenStep = 1; }
  if (status === 'placed') $unset.cookingAt = 1;
  if (['placed', 'preparing'].includes(status)) $unset.readyAt = 1; // sent back to the kitchen
  if (status === 'preparing') $set.cookingAt = new Date();
  if (status === 'ready') $set.readyAt = new Date();
  if (cancelling) $set.cancel = { reason, by: req.user._id, byName: req.user.name, at: new Date() };
  // Only if nobody changed it meanwhile: a tap here must never undo a payment made at the same moment.
  const order = await Order.findOneAndUpdate({ ...its, ...unconfirmed, status: was, ...(paid && { kitchenStep: now.kitchenStep }), ...(cancelling && !now.stockUsed && { stockUsed: { $ne: true } }) }, { $set, $unset }, { returnDocument: 'after' }).populate('table', 'tableNumber tableId');
  if (!order) return fail(res, 409, 'This order was just changed on another device. Please look at it again.');
  if (cancelling) await logAction(req, 'order.cancel', `Table ${order.table?.tableNumber}: ${itemsText(order.items)} (₹${order.totalAmount}), was ${was}. Reason: ${reason}`);

  // Cooking started (or later): take its ingredients out of stock, once. A cancel after
  // this keeps them out, because the food was already made (waste).
  if (!['placed', 'cancelled'].includes(status)) await useIngredients([order._id]);

  // Cancelled: give the portions back to dishes that track stock.
  if (cancelling) {
    await giveBack(countDishes(order.items));
    if (order.table && !(await Order.exists({ table: order.table._id, status: { $in: UNPAID_STATUSES } }))) await Table.updateOne({ _id: order.table._id }, { status: 'available' });
  }

  const shown = paid ? { ...order.toJSON(), status, paid: true } : order;
  tell(req.restaurantId, order.table?.tableId, ORDER_STATUS_UPDATED, shown);

  res.json({ success: true, order: shown });
}

// GET /api/orders — admin only, with date range filters for the revenue dashboard
async function getAllOrders(req, res) {
  const orders = await Order.find({ restaurant: req.restaurantId, ...dateFilter(req.query) })
    .populate('table', TABLE_FIELDS)
    .sort({ createdAt: -1 });

  res.json({ success: true, orders });
}

// GET /api/orders/open-tabs — chef/admin only. Every table with unpaid orders, combined into one running bill.
async function getOpenTabs(req, res) {
  const settles = req.user.role !== 'waiter'; // waiters see this list too, but not the guests' numbers
  const orders = await Order.find({ restaurant: req.restaurantId, status: { $in: UNPAID_STATUSES } })
    .select('+guestPhone')
    .populate('table', TABLE_FIELDS)
    .sort({ createdAt: 1 });

  const tabs = {}; // table id → its running bill
  for (const order of orders) {
    if (!order.table) continue;
    const tab = (tabs[order.table._id] ||= { table: order.table, orders: [], totalAmount: 0 });
    tab.orders.push(order);
    if (settles) tab.guestPhone ||= order.guestPhone;
    tab.totalAmount += order.totalAmount;
  }

  // Tables that paid but still wait for food: they must not look free.
  const waiting = await Order.find({ restaurant: req.restaurantId, ...paidNotServed() }).select('table createdAt').sort({ createdAt: -1 }).lean();
  const pending = Object.values(Object.fromEntries(waiting.filter((o) => o.table).map((o) => [o.table, { table: o.table, since: o.createdAt }]))); // the oldest order of each table

  res.json({ success: true, tabs: Object.values(tabs), pending });
}

// Everything the cashier needs to print a saved bill.
const printable = ({ seller, billNo, orderedAt, guestPhone, paidAt, tableNumber, area, guests, items, totalAmount, discount, payable, gstPercent, payMode, payments }) => ({ restaurant: seller, billNo, orderedAt, guestPhone, date: paidAt, tableNumber, area, guests, items, totalAmount, discount, payable, gstPercent, payMode, payments });

// For the log, when the paper bill printed without internet showed another total (a price changed meanwhile).
const paperSaid = (printed, payable) => (Number.isFinite(printed) && Math.abs(printed - payable) >= 0.01 ? `, but the paper bill said ₹${printed}` : '');

// Friends pay for their own dishes: takes some dishes out of an unpaid order, as an order of their own to be paid now.
// take: how many of each line, in the order's own sequence. total: the order's total the cashier saw. It drops with
// every dish paid, so if another device was faster it no longer fits, and no dish is charged twice.
// Gives { order, part, left }: part null = the whole order. Or null when it does not fit.
function splitOrder(order, { total, take }) {
  if (order.totalAmount !== total || !Array.isArray(take) || take.length !== order.items.length) return null;
  if (!order.items.every((l, i) => Number.isInteger(take[i]) && take[i] >= 0 && take[i] <= l.quantity) || !take.some(Boolean)) return null;
  const { _id, items, stockUsed, status, cookingAt, readyAt, updatedAt, clientId, __v, ...same } = order.toObject(); // kitchen times stay on the first order, so its cooking counts once
  const pick = (count) => items.map((l, i) => ({ ...l, quantity: count(l, i) })).filter((l) => l.quantity > 0);
  const left = pick((l, i) => l.quantity - take[i]);
  if (!left.length) return { order, part: null };
  return { order, part: { ...same, _id: new mongoose.Types.ObjectId(), partOf: _id, stockUsed: true, items: pick((l, i) => take[i]) }, left };
}

const TAKEN = new Error('An order on this bill changed on another device'); // stops a bill: nothing is saved

// PATCH /api/orders/checkout/:tableId — admin, chef, cashier; a waiter without discounts. Marks every unpaid order for a
// table as paid in one go and frees the table for the next customer.
async function checkoutTable(req, res) {
  // Bills carry the cashier device's own id, because they may be made without internet and sent later.
  const { clientId: billId, clientIds = [], offlineNo, printedTotal, madeAt, dishes } = req.body || {};
  const paperNo = typeof offlineNo === 'string' ? offlineNo.slice(0, 30) : undefined;
  if (billId !== undefined && (typeof billId !== 'string' || !/^[\w-]{8,64}$/.test(billId))) return fail(res, 400, 'Bad bill id');

  // Already settled by an earlier try: the same bill again, nothing changes (only the paper number is added).
  async function sentBefore() {
    if (billId === undefined) return null;
    const mine = { restaurant: req.restaurantId, clientId: billId };
    if (paperNo) {
      await Bill.updateOne({ ...mine, offlineNo: null }, { offlineNo: paperNo });
      await Order.updateMany({ restaurant: req.restaurantId, billClientId: billId, offlineNo: null }, { offlineNo: paperNo });
    }
    const bill = await Bill.findOne(mine);
    if (!bill) return null;
    const stillUnpaid = await Order.countDocuments({ table: bill.table, status: { $in: UNPAID_STATUSES } });
    return { success: true, table: await Table.findById(bill.table), paidOrderIds: bill.orders, totalAmount: bill.totalAmount, stillUnpaid, bill: printable(bill) };
  }
  const before = await sentBefore(); // before the table check: the table may be deleted by now
  if (before) return res.json(before);

  const table = await Table.findOne({ _id: req.params.tableId, restaurant: req.restaurantId });
  if (!table) return fail(res, 404, 'Table not found');

  // Only the orders the cashier's screen showed (orderIds), so an order placed while the
  // customer was paying stays unpaid instead of being marked paid without the money.
  const filter = { table: table._id, status: { $in: UNPAID_STATUSES } };
  const seen = req.body?.orderIds;
  if (seen !== undefined) {
    if (!Array.isArray(seen) || !seen.every((id) => typeof id === 'string')) return fail(res, 400, 'orderIds must be a list of order ids');
    filter._id = { $in: seen };
  }

  if (billId !== undefined) {
    if (!seen || !Array.isArray(clientIds) || !clientIds.every((id) => typeof id === 'string')) return fail(res, 400, 'Bad bill');
    // clientIds: orders this device took offline; it knows them only by their own id.
    delete filter._id;
    filter.$or = [{ _id: { $in: seen } }, { clientId: { $in: clientIds } }];
  }
  let orders = await Order.find(filter).select('+guestPhone').sort({ createdAt: 1 });
  // All or nothing: the customer paid for exactly these orders. If another device already billed, moved
  // or cancelled one, a person must look, or the money and the bills would not match.
  if (billId !== undefined && orders.length !== seen.length + clientIds.length) {
    const first = await sentBefore(); // or this same bill was settled a moment ago
    if (first) return res.json(first);
    const all = await Order.find({ restaurant: req.restaurantId, $or: filter.$or }).select('status billNo');
    const nos = [...new Set(all.filter((o) => o.status === 'paid' && o.billNo).map((o) => o.billNo))];
    const why = nos.length ? `already paid (Bill ${nos.join(', ')})` : all.some((o) => o.status === 'cancelled') ? 'cancelled' : 'moved or changed';
    return fail(res, 409, `An order on this bill was ${why} on another device. Check Payments again.`);
  }
  if (orders.length === 0) return fail(res, 400, 'This table has no unpaid orders');

  // dishes: [{ id, total, take }], one for each order: only these dishes are paid now, the rest stays open.
  let splits = [];
  if (dishes !== undefined) {
    if (billId === undefined || clientIds.length || !Array.isArray(dishes) || dishes.length !== orders.length) return fail(res, 400, 'Bad bill');
    splits = orders.map((o) => splitOrder(o, dishes.find((d) => d?.id === String(o._id)) || {}));
    if (splits.includes(null)) return fail(res, 409, 'This table changed on another device. Look at the open dishes and split again.');
  }
  const wholeIds = orders.map((o) => o._id); // for the stock: all of an order was cooked
  splits = splits.filter((s) => s.part);
  const partOf = new Map(splits.map((s) => [s.order, new Order(s.part)]));
  orders = orders.map((o) => partOf.get(o) || o);
  for (const part of partOf.values()) await part.validate(); // works out its total
  const totalAmount = sumOf(orders);

  const discount = parseDiscount(req.body?.discount, totalAmount);
  if (typeof discount === 'string') return fail(res, 400, discount);
  if (discount && req.user.role === 'waiter') return fail(res, 403, 'A waiter cannot give a discount. Ask the cashier or the admin.');
  const how = readPayment(req.body || {}, totalAmount - discount, !!paperNo);
  if (typeof how === 'string') return fail(res, 400, how);
  const approved = await approveDiscount(req, discount, totalAmount, (await Restaurant.findById(req.restaurantId).select('discountLimit')).discountLimit);
  if (approved.refused) return res.status(approved.refused.status).json(approved.refused.body);
  const { payMode, payments } = how;

  const orderIds = orders.map((o) => o._id);
  await useIngredients(wholeIds); // orders settled straight from "placed" were still cooked
  const paidAt = madeAtOf(madeAt);
  let bill;
  try {
    bill = await saveBill({ restaurantId: req.restaurantId, user: req.user, table, discount, discountReason: approved.reason, discountBy: approved.by, payMode, payments, paidAt, guests: req.body.guests, guestPhone: req.body.guestPhone, clientId: billId, offlineNo: paperNo, printedTotal }, async (session, billNo, gstPercent) => {
      const paid = { status: 'paid', paidAt, billNo, gstPercent, payMode, settledBy: req.user._id, settledByName: req.user.name, billClientId: billId, ...(paperNo ? { offlineNo: paperNo } : {}) };
      const still = { table: table._id, status: { $in: UNPAID_STATUSES } };
      for (const { order, part, left } of splits) {
        const rest = await Order.updateOne({ ...still, _id: order._id, totalAmount: order.totalAmount }, { items: left, totalAmount: left.reduce((sum, l) => sum + l.price * l.quantity, 0) }, { session });
        if (!rest.modifiedCount) throw TAKEN;
        await Order.create([{ ...part, status: order.status }], { session });
      }
      for (const [i, { _id, totalAmount: seenTotal }] of orders.entries()) {
        // The discount and the parts of a mixed payment go on the first order only.
        const set = i ? paid : { ...paid, discount, ...(payMode === 'mixed' && { payments }) };
        // With its total: if a friend paid some of these dishes a moment ago, they must not be charged again here.
        const was = await Order.findOneAndUpdate({ ...still, _id, totalAmount: seenTotal }, set, { session });
        if (!was) throw TAKEN;
        // Not served yet: the kitchen goes on. Staff took the money, so a QR order nobody confirmed is confirmed now.
        if (was.status !== 'served') await Order.updateOne({ _id }, { kitchenStep: was.status, acceptedAt: was.acceptedAt || new Date() }, { session });
      }
      return orders;
    });
  } catch (err) {
    if (err !== TAKEN && err.code !== 11000) throw err;
    const first = await sentBefore(); // the same bill arrived twice at once, or another counter was faster
    if (first) return res.json(first);
    if (err !== TAKEN) throw err;
    return fail(res, 409, 'This bill was just paid or changed on another device. Check Payments again.');
  }
  const { billNo } = bill;

  // Free the table only if nothing is left to pay.
  const stillUnpaid = await Order.countDocuments({ table: table._id, status: { $in: UNPAID_STATUSES } });
  if (!stillUnpaid) {
    table.status = 'available';
    await table.save();
  }

  await logAction(req, 'bill.paid', `Bill ${billNo}${paperNo ? ` (${paperNo})` : ''}, Table ${table.tableNumber}: ₹${totalAmount - discount} by ${paidByText(how)}${splits.length ? ' for some dishes' : ''}${discount ? ` (discount ₹${discount} on ₹${totalAmount}${approved.by ? `, approved by ${approved.by}: ${approved.reason}` : ''})` : ''}${paperSaid(printedTotal, totalAmount - discount)}`);

  tell(req.restaurantId, table.tableId, PAYMENT_UPDATED, { table, totalAmount, orderIds });
  // Confirmed by this payment: the kitchen screen rings and its ticket prints, as after Confirm.
  const now = orders.filter((o) => !o.acceptedAt && o.status !== 'served').map((o) => o._id);
  if (now.length) for (const o of await Order.find({ _id: { $in: now } }).populate('table', TABLE_FIELDS)) getIO().to(kitchenRoom(req.restaurantId)).emit(ORDER_STATUS_UPDATED, forKitchen(o));

  res.json({ success: true, table, paidOrderIds: orderIds, totalAmount, stillUnpaid, bill: printable(bill) });
}

// POST /api/orders/print-bill { billNo } — waiter: prints a bill they just settled on the counter's printer.
// ponytail: which bills were printed is kept in memory; after a server restart a second copy is not marked DUPLICATE.
const printed = new Set();
async function printBill(req, res) {
  const billNo = Number(req.body?.billNo);
  const bill = Number.isInteger(billNo) && (await Bill.findOne({ restaurant: req.restaurantId, billNo, settledBy: req.user._id, cancelled: null, createdAt: { $gt: new Date(Date.now() - 60 * 60000) } }));
  if (!bill) return fail(res, 404, 'You can print only a bill you took the payment for in the last hour. Ask at the counter.');
  const id = String(bill._id);
  const again = printed.has(id);
  printed.add(id);
  if (!(await printAtCounter(req.restaurantId, { bill: printable(bill), mark: again ? 'DUPLICATE' : undefined }))) {
    if (!again) printed.delete(id);
    return fail(res, 503, 'The counter printer is not connected. On the counter computer, open the website and turn on printing on the Printer page.');
  }
  res.json({ success: true });
}

// PATCH /api/orders/move-table — admin, cashier, waiter. Moves every unpaid order of one
// table to another (customers changed tables, or two tables are joined into one bill).
async function moveTable(req, res) {
  const { from, to } = req.body;
  if (typeof from !== 'string' || typeof to !== 'string' || from === to) return fail(res, 400, 'Pick two different tables');
  const [src, dst] = await Promise.all([
    Table.findOne({ _id: from, restaurant: req.restaurantId }),
    Table.findOne({ _id: to, restaurant: req.restaurantId }),
  ]);
  if (!src || !dst) return fail(res, 404, 'Table not found');

  const moved = await Order.updateMany({ table: src._id, status: { $in: UNPAID_STATUSES } }, { table: dst._id });
  if (!moved.modifiedCount) return fail(res, 400, `Table ${src.tableNumber} has no open orders`);
  src.status = 'available';
  dst.status = 'occupied';
  await Promise.all([src.save(), dst.save()]);
  await logAction(req, 'table.move', `${moved.modifiedCount} open order(s) moved from Table ${src.tableNumber} to Table ${dst.tableNumber}`);

  // Cashier screens reload; the new table's phone sees the moved orders on its bill.
  const io = getIO();
  io.to(kitchenRoom(req.restaurantId)).emit(PAYMENT_UPDATED, { moved: true });
  io.to(`table:${dst.tableId}`).emit(NEW_ORDER, { moved: true });
  res.json({ success: true, moved: moved.modifiedCount });
}

// POST /api/orders/offline-bills — admin, chef, cashier. Bills the cashier made on the
// Quick bill screen (maybe with no internet), uploaded later. Each bill is saved once
// (clientId), priced from the menu, marked paid with the next bill number, and stock is cut.
// The food was already sold, so a dish that is sold out now is still accepted.
async function uploadOfflineBills(req, res) {
  const bills = req.body?.bills;
  if (!Array.isArray(bills) || bills.length > 50) {
    return res.status(400).json({ success: false, message: 'bills must be a list of at most 50' });
  }
  const results = [];
  const restaurant = await Restaurant.findById(req.restaurantId).select('happyHour discountLimit');
  for (const b of bills) {
    const clientId = b?.clientId;
    if (typeof clientId !== 'string' || !/^[\w-]{8,64}$/.test(clientId)) {
      results.push({ clientId, error: 'Bad bill id' });
      continue;
    }
    const fail = (error) => results.push({ clientId, error });

    const mine = { restaurant: req.restaurantId, clientId };
    const done = (await Bill.findOne(mine).select('billNo')) || (await Order.findOne(mine).select('billNo')); // no Bill: made before the bill book
    if (done) { results.push({ clientId, billNo: done.billNo }); continue; } // sent before: skip

    const away = b.tableId === 'takeaway'; // no table: the normal menu price, "Takeaway" on the bill
    if (away) b.tableId = String(new mongoose.Types.ObjectId());
    if (!mongoose.isValidObjectId(b.tableId) || typeof b.tableId !== 'string' || !Array.isArray(b.items) || !b.items.length || b.items.length > 100) { fail('Bad bill'); continue; }
    // The customer already paid what the bill said. So if the table or a dish was deleted, or a price
    // changed meanwhile, the bill is saved as it was printed, and the activity log says so.
    const printed = Array.isArray(b.lines) ? b.lines : [];
    let changed = '';
    let table = away ? { _id: b.tableId, area: 'Takeaway' } : await Table.findById(b.tableId);
    if (!table && Number.isInteger(b.tableNumber)) {
      table = { _id: b.tableId, tableNumber: b.tableNumber, area: typeof b.area === 'string' ? b.area.slice(0, 60) : undefined };
      changed = 'the table was deleted';
    }
    if (!table || (table.restaurant && !table.restaurant.equals(req.restaurantId))) { fail('Table not found'); continue; }
    // askOpen: sent live, nobody was asked yet. Guests of this table did not pay, so the cashier says if this is really a separate bill.
    if (b.askOpen === true && !away && !TOKEN_AREA.test(table.area || '')) {
      const open = await Order.find({ restaurant: req.restaurantId, table: table._id, status: { $in: UNPAID_STATUSES } }).select('totalAmount');
      if (open.length) { results.push({ clientId, openBill: open.reduce((s, x) => s + x.totalAmount, 0) }); continue; }
    }

    const ids = b.items.map((i) => String(i?.menuItem));
    if (!ids.every((id) => mongoose.isValidObjectId(id)) || (await MenuItem.exists({ _id: { $in: ids }, restaurant: { $ne: req.restaurantId } }))) { fail('Bad bill'); continue; }
    const menuItems = await MenuItem.find({ _id: { $in: ids }, restaurant: req.restaurantId });
    const map = await withInside(menuItems, req.restaurantId);
    const createdAt = madeAtOf(b.madeAt); // the time the bill was really made
    const then = { area: away ? undefined : table.area, dishes: map, restaurant, at: createdAt.getTime() };
    const lines = [];
    for (const [i, requested] of b.items.entries()) {
      const m = map.get(ids[i]);
      let line = m ? linePriced(m, requested, then, printed[i]?.price) : 'A dish on this bill was deleted from the menu';
      const paper = printedLine(printed[i], requested);
      if (paper && (typeof line === 'string' || line.price !== paper.price) && (await menuChanged(req.restaurantId, createdAt, m?.name || paper.name))) {
        line = { menuItem: ids[i], ...(m && { station: m.station || '' }), ...(typeof line === 'object' && line), ...paper };
        changed ||= m ? `the menu price of ${m.name} changed` : `${paper.name} was deleted from the menu`;
      }
      if (typeof line === 'string') { lines.length = 0; fail(line); break; }
      lines.push(line);
    }
    if (!lines.length) continue;

    const total = lines.reduce((s, l) => s + l.price * l.quantity, 0);
    const discount = parseDiscount(b.discount, total);
    if (typeof discount === 'string') { fail(discount); continue; }
    const approved = await approveDiscount(req, discount, total, restaurant.discountLimit);
    // One bill: the screen asks and sends it again. Among others only this one waits, for its Try again.
    if (approved.refused && bills.length === 1) return res.status(approved.refused.status).json(approved.refused.body);
    if (approved.refused) { fail(approved.refused.body.message); continue; }

    const offlineNo = typeof b.offlineNo === 'string' ? b.offlineNo.slice(0, 30) : null;
    const payMode = PAY_MODES.includes(b.payMode) ? b.payMode : 'cash'; // bills saved before this field existed were cash

    let order;
    let bill;
    try {
      bill = await saveBill({ restaurantId: req.restaurantId, user: req.user, table, discount, discountReason: approved.reason, discountBy: approved.by, payMode, paidAt: createdAt, guests: b.guests, clientId, offlineNo, printedTotal: b.printedTotal }, async (session, billNo, gstPercent) => {
        [order] = await Order.create([{ restaurant: req.restaurantId, table: table._id, items: lines, status: 'paid', paidAt: createdAt, billNo, gstPercent, discount, clientId, offlineNo, createdAt, payMode, settledBy: req.user._id, settledByName: req.user.name, takenBy: req.user._id, takenByName: req.user.name }], { session });
        return [order];
      });
    } catch (err) {
      if (err.code !== 11000) throw err; // the same bill arrived twice at once
      const again = await Order.findOne({ restaurant: req.restaurantId, clientId }).select('billNo');
      if (!again) throw err;
      results.push({ clientId, billNo: again.billNo });
      continue;
    }
    await useIngredients([order._id]);
    // Dish stock counts: take what was sold; at 0 the dish shows sold out.
    const sold = countDishes(lines);
    for (const [id, qty] of sold) await MenuItem.updateOne({ _id: id, stock: { $ne: null } }, { $inc: { stock: -qty } });
    await MenuItem.updateMany({ _id: { $in: [...sold.keys()] }, stock: { $lte: 0 } }, { stock: 0, isAvailable: false });
    await logAction(req, 'bill.quick', `Quick bill ${order.billNo}${offlineNo ? ` (${offlineNo})` : ''}, ${table.tableNumber == null ? table.area : `Table ${table.tableNumber}`}: ₹${total - discount} by ${payMode.toUpperCase()}${discount ? ` (discount ₹${discount}${approved.by ? `, approved by ${approved.by}: ${approved.reason}` : ''})` : ''}${changed ? `, saved as printed because ${changed}` : ''}${paperSaid(b.printedTotal, total - discount)}`);
    results.push({ clientId, billNo: order.billNo, bill: printable(bill) });
  }
  if (results.some((r) => r.billNo)) getIO().to(kitchenRoom(req.restaurantId)).emit(PAYMENT_UPDATED, { offline: true });
  res.json({ success: true, results });
}

module.exports = {
  placeOrder,
  getOrdersByTable,
  getKitchenOrders,
  getOpenTabs,
  checkoutTable,
  updateOrderStatus,
  getAllOrders,
  moveTable,
  uploadOfflineBills,
  printBill,
  priceCart,
  takeStock,
  giveBack,
  MOST_PLATES,
};
