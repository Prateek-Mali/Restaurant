const express = require('express');
const { getRevenueSummary } = require('../controllers/paymentController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

// Admin only
router.get('/revenue', protect, restrictTo('admin'), getRevenueSummary);

module.exports = router;
