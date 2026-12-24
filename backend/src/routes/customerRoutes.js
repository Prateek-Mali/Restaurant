const express = require('express');
const { listCustomers, customerVisits, setReward } = require('../controllers/customerController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect);
router.get('/', restrictTo('admin'), listCustomers);
router.put('/reward', restrictTo('admin'), setReward);
router.post('/visits', restrictTo('admin', 'chef', 'cashier'), customerVisits);

module.exports = router;
