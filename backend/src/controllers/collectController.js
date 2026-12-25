const crypto = require('crypto');
const mongoose = require('mongoose');
const QRCode = require('qrcode');
const CollectOrder = require('../models/CollectOrder');
const Order = require('../models/Order');
const Restaurant = require('../models/Restaurant');
const { getIO, kitchenRoom } = require('../config/socket');
const { priceCart, takeStock, giveBack, MOST_PLATES } = require('./orderController');
const { PAYMENT_UPDATED } = require('../sockets/orderEvents');
const { logAction } = require('../utils/activity');
const { pinOk } = require('../utils/payPin');
const { saveBill } = require('../utils/bills');
const { fail } = require('../utils/fail');
const { useIngredients } = require('../utils/inventory');
const { tenDigits, isMobile } = require('../utils/mobile');
const { oneByOne } = require('../utils/oneByOne');
const { openRestaurant } = require('../utils/tenant');
const { visitorIp } = require('../utils/visitorIp');
const { inHours, time12 } = require('./reservationController');

// Order and collect: see models/CollectOrder.js for the steps. No app tells us that the UPI money came:
// staff look for it in the restaurant's own UPI app, call the customer, then confirm.
const { takesCollect } = CollectOrder;
const HOUR = 3600 * 1000;
const tellStaff = (order) => getIO().to(kitchenRoom(order.restaurant)).emit('collect_order', order);
const clock = (at) => new Date(at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// POST /api/collect/public/:restaurantId { name, phone, collectAt, note, agree, items } → { code }
// ponytail: per-visitor limit kept in memory (resets on restart): 5 orders an hour.
const recent = new Map();
const publicPlace = (req, res) => oneByOne('collect', () => place(req, res)); // or many sent at once would all pass the limits
async function place(req, res) {
  const r = await openRestaurant(req.params.restaurantId);
  if (!r) return fail(res, 404, 'Restaurant not found');
  if (!takesCollect(r)) return fail(res, 403, 'This restaurant is not taking online orders right now. Please call them.');

  const { name, phone, collectAt, note, agree, items } = req.body || {};
  if (typeof name !== 'string' || !name.trim()) return fail(res, 400, 'Enter your name');
  const mobile = tenDigits(phone);
  if (!isMobile(mobile)) return fail(res, 400, 'Enter a 10-digit mobile number. The restaurant calls it to confirm.');
  if (note !== undefined && typeof note !== 'string') return fail(res, 400, 'Bad note');
  if (agree !== true) return fail(res, 400, 'Please accept the terms to order');
  const at = new Date(collectAt);
  if (typeof collectAt !== 'string' || Number.isNaN(at.getTime())) return fail(res, 400, 'Pick when you will collect');
  // The page offers times from 30 minutes on; a slow form gets 10 minutes more.
  if (at < Date.now() + 20 * 60 * 1000) return fail(res, 400, 'Pick a collection time at least 30 minutes from now');
  if (at > Date.now() + 13 * HOUR) return fail(res, 400, 'Pick a collection time in the next 12 hours');
  if (!inHours(r, at)) return fail(res, 400, `We are open ${time12(r.openAt)} to ${time12(r.closeAt)}. Pick a time in those hours.`);
  if (!Array.isArray(items) || !items.length || items.length > 100) return fail(res, 400, 'Add a dish first');

  const mine = (recent.get(visitorIp(req)) || []).filter((t) => Date.now() - t < HOUR);
  if (mine.length >= 5) return fail(res, 429, 'Too many orders from here. Please call the restaurant.');
  if ((await CollectOrder.countDocuments({ restaurant: r._id, status: 'sent', createdAt: { $gte: new Date(Date.now() - 24 * HOUR) } })) >= 200) return fail(res, 429, 'Too many orders waiting. Please call the restaurant.');

  // Unpaid ones never reach the staff, so they must not close the pickup orders for people who do pay. This only protects the database.
  if ((await CollectOrder.countDocuments({ restaurant: r._id, status: 'unpaid', createdAt: { $gte: new Date(Date.now() - HOUR) } })) >= 1000) return fail(res, 429, 'Too many orders right now. Please call the restaurant.');

  const cart = await priceCart(r, items, { at: Date.now(), strict: true });
  if (cart.message) return res.status(cart.status).json({ success: false, code: cart.code, message: cart.message });
  if (cart.lines.reduce((sum, l) => sum + l.quantity, 0) > MOST_PLATES) return fail(res, 400, `One order can have up to ${MOST_PLATES} plates. Please call the restaurant for a bigger order.`);
  const totalAmount = Math.round(cart.lines.reduce((sum, l) => sum + l.price * l.quantity, 0) * 100) / 100;
  if (!totalAmount) return fail(res, 400, 'This order has nothing to pay. Please call the restaurant.');

  const code = crypto.randomBytes(24).toString('hex');
  await CollectOrder.create({ restaurant: r._id, name, phone: mobile, collectAt: at, note, items: cart.lines, totalAmount, code });
  recent.set(visitorIp(req), [...mine, Date.now()]);
  res.status(201).json({ success: true, code });
}

const byCode = (code) => (/^[a-f0-9]{48}$/.test(code) ? CollectOrder.findOne({ code }) : null);

// What the customer's private page shows. pay: only while it is unpaid and there is time to cook.
async function page(res, order, r) {
  let pay;
  if (order.status === 'unpaid' && takesCollect(r) && order.collectAt > Date.now() + 10 * 60 * 1000) {
    const link = `upi://pay?pa=${r.upiId}&pn=${encodeURIComponent(r.name)}&am=${order.totalAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Order to collect')}`;
    pay = { upiId: r.upiId, link, qr: await QRCode.toDataURL(link, { margin: 1, width: 360 }) };
  }
  const { name, phone, collectAt, note, items, totalAmount, status, cancelReason, billNo, utr } = order;
  res.json({
    success: true,
    restaurant: { id: r._id, name: r.name, phone: r.phone || '', address: r.address || '' },
    order: { name, phone, collectAt, note, totalAmount, status, cancelReason, billNo, paid: Boolean(utr), items: items.map((i) => ({ name: i.name, price: i.price, quantity: i.quantity })) },
    pay,
  });
}

// GET /api/collect/public/order/:code
async function publicOrder(req, res) {
  const order = await byCode(req.params.code);
  const r = order && (await openRestaurant(order.restaurant));
  if (!r) return fail(res, 404, 'Order not found');
  await page(res, order, r);
}

// POST /api/collect/public/order/:code/paid { utr } — "I have paid". Now the staff see the order.
async function publicPaid(req, res) {
  const order = await byCode(req.params.code);
  const r = order && (await openRestaurant(order.restaurant));
  if (!r) return fail(res, 404, 'Order not found');
  const utr = typeof req.body?.utr === 'string' ? req.body.utr.replace(/\s/g, '') : '';
  if (!/^\d{12}$/.test(utr)) return fail(res, 400, 'Enter the 12-digit UPI number (UTR) from your payment app');
  let sent;
  try {
    sent = await CollectOrder.findOneAndUpdate({ _id: order._id, status: 'unpaid' }, { status: 'sent', utr }, { returnDocument: 'after' });
  } catch (err) {
    if (err.code !== 11000) throw err;
    return fail(res, 409, 'This payment number was already used for another order. Check the number, or call the restaurant.');
  }
  if (sent) tellStaff(sent);
  await page(res, sent || (await CollectOrder.findById(order._id)), r); // tapped twice: just shows how it stands
}

// GET /api/collect — orders the staff must act on, by collection time, and those finished in the last 12 hours.
async function list(req, res) {
  const orders = await CollectOrder.find({
    restaurant: req.restaurantId,
    $or: [{ status: { $in: ['sent', 'confirmed', 'cooking', 'ready'] } }, { status: { $in: ['collected', 'cancelled'] }, updatedAt: { $gte: new Date(Date.now() - 12 * HOUR) } }],
  }).sort({ collectAt: 1 }).limit(300);
  res.json({ success: true, orders });
}

const BEFORE = { cooking: 'confirmed', ready: 'cooking', collected: 'ready' };
const CHANGED = new Error('Collect order changed on another device');

// PATCH /api/collect/:id { status, reason }
async function update(req, res) {
  const { status } = req.body || {};
  const its = { _id: String(req.params.id), restaurant: req.restaurantId };
  const now = mongoose.isValidObjectId(its._id) && (await CollectOrder.findOne(its));
  if (!now) return fail(res, 404, 'Order not found');
  const changed = () => fail(res, 409, 'This order was just changed on another device. Please look at it again.');

  if (status === 'confirmed') return confirm(req, res, now, changed);

  let order;
  if (status === 'cancelled') {
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
    if (reason.length < 3) return fail(res, 400, 'Write why. The customer sees it.');
    if (['confirmed', 'cooking', 'ready'].includes(now.status)) return fail(res, 400, `This order is already billed. The admin can cancel Bill ${now.billNo} in Bills.`);
    order = await CollectOrder.findOneAndUpdate({ ...its, status: 'sent' }, { status, cancelReason: reason }, { returnDocument: 'after' });
    if (!order) return changed();
    await logAction(req, 'order.cancel', `Order to collect, ${order.name}: ₹${order.totalAmount}, UPI ${order.utr}. ${reason}`);
  } else {
    if (!Object.hasOwn(BEFORE, String(status))) return fail(res, 400, 'Invalid status value');
    order = await CollectOrder.findOneAndUpdate({ ...its, status: BEFORE[status] }, { status }, { returnDocument: 'after' });
    if (!order) return changed();
    if (status === 'cooking') await useIngredients([order.order]);
  }
  tellStaff(order);
  res.json({ success: true, order });
}

// The money is there: gives the bill its number, puts the order in the sales, and the kitchen may cook.
async function confirm(req, res, now, changed) {
  if (now.status !== 'sent') return changed();
  if (!(await pinOk(req, res))) return undefined;
  const { taken, problem } = await takeStock(now.items);
  if (problem) return fail(res, 400, `${problem}. Call the customer, return the money and cancel this order.`);

  const table = { _id: new mongoose.Types.ObjectId(), area: 'Order to collect' }; // no real table
  const paidAt = new Date();
  let order;
  try {
    await saveBill({ restaurantId: req.restaurantId, user: req.user, table, discount: 0, payMode: 'upi', paidAt, guestPhone: now.phone }, async (session, billNo, gstPercent) => {
      const [paid] = await Order.create([{ restaurant: req.restaurantId, table: table._id, items: now.toObject().items, status: 'paid', paidAt, billNo, gstPercent, payMode: 'upi', settledBy: req.user._id, settledByName: req.user.name, takenByName: 'Customer (online)' }], { session });
      order = await CollectOrder.findOneAndUpdate({ _id: now._id, status: 'sent' }, { status: 'confirmed', billNo, order: paid._id }, { returnDocument: 'after', session });
      if (!order) throw CHANGED;
      return [paid];
    });
  } catch (err) {
    await giveBack(taken);
    if (err !== CHANGED) throw err;
    return changed();
  }
  await logAction(req, 'bill.paid', `Bill ${order.billNo}, order to collect at ${clock(order.collectAt)}, ${order.name}: ₹${order.totalAmount} by UPI ${order.utr}`);
  tellStaff(order);
  getIO().to(kitchenRoom(req.restaurantId)).emit(PAYMENT_UPDATED, { collect: true });
  res.json({ success: true, order });
}

// GET / PATCH /api/collect/online — admin: does the public menu page take orders?
async function getOnline(req, res) {
  res.json({ success: true, on: takesCollect(await Restaurant.findById(req.restaurantId)) });
}
async function setOnline(req, res) {
  const r = await Restaurant.findById(req.restaurantId);
  const on = req.body?.on === true;
  if (on && !r.upiId) return fail(res, 400, 'First add your UPI ID in My restaurant. Customers pay there.');
  await Restaurant.updateOne({ _id: r._id }, { collectOrders: on });
  await logAction(req, 'booking.online', `Order and collect turned ${on ? 'ON' : 'OFF'}`);
  res.json({ success: true, on });
}

module.exports = { publicPlace, publicOrder, publicPaid, list, update, getOnline, setOnline };
