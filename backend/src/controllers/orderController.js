const Order = require('../models/Order');
const Table = require('../models/Table');
const Restaurant = require('../models/Restaurant');
const MenuItem = require('../models/MenuItem');
const { getIO, kitchenRoom } = require('../config/socket');
const { resolveTableContext, locationProblem, metresBetween } = require('../utils/tenant');
const { useIngredients } = require('../utils/inventory');
const { logAction } = require('../utils/activity');
const { NEW_ORDER, ORDER_STATUS_UPDATED, PAYMENT_UPDATED } = require('../sockets/orderEvents');

const UNPAID_STATUSES = ['placed', 'preparing', 'ready', 'served'];
const PAY_MODES = ['cash', 'upi', 'card'];
const TOKEN_AREA = /takeaway|take away|parcel|counter|pickup/i; // tables whose orders get a pickup token

// Next pickup token for today, atomic: today's count + 1, or 1 on a new day.
async function nextToken(restaurantId) {
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  for (let i = 0; i < 3; i++) {
    const r =
      (await Restaurant.findOneAndUpdate({ _id: restaurantId, tokenDay: today }, { $inc: { tokenSeq: 1 } }, { new: true })) ||
      (await Restaurant.findOneAndUpdate({ _id: restaurantId, tokenDay: { $ne: today } }, { tokenDay: today, tokenSeq: 1 }, { new: true }));
    if (r) return r.tokenSeq;
  }
  return undefined;
}
const itemsText = (items) => items.map((i) => `${i.quantity}× ${i.name}`).join(', ');

// One order line priced from the menu (size and add-ons come in as names only).
// Returns the line, or an error message string.
function buildLine(menuItem, requested, area) {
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
  const addonNames = requested.addons === undefined ? [] : requested.addons;
  if (!Array.isArray(addonNames) || new Set(addonNames).size !== addonNames.length) {
    return 'Invalid add-ons';
  }
  for (const n of addonNames) {
    const a = (menuItem.addons || []).find((x) => x.name === n);
    if (!a) return `An add-on for ${menuItem.name} is no longer available`;
    price += a.price;
  }
  if (addonNames.length) name += ` + ${addonNames.join(', ')}`;
  return { menuItem: menuItem._id, name, price, quantity, portion, station: menuItem.station || '' };
}

// Optional discount on a whole bill: { type: 'amount' | 'percent', value }. Returns ₹ off, or an error string.
function parseDiscount(d, totalAmount) {
  if (d === undefined || d === null) return 0;
  const value = Number(d.value);
  if (!['amount', 'percent'].includes(d.type) || typeof d.value !== 'number' || !Number.isFinite(value) || value < 0 || (d.type === 'percent' && value > 100)) {
    return 'Discount must be a ₹ amount or a % from 0 to 100';
  }
  const discount = Math.round((d.type === 'percent' ? (totalAmount * value) / 100 : value) * 100) / 100;
  return discount > totalAmount ? 'Discount is more than the bill' : discount;
}

