const express = require('express');
const { publicPlace, publicOrder, publicPaid, list, update, getOnline, setOnline } = require('../controllers/collectController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();
// The customer, no login. code = the secret in their private link.
router.get('/public/order/:code', publicOrder);
router.post('/public/order/:code/paid', publicPaid);
router.post('/public/:restaurantId', publicPlace);

router.use(protect, restrictTo('admin', 'chef', 'waiter', 'cashier'));
router.get('/online', restrictTo('admin'), getOnline);
router.patch('/online', restrictTo('admin'), setOnline);
router.get('/', list);
router.patch('/:id', update);

module.exports = router;
