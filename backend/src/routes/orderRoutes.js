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
} = require('../controllers/orderController');
const { protect, restrictTo, optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

// Public customer flow
router.post('/', optionalAuth, placeOrder);
router.get('/table/:tableId', getOrdersByTable);

// Chef/admin flow
// Kitchen board: chefs cook, waiters watch it to serve (they may only mark served).
router.get('/kitchen', protect, restrictTo('admin', 'chef', 'waiter', 'cashier'), getKitchenOrders); // cashier: token screen
router.patch('/:id/status', protect, restrictTo('admin', 'chef', 'waiter'), updateOrderStatus);
// Bills: cashier / reception settles them.
router.get('/open-tabs', protect, restrictTo('admin', 'chef', 'cashier', 'waiter'), getOpenTabs); // waiter: floor view
router.patch('/checkout/:tableId', protect, restrictTo('admin', 'chef', 'cashier'), checkoutTable);
router.post('/offline-bills', protect, restrictTo('admin', 'chef', 'cashier'), uploadOfflineBills);
router.patch('/move-table', protect, restrictTo('admin', 'chef', 'cashier', 'waiter'), moveTable);

// Admin only
router.get('/', protect, restrictTo('admin'), getAllOrders);

module.exports = router;
