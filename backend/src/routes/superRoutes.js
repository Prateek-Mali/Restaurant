const express = require('express');
const c = require('../controllers/superController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

// The whole panel is for the platform owner only.
router.use(protect, restrictTo('superadmin'));

router.get('/health', c.getHealth);

router.get('/restaurants', c.listRestaurants);
router.post('/restaurants', c.createRestaurant);
router.get('/restaurants/:id', c.getRestaurant);
router.patch('/restaurants/:id', c.updateRestaurant);
router.delete('/restaurants/:id', c.deleteRestaurant);
router.get('/restaurants/:id/bills', c.downloadBills);
router.post('/restaurants/:id/renew', c.renewRestaurant);

router.post('/restaurants/:id/staff', c.addStaff);
router.patch('/restaurants/:id/staff/:userId', c.updateStaff);
router.delete('/restaurants/:id/staff/:userId', c.deleteStaff);

router.get('/settings', c.getSettings);
router.put('/settings', c.saveSettings);

router.get('/earnings', c.getEarnings);
router.get('/errors', c.listErrors);

module.exports = router;
