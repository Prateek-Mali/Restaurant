const express = require('express');
const { getReservations, createReservation, updateReservation } = require('../controllers/reservationController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect, restrictTo('admin', 'waiter', 'cashier'));
router.get('/', getReservations);
router.post('/', createReservation);
router.patch('/:id', updateReservation);

module.exports = router;
