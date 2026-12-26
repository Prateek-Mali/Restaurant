const express = require('express');
const {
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
} = require('../controllers/orderController');
const { protect, restrictTo, billsAllowed, optionalAuth } = require('../middleware/authMiddleware');
const { needPin } = require('../utils/payPin');

const router = express.Router();

// Public customer flow
router.post('/', optionalAuth, placeOrder);
router.get('/table/:tableId', getOrdersByTable);

// Chef/admin flow
// Kitchen board: chefs cook, waiters confirm QR orders and serve.
router.get('/kitchen', protect, restrictTo('admin', 'chef', 'waiter', 'cashier'), getKitchenOrders); // cashier: token screen
router.patch('/:id/status', protect, restrictTo('admin', 'chef', 'waiter'), updateOrderStatus);
// Bills: the cashier settles them, or the waiter at the table (no discounts).
router.get('/open-tabs', protect, restrictTo('admin', 'chef', 'cashier', 'waiter'), getOpenTabs); // waiter: floor view
router.patch('/checkout/:tableId', protect, restrictTo('admin', 'chef', 'cashier', 'waiter'), billsAllowed, needPin, checkoutTable);
router.post('/print-bill', protect, restrictTo('waiter'), printBill);
router.post('/offline-bills', protect, restrictTo('admin', 'chef', 'cashier'), billsAllowed, needPin, uploadOfflineBills);
router.patch('/move-table', protect, restrictTo('admin', 'chef', 'cashier', 'waiter'), moveTable);

// Admin only
router.get('/', protect, restrictTo('admin'), getAllOrders);

module.exports = router;
