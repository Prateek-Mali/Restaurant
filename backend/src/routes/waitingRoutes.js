const express = require('express');
const { list, add, update } = require('../controllers/waitingController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect, restrictTo('admin', 'waiter', 'cashier')); // the same as bookings
router.get('/', list);
router.post('/', add);
router.patch('/:id', update);

module.exports = router;
