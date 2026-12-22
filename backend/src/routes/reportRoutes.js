const express = require('express');
const { getActivity, sendMySummary, cronDailySummary } = require('../controllers/reportController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/daily-summary/cron', cronDailySummary); // secret key in the link, no login
router.get('/activity', protect, restrictTo('admin'), getActivity);
router.post('/daily-summary', protect, restrictTo('admin'), sendMySummary);

module.exports = router;