// POST /api/orders — public, called by the customer using their tableId
async function placeOrder(req, res) {
  const { tableId, items } = req.body;

  if (!tableId || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: 'tableId and a non-empty items array are required' });
  }

  const { table, restaurant } = await resolveTableContext(tableId);

  // Paused by the admin or a waiter: only this restaurant's staff can still place orders.
  const isStaff = req.user && String(req.user.restaurant) === String(restaurant._id);

  // Staff phones give each order their own id, so one sent again after bad internet is saved once.
  const { clientId } = req.body;
  let offlineAt;
  if (clientId !== undefined) {
    // Expired login: say so, never save it as a customer's order.
    if (!isStaff) return res.status(401).json({ success: false, message: 'Please sign in again to send this order' });
    if (typeof clientId !== 'string' || !/^[\w-]{8,64}$/.test(clientId)) return res.status(400).json({ success: false, message: 'Bad order id' });
    const done = await Order.findOne({ restaurant: restaurant._id, clientId }).populate('table', 'tableNumber tableId area');
    if (done) return res.json({ success: true, order: done });
    const age = Date.now() - new Date(req.body.madeAt);
    if (age > 60 * 1000 && age < 24 * 3600 * 1000) offlineAt = new Date(req.body.madeAt);
  }

  // A refused customer order goes in the Activity log, so the owner can see why it was stopped.
  // ponytail: one log line per refused try, no throttle; add one if someone floods it.
  const refuse = async (status, code, message, why) => {
    await logAction({ restaurantId: restaurant._id, user: { name: 'Customer', role: 'customer' } }, 'blocked.' + code.toLowerCase(), `Table ${table.tableNumber}: ${why}`);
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

  // Stops spam: a table can place at most 3 orders in 10 minutes.
  const recentOrders = await Order.countDocuments({ table: table._id, createdAt: { $gte: new Date(Date.now() - 10 * 60 * 1000) } });
  if (recentOrders >= 3 && !offlineAt) { // orders saved while offline arrive together
    return refuse(429, 'TOO_MANY_ORDERS', 'Too many orders from this table. Please wait a few minutes or ask a waiter.', 'more than 3 orders in 10 minutes');
  }

  // Only this restaurant's dishes: an id from another restaurant's menu is treated
  // as nonexistent, so nobody can order across restaurants.
  const menuItemIds = items.map((i) => i.menuItem);
  const menuItems = await MenuItem.find({ _id: { $in: menuItemIds }, restaurant: restaurant._id });
  const menuItemMap = new Map(menuItems.map((m) => [m._id.toString(), m]));

  const orderItems = [];
  for (const requested of items) {
    const menuItem = menuItemMap.get(requested.menuItem);
    if (!menuItem || !menuItem.isAvailable) {
      return res.status(400).json({
        success: false,
        message: menuItem ? `${menuItem.name} is sold out right now` : 'A dish in your cart is no longer on the menu',
      });
    }
    const line = buildLine(menuItem, requested, table.area);
    if (typeof line === 'string') return res.status(400).json({ success: false, message: line });
    orderItems.push(line);
  }

  // Stock: take each dish's portions atomically, so two phones can't both get the last one.
  const wanted = new Map();
  orderItems.forEach((i) => wanted.set(String(i.menuItem), (wanted.get(String(i.menuItem)) || 0) + i.quantity));
  const taken = [];
  for (const [id, qty] of wanted) {
    const m = menuItemMap.get(id);
    if (m.stock === null || m.stock === undefined) continue;
    const ok = await MenuItem.updateOne({ _id: id, stock: { $gte: qty } }, { $inc: { stock: -qty } });
    if (!ok.modifiedCount) {
      await Promise.all(taken.map(([tid, tqty]) => MenuItem.updateOne({ _id: tid }, { $inc: { stock: tqty } })));
      const left = (await MenuItem.findById(id).select('stock'))?.stock ?? 0;
      return res.status(400).json({ success: false, message: left ? `Only ${left} ${m.name} left` : `${m.name} is sold out` });
    }
    taken.push([id, qty]);
  }
  if (taken.length) {
    await MenuItem.updateMany({ _id: { $in: taken.map(([id]) => id) }, stock: 0 }, { isAvailable: false });
  }

  const token = TOKEN_AREA.test(table.area || '') ? await nextToken(restaurant._id) : undefined;
  // Keep the phone's distance on the order, so the admin can see where it was placed from.
  const loc = req.body.location;
  const hasSpot = restaurant.geoLat != null && Number.isFinite(loc?.lat) && Number.isFinite(loc?.lng);
  const distanceM = hasSpot ? Math.round(metresBetween(restaurant.geoLat, restaurant.geoLng, loc.lat, loc.lng)) : undefined;
  const gpsAccuracyM = hasSpot && Number.isFinite(loc.accuracy) ? Math.round(loc.accuracy) : undefined;

  let order;
  try {
    order = await Order.create({ restaurant: restaurant._id, table: table._id, items: orderItems, status: 'placed', token, distanceM, gpsAccuracyM, clientId, offlineAt, ...(isStaff ? { takenBy: req.user._id, takenByName: req.user.name } : { takenByName: 'Customer (QR)' }) });
  } catch (err) {
    if (err.code !== 11000) throw err; // the same order arrived twice at once: give back the stock, keep the first
    for (const [id, qty] of taken) await MenuItem.updateOne({ _id: id }, { $inc: { stock: qty }, isAvailable: true });
    return res.json({ success: true, order: await Order.findOne({ restaurant: restaurant._id, clientId }).populate('table', 'tableNumber tableId area') });
  }

  table.status = 'occupied';
  await table.save();

  const populatedOrder = await order.populate('table', 'tableNumber tableId area');

  const io = getIO();
  io.to(kitchenRoom(restaurant._id)).emit(NEW_ORDER, populatedOrder);
  io.to(`table:${tableId}`).emit(NEW_ORDER, populatedOrder);

  res.status(201).json({ success: true, order: populatedOrder });
}

