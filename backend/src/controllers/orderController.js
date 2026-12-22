const Order = require('../models/Order');
const Table = require('../models/Table');
const MenuItem = require('../models/MenuItem');
const { getIO, kitchenRoom } = require('../config/socket');
const { resolveTableContext } = require('../utils/tenant');
const { NEW_ORDER, ORDER_STATUS_UPDATED, PAYMENT_UPDATED } = require('../sockets/orderEvents');

const UNPAID_STATUSES = ['placed', 'preparing', 'ready', 'served'];

// POST /api/orders — public, called by the customer using their tableId
async function placeOrder(req, res) {
  const { tableId, items } = req.body;

  if (!tableId || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: 'tableId and a non-empty items array are required' });
  }

  const { table, restaurant } = await resolveTableContext(tableId);

  // Paused by the admin or a waiter: only this restaurant's staff can still place orders.
  const isStaff = req.user && String(req.user.restaurant) === String(restaurant._id);
  if (restaurant.qrOrdering === false && !isStaff) {
    return res.status(403).json({
      success: false,
      code: 'ORDERING_PAUSED',
      message: 'Ordering from the phone is turned off right now. You can still see the menu, but you can't order. Please ask a waiter to take your order.',
    });
  }

  // Stops spam: a table can place at most 3 orders in 10 minutes.
  const recentOrders = await Order.countDocuments({ table: table._id, createdAt: { $gte: new Date(Date.now() - 10 * 60 * 1000) } });
  if (recentOrders >= 3) {
    return res.status(429).json({
      success: false,
      code: 'TOO_MANY_ORDERS',
      message: 'Too many orders from this table. Please wait a few minutes or ask a waiter.',
    });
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
        message: `Menu item ${requested.menuItem} is unavailable or does not exist`,
      });
    }

    const quantity = Number(requested.quantity) || 1;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      return res.status(400).json({ success: false, message: 'Quantity must be between 1 and 50' });
    }
    orderItems.push({
      menuItem: menuItem._id,
      name: menuItem.name,
      price: menuItem.price,
      quantity,
    });
  }

  const order = await Order.create({ restaurant: restaurant._id, table: table._id, items: orderItems, status: 'placed' });

  table.status = 'occupied';
  await table.save();

  const populatedOrder = await order.populate('table', 'tableNumber tableId');

  const io = getIO();
  io.to(kitchenRoom(restaurant._id)).emit(NEW_ORDER, populatedOrder);
  io.to(`table:${tableId}`).emit(NEW_ORDER, populatedOrder);

  res.status(201).json({ success: true, order: populatedOrder });
}

// GET /api/orders/table/:tableId — public, customer polls their own order status
async function getOrdersByTable(req, res) {
  const { table } = await resolveTableContext(req.params.tableId);

  const orders = await Order.find({ table: table._id })
    .populate('table', 'tableNumber tableId')
    .sort({ createdAt: -1 });
  res.json({ success: true, orders });
}

// GET /api/orders/kitchen — chef/admin only. Active orders, oldest first.
async function getKitchenOrders(req, res) {
  const orders = await Order.find({ restaurant: req.restaurantId, status: { $in: ['placed', 'preparing', 'ready'] } })
    .populate('table', 'tableNumber tableId')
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

  order.status = status;
  await order.save();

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
    .populate('table', 'tableNumber tableId')
    .sort({ createdAt: -1 });

  res.json({ success: true, orders });
}

// GET /api/orders/open-tabs — chef/admin only. Every table with unpaid orders, combined into one running bill.
async function getOpenTabs(req, res) {
  const orders = await Order.find({ restaurant: req.restaurantId, status: { $in: UNPAID_STATUSES } })
    .populate('table', 'tableNumber tableId')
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

  const orders = await Order.find({ table: table._id, status: { $in: UNPAID_STATUSES } });
  if (orders.length === 0) {
    return res.status(400).json({ success: false, message: 'This table has no unpaid orders' });
  }

  const orderIds = orders.map((o) => o._id);
  await Order.updateMany({ _id: { $in: orderIds } }, { status: 'paid' });

  table.status = 'available';
  await table.save();

  const totalAmount = orders.reduce((sum, o) => sum + o.totalAmount, 0);

  const io = getIO();
  io.to(kitchenRoom(req.restaurantId)).emit(PAYMENT_UPDATED, { table, totalAmount, orderIds });
  io.to(`table:${table.tableId}`).emit(PAYMENT_UPDATED, { table, totalAmount, orderIds });

  res.json({ success: true, table, paidOrderIds: orderIds, totalAmount });
}

module.exports = {
  placeOrder,
  getOrdersByTable,
  getKitchenOrders,
  getOpenTabs,
  checkoutTable,
  updateOrderStatus,
  getAllOrders,
};
