const express = require('express');
const { getReservations, createReservation, updateReservation, getOnline, setOnline, publicInfo, publicRequest } = require('../controllers/reservationController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();
// Public "Book a table" page — no login.
router.get('/public/:restaurantId', publicInfo);
router.post('/public/:restaurantId', publicRequest);

router.use(protect, restrictTo('admin', 'waiter', 'cashier'));
router.get('/online', getOnline);
router.patch('/online', restrictTo('admin'), setOnline);
router.get('/', getReservations);
router.post('/', createReservation);
router.patch('/:id', updateReservation);

module.exports = router;