// GET /api/orders/table/:tableId — public, customer polls their own order status
async function getOrdersByTable(req, res) {
  const { table } = await resolveTableContext(req.params.tableId);

  const orders = await Order.find({ table: table._id })
    .populate('table', 'tableNumber tableId area')
    .sort({ createdAt: -1 });
  res.json({ success: true, orders });
}

// GET /api/orders/kitchen — chef/admin only. Active orders, oldest first.
async function getKitchenOrders(req, res) {
  const orders = await Order.find({ restaurant: req.restaurantId, status: { $in: ['placed', 'preparing', 'ready'] } })
    .populate('table', 'tableNumber tableId area')
    .sort({ createdAt: 1 });

  res.json({ success: true, orders });
}

// PATCH /api/orders/:id/status — chef/admin only
async function updateOrderStatus(req, res) {
  const { status } = req.body;
  const validStatuses = ['placed', 'preparing', 'ready', 'served', 'paid', 'cancelled'];

  if (!validStatuses.includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid status value' });
  }
  if (req.user.role === 'waiter' && status !== 'served') {
    return res.status(403).json({ success: false, message: 'Waiters can only mark orders as served' });
  }

  const order = await Order.findOne({ _id: req.params.id, restaurant: req.restaurantId }).populate(
    'table',
    'tableNumber tableId'
  );
  if (!order) {
    return res.status(404).json({ success: false, message: 'Order not found' });
  }
  // Paid and cancelled are final: undoing them would hide cash from sales or bill a customer twice.
  if (['paid', 'cancelled'].includes(order.status)) {
    return res.status(400).json({ success: false, message: `This order is already ${order.status} and can't be changed` });
  }

  const cancelling = status === 'cancelled' && order.status !== 'cancelled';
  const was = order.status;
  order.status = status;
  if (status === 'placed') order.cookingAt = undefined;
  if (['placed', 'preparing'].includes(status)) order.readyAt = undefined; // sent back to the kitchen
  if (status === 'preparing') order.cookingAt = new Date();
  if (status === 'ready') order.readyAt = new Date();
  await order.save();
  if (cancelling) await logAction(req, 'order.cancel', `Table ${order.table?.tableNumber}: ${itemsText(order.items)} (₹${order.totalAmount}), was ${was}`);
  else if (status === 'paid') await logAction(req, 'order.paid', `Table ${order.table?.tableNumber}: ₹${order.totalAmount} marked paid from the kitchen screen (no bill number)`);

  // Cooking started (or later): take its ingredients out of stock, once. A cancel after
  // this keeps them out, because the food was already made (waste).
  if (!['placed', 'cancelled'].includes(status)) await useIngredients([order._id]);

  // Cancelled: give the portions back to dishes that track stock.
  if (cancelling) {
    await Promise.all(
      order.items.map((i) => MenuItem.updateOne({ _id: i.menuItem, stock: { $ne: null } }, { $inc: { stock: i.quantity } }))
    );
    // A dish that went sold out from this order is back on the menu.
    await MenuItem.updateMany({ _id: { $in: order.items.map((i) => i.menuItem) }, stock: { $gt: 0 } }, { isAvailable: true });
  }

  const io = getIO();
  io.to(kitchenRoom(req.restaurantId)).emit(ORDER_STATUS_UPDATED, order);
  io.to(`table:${order.table.tableId}`).emit(ORDER_STATUS_UPDATED, order);

  res.json({ success: true, order });
}

// GET /api/orders — admin only, with date range filters for the revenue dashboard
async function getAllOrders(req, res) {
  const { startDate, endDate } = req.query;

  const filter = { restaurant: req.restaurantId };
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) filter.createdAt.$lte = new Date(endDate);
  }

  const orders = await Order.find(filter)
    .populate('table', 'tableNumber tableId area')
    .sort({ createdAt: -1 });

  res.json({ success: true, orders });
}

