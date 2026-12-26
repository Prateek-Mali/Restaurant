const express = require('express');
const { setFixedCosts, getSalesNeeded, getExpenses, addExpense, changeExpense, deleteExpense, getCashChecks, saveCashCheck, getActivity, sendMySummary, cronDailySummary, getWeekly, setWeekly, sendMyWeek, sendMyMonth } = require('../controllers/reportController');
const { getDay, closeDay, openDay, setDayEnd } = require('../controllers/closeController');
const { getMyOutlets } = require('../controllers/superController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/daily-summary/cron', cronDailySummary); // secret key in the link, no login
router.get('/outlets', protect, restrictTo('admin'), getMyOutlets);
router.get('/activity', protect, restrictTo('admin'), getActivity);
router.get('/cash', protect, restrictTo('admin'), getCashChecks);
router.put('/cash/:day', protect, restrictTo('admin'), saveCashCheck);
router.put('/day-end', protect, restrictTo('admin'), setDayEnd);
router.get('/close/:day', protect, restrictTo('admin'), getDay);
router.post('/close/:day', protect, restrictTo('admin'), closeDay);
router.post('/close/:day/open', protect, restrictTo('admin'), openDay);
router.get('/expenses', protect, restrictTo('admin'), getExpenses);
router.post('/expenses', protect, restrictTo('admin'), addExpense);
router.put('/expenses/:id', protect, restrictTo('admin'), changeExpense);
router.delete('/expenses/:id', protect, restrictTo('admin'), deleteExpense);
router.put('/fixed-costs', protect, restrictTo('admin'), setFixedCosts);
router.get('/sales-needed', protect, restrictTo('admin'), getSalesNeeded);
router.get('/weekly', protect, restrictTo('admin'), getWeekly);
router.put('/weekly', protect, restrictTo('admin'), setWeekly);
router.post('/weekly', protect, restrictTo('admin'), sendMyWeek);
router.post('/ca', protect, restrictTo('admin'), sendMyMonth);
router.post('/daily-summary', protect, restrictTo('admin'), sendMySummary);

module.exports = router;
