const express = require('express');
const { getReservations, createReservation, updateReservation, getOnline, setOnline, publicInfo, publicTables, publicRequest, publicCancel, publicBooking, publicBookingCancel, publicMessage } = require('../controllers/reservationController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();
// Public home page and "Book a table" page — no login.
router.get('/public/booking/:code', publicBooking);
router.post('/public/booking/:code/cancel', publicBookingCancel);
router.get('/public/:restaurantId', publicInfo);
router.get('/public/:restaurantId/tables', publicTables);
router.post('/public/:restaurantId', publicRequest);
router.post('/public/:restaurantId/message', publicMessage);
router.post('/public/:restaurantId/:id/cancel', publicCancel);

router.use(protect, restrictTo('admin', 'waiter', 'cashier'));
router.get('/online', getOnline);
router.patch('/online', restrictTo('admin'), setOnline);
router.get('/', getReservations);
router.post('/', createReservation);
router.patch('/:id', updateReservation);

module.exports = router;