// GET /api/orders/open-tabs — chef/admin only. Every table with unpaid orders, combined into one running bill.
async function getOpenTabs(req, res) {
  const orders = await Order.find({ restaurant: req.restaurantId, status: { $in: UNPAID_STATUSES } })
    .populate('table', 'tableNumber tableId area')
    .sort({ createdAt: 1 });

  const tabsByTable = new Map();
  for (const order of orders) {
    if (!order.table) continue;
    const key = order.table._id.toString();
    if (!tabsByTable.has(key)) {
      tabsByTable.set(key, { table: order.table, orders: [], totalAmount: 0 });
    }
    const tab = tabsByTable.get(key);
    tab.orders.push(order);
    tab.totalAmount += order.totalAmount;
  }

  res.json({ success: true, tabs: Array.from(tabsByTable.values()) });
}

// Everything the cashier needs to print the bill.
function printableBill({ name, address, gstin, fssai, logoUrl }, table, orders, { billNo, discount, payMode, date = new Date() }) {
  const totalAmount = orders.reduce((sum, o) => sum + o.totalAmount, 0);
  return { restaurant: { name, address, gstin, fssai, logoUrl }, billNo, date, tableNumber: table.tableNumber, area: table.area, items: orders.flatMap((o) => o.items), totalAmount, discount, payable: totalAmount - discount, payMode };
}

