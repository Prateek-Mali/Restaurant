const express = require('express');
const {
  getTaxonomy,
  saveCategory,
  deleteCategory,
  getMenu,
  getPublicMenu,
  getAllMenuItems,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  toggleAvailability,
  getHappyHour,
  saveHappyHour,
} = require('../controllers/menuController');
const { protect, restrictTo, optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

// Public — the customer's menu page needs the tree to build its browsing tabs.
router.get('/taxonomy', optionalAuth, getTaxonomy);
router.get('/', getMenu);
router.get('/public/:restaurantId', getPublicMenu);

router.get('/all', protect, restrictTo('admin'), getAllMenuItems);
router.get('/happy-hour', protect, restrictTo('admin'), getHappyHour);
router.put('/happy-hour', protect, restrictTo('admin'), saveHappyHour);
router.put('/categories', protect, restrictTo('admin'), saveCategory);
router.delete('/categories/:section/:key', protect, restrictTo('admin'), deleteCategory);
router.post('/', protect, restrictTo('admin'), createMenuItem);
router.put('/:id', protect, restrictTo('admin'), updateMenuItem);
router.delete('/:id', protect, restrictTo('admin'), deleteMenuItem);
router.patch('/:id/toggle-availability', protect, restrictTo('admin', 'chef'), toggleAvailability);

module.exports = router;
