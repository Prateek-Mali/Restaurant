const express = require('express');
const { listCustomers, getCustomer, addCustomer, changeCustomer, removeCustomer, takePayment, deletePayment } = require('../controllers/udhaarController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect);

// The chef can put a bill on udhaar too, so needs the list and "add".
router.get('/', restrictTo('admin', 'cashier', 'chef'), listCustomers);
router.post('/', restrictTo('admin', 'cashier', 'chef'), addCustomer);
router.get('/:id', restrictTo('admin', 'cashier'), getCustomer);
router.put('/:id', restrictTo('admin'), changeCustomer);
router.delete('/:id', restrictTo('admin'), removeCustomer);
router.post('/:id/payments', restrictTo('admin', 'cashier'), takePayment);
router.delete('/payments/:id', restrictTo('admin'), deletePayment);

module.exports = router;