// PATCH /api/orders/checkout/:tableId — chef/admin only. Marks every unpaid order for a
// table as paid in one go and frees the table for the next customer.
//
// NOTE(payments): this is the reference implementation for settling a bill — the
// online-payment path in paymentController.verifyPayment must end up doing exactly
// this (settle whole tab → free table → emit PAYMENT_UPDATED). If you're adding
// Razorpay, share this logic rather than reimplementing it. docs/ADDING_PAYMENTS.md
async function checkoutTable(req, res) {
  const table = await Table.findOne({ _id: req.params.tableId, restaurant: req.restaurantId });
  if (!table) {
    return res.status(404).json({ success: false, message: 'Table not found' });
  }

  // Only the orders the cashier's screen showed (orderIds), so an order placed while the
  // customer was paying stays unpaid instead of being marked paid without the money.
  const filter = { table: table._id, status: { $in: UNPAID_STATUSES } };
  const seen = req.body?.orderIds;
  if (seen !== undefined) {
    if (!Array.isArray(seen) || !seen.every((id) => typeof id === 'string')) {
      return res.status(400).json({ success: false, message: 'orderIds must be a list of order ids' });
    }
    filter._id = { $in: seen };
  }

  // Bills carry the cashier device's own id, because they may be made without internet and sent later.
  const { clientId: billId, clientIds = [], offlineNo, printedTotal } = req.body || {};
  const paperNo = typeof offlineNo === 'string' ? offlineNo.slice(0, 30) : undefined;
  let sentBefore = async () => null;
  if (billId !== undefined) {
    if (typeof billId !== 'string' || !/^[\w-]{8,64}$/.test(billId)) return res.status(400).json({ success: false, message: 'Bad bill id' });
    if (!seen || !Array.isArray(clientIds) || !clientIds.every((id) => typeof id === 'string')) return res.status(400).json({ success: false, message: 'Bad bill' });
    // Already settled by an earlier try: the same bill again, nothing changes (only the paper number is added).
    sentBefore = async () => {
      const paid = await Order.find({ restaurant: req.restaurantId, billClientId: billId }).sort({ createdAt: 1 });
      if (!paid.length) return null;
      if (paperNo && !paid[0].offlineNo) await Order.updateMany({ restaurant: req.restaurantId, billClientId: billId }, { offlineNo: paperNo });
      const bill = printableBill(await Restaurant.findById(req.restaurantId), table, paid, { billNo: paid[0].billNo, discount: paid.reduce((s, o) => s + (o.discount || 0), 0), payMode: paid[0].payMode });
      const stillUnpaid = await Order.countDocuments({ table: table._id, status: { $in: UNPAID_STATUSES } });
      return { success: true, table, paidOrderIds: paid.map((o) => o._id), totalAmount: bill.totalAmount, stillUnpaid, bill };
    };
    const before = await sentBefore();
    if (before) return res.json(before);
    // clientIds: orders this device took offline; it knows them only by their own id.
    delete filter._id;
    filter.$or = [{ _id: { $in: seen } }, { clientId: { $in: clientIds } }];
  }
  const orders = await Order.find(filter).sort({ createdAt: 1 });
  // All or nothing: the customer paid for exactly these orders. If another device already billed, moved
  // or cancelled one, a person must look, or the money and the bills would not match.
  if (billId !== undefined && orders.length !== seen.length + clientIds.length) {
    const first = await sentBefore(); // or this same bill was settled a moment ago
    if (first) return res.json(first);
    const all = await Order.find({ restaurant: req.restaurantId, $or: filter.$or }).select('status billNo');
    const nos = [...new Set(all.filter((o) => o.status === 'paid' && o.billNo).map((o) => o.billNo))];
    const why = nos.length ? `already paid (Bill ${nos.join(', ')})` : all.some((o) => o.status === 'cancelled') ? 'cancelled' : 'moved or changed';
    return res.status(409).json({ success: false, message: `An order on this bill was ${why} on another device. Check Payments again.` });
  }
  if (orders.length === 0) {
    return res.status(400).json({ success: false, message: 'This table has no unpaid orders' });
  }
  const totalAmount = orders.reduce((sum, o) => sum + o.totalAmount, 0);

  const discount = parseDiscount(req.body?.discount, totalAmount);
  if (typeof discount === 'string') return res.status(400).json({ success: false, message: discount });
  const payMode = req.body?.payMode;
  if (!PAY_MODES.includes(payMode)) return res.status(400).json({ success: false, message: 'Pick how the customer paid: Cash, UPI or Card' });

  const orderIds = orders.map((o) => o._id);
  await useIngredients(orderIds); // orders settled straight from "placed" were still cooked
  // Next bill number, taken atomically so two counters never get the same one.
  const restaurant = await Restaurant.findByIdAndUpdate(req.restaurantId, { $inc: { billSeq: 1 } }, { new: true });
  const billNo = restaurant.billSeq;
  const settled = await Order.updateMany({ _id: { $in: orderIds }, status: { $in: UNPAID_STATUSES } }, { status: 'paid', billNo, payMode, settledBy: req.user._id, settledByName: req.user.name, billClientId: billId, ...(paperNo ? { offlineNo: paperNo } : {}) });
  if (!settled.modifiedCount) { // the same bill arrived twice at once, or another counter was faster
    const first = await sentBefore();
    return first ? res.json(first) : res.status(409).json({ success: false, message: 'This bill was just paid on another device. Check Payments again.' });
  }
  if (discount) await Order.updateOne({ _id: orderIds[0] }, { discount });

  // Free the table only if nothing is left to pay.
  const stillUnpaid = await Order.countDocuments({ table: table._id, status: { $in: UNPAID_STATUSES } });
  if (!stillUnpaid) {
    table.status = 'available';
    await table.save();
  }

  await logAction(req, 'bill.paid', `Bill ${billNo}${paperNo ? ` (${paperNo})` : ''}, Table ${table.tableNumber}: ₹${totalAmount - discount} by ${payMode.toUpperCase()}${discount ? ` (discount ₹${discount} on ₹${totalAmount})` : ''}${Number.isFinite(printedTotal) && Math.abs(printedTotal - (totalAmount - discount)) >= 0.01 ? `, but the paper bill said ₹${printedTotal}` : ''}`);

  const io = getIO();
  io.to(kitchenRoom(req.restaurantId)).emit(PAYMENT_UPDATED, { table, totalAmount, orderIds });
  io.to(`table:${table.tableId}`).emit(PAYMENT_UPDATED, { table, totalAmount, orderIds });

  const bill = printableBill(restaurant, table, orders, { billNo, discount, payMode });
  res.json({ success: true, table, paidOrderIds: orderIds, totalAmount, stillUnpaid, bill });
}

