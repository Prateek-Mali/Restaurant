const express = require('express');
const { getMine, updateMine } = require('../controllers/restaurantController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, restrictTo('admin'));
router.get('/', getMine);
router.patch('/', updateMine);

module.exports = router;
