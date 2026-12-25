const express = require('express');
const { dayBook, salesRecord, downloadCsv, listBills, billFilters, cancelBill } = require('../controllers/billController');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const { needPin } = require('../utils/payPin');

const router = express.Router();
router.use(protect, restrictTo('admin'));

// No edit and no delete on purpose: models/Bill.js refuses both.
router.get('/', listBills);
router.get('/filters', billFilters);
router.get('/days', dayBook);
router.get('/record', salesRecord);
router.get('/csv', downloadCsv);
router.patch('/:billNo/cancel', needPin, cancelBill);

module.exports = router;