// PATCH /api/orders/move-table — admin, cashier, waiter. Moves every unpaid order of one
// table to another (customers changed tables, or two tables are joined into one bill).
async function moveTable(req, res) {
  const { from, to } = req.body;
  if (typeof from !== 'string' || typeof to !== 'string' || from === to) {
    return res.status(400).json({ success: false, message: 'Pick two different tables' });
  }
  const [src, dst] = await Promise.all([
    Table.findOne({ _id: from, restaurant: req.restaurantId }),
    Table.findOne({ _id: to, restaurant: req.restaurantId }),
  ]);
  if (!src || !dst) return res.status(404).json({ success: false, message: 'Table not found' });

  const moved = await Order.updateMany({ table: src._id, status: { $in: UNPAID_STATUSES } }, { table: dst._id });
  if (!moved.modifiedCount) return res.status(400).json({ success: false, message: `Table ${src.tableNumber} has no open orders` });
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
  for (const b of bills) {
    const clientId = b?.clientId;
    if (typeof clientId !== 'string' || !/^[\w-]{8,64}$/.test(clientId)) {
      results.push({ clientId, error: 'Bad bill id' });
      continue;
    }
    const fail = (error) => results.push({ clientId, error });

    const done = await Order.findOne({ restaurant: req.restaurantId, clientId }).select('billNo');
    if (done) { results.push({ clientId, billNo: done.billNo }); continue; } // sent before: skip

    if (typeof b.tableId !== 'string' || !Array.isArray(b.items) || !b.items.length || b.items.length > 100) { fail('Bad bill'); continue; }
    const table = await Table.findOne({ _id: b.tableId, restaurant: req.restaurantId }).catch(() => null);
    if (!table) { fail('Table not found'); continue; }

    const menuItems = await MenuItem.find({ _id: { $in: b.items.map((i) => String(i?.menuItem)) }, restaurant: req.restaurantId }).catch(() => []);
    const map = new Map(menuItems.map((m) => [String(m._id), m]));
    const lines = [];
    for (const requested of b.items) {
      const m = map.get(String(requested?.menuItem));
      const line = m ? buildLine(m, requested, table.area) : 'A dish on this bill was deleted from the menu';
      if (typeof line === 'string') { lines.length = 0; fail(line); break; }
      lines.push(line);
    }
    if (!lines.length) continue;

    const total = lines.reduce((s, l) => s + l.price * l.quantity, 0);
    const discount = parseDiscount(b.discount, total);
    if (typeof discount === 'string') { fail(discount); continue; }

    // Keep the time the bill was really made (at most 7 days back, never in the future).
    const madeAt = new Date(b.madeAt);
    const createdAt = madeAt > Date.now() - 7 * 864e5 && madeAt <= Date.now() ? madeAt : new Date();
    const offlineNo = typeof b.offlineNo === 'string' ? b.offlineNo.slice(0, 30) : null;
    const payMode = PAY_MODES.includes(b.payMode) ? b.payMode : 'cash'; // bills saved before this field existed were cash

    const restaurant = await Restaurant.findByIdAndUpdate(req.restaurantId, { $inc: { billSeq: 1 } }, { new: true });
    let order;
    try {
      order = await Order.create({ restaurant: req.restaurantId, table: table._id, items: lines, status: 'paid', billNo: restaurant.billSeq, discount, clientId, offlineNo, createdAt, payMode, settledBy: req.user._id, settledByName: req.user.name, takenBy: req.user._id, takenByName: req.user.name });
    } catch (err) {
      if (err.code !== 11000) throw err; // the same bill arrived twice at once
      const again = await Order.findOne({ restaurant: req.restaurantId, clientId }).select('billNo');
      results.push({ clientId, billNo: again?.billNo });
      continue;
    }
    await useIngredients([order._id]);
    // Dish stock counts: take what was sold; at 0 the dish shows sold out.
    for (const l of lines) await MenuItem.updateOne({ _id: l.menuItem, stock: { $ne: null } }, { $inc: { stock: -l.quantity } });
    await MenuItem.updateMany({ _id: { $in: lines.map((l) => l.menuItem) }, stock: { $lte: 0 } }, { stock: 0, isAvailable: false });
    await logAction(req, 'bill.quick', `Quick bill ${order.billNo}${offlineNo ? ` (${offlineNo})` : ''}, Table ${table.tableNumber}: ₹${total - discount} by ${payMode.toUpperCase()}${discount ? ` (discount ₹${discount})` : ''}`);
    results.push({ clientId, billNo: order.billNo });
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
};
