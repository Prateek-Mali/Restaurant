const express = require('express');
const {
  getQrOrdering,
  setQrOrdering,
  setTheme,
  checkNear, payQr,
  createTable,
  getAllTables,
  resolveTable,
  regenerateQR,
  setArea,
  setSeats,
  getFloorPlan,
  saveFloorPlan,
  deleteTable,
  callWaiter,
  getLocation,
  setLocation,
} = require('../controllers/tableController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const { sendOtp, checkOtp, getPhoneCheck, setPhoneCheck } = require('../controllers/otpController');

const router = express.Router();

router.get('/resolve/:tableId', resolveTable);
router.get('/resolve/:tableId/pay-qr', payQr);
router.post('/resolve/:tableId/near', checkNear);
router.post('/resolve/:tableId/otp', sendOtp);
router.post('/resolve/:tableId/otp/check', checkOtp);
router.post('/call/:tableId', callWaiter);
// Waiters (and the cashier, for counter / takeaway orders) list tables to order on a customer's behalf. The chef: for Quick bill.
router.get('/', protect, restrictTo('admin', 'waiter', 'cashier', 'chef'), getAllTables);
router.get('/qr-ordering', protect, restrictTo('admin', 'waiter'), getQrOrdering);
router.patch('/qr-ordering', protect, restrictTo('admin', 'waiter'), setQrOrdering);
router.patch('/theme', protect, restrictTo('admin'), setTheme);
router.get('/location', protect, restrictTo('admin'), getLocation);
router.patch('/location', protect, restrictTo('admin'), setLocation);

router.use(protect, restrictTo('admin'));

router.get('/phone-check', getPhoneCheck);
router.patch('/phone-check', setPhoneCheck);
router.get('/floor-plan', getFloorPlan);
router.put('/floor-plan', saveFloorPlan);
router.post('/', createTable);
router.patch('/:id/regenerate-qr', regenerateQR);
router.patch('/:id/area', setArea);
router.patch('/:id/seats', setSeats);
router.delete('/:id', deleteTable);

module.exports = router;
