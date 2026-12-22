const express = require('express');
const {
  login,
  registerStaff,
  getMe,
  updateMe,
  getAllStaff,
  toggleStaffActive,
  deleteStaff,
  forgotPassword,
  resetPassword,
} = require('../controllers/authController');
const { protect, restrictTo, optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/login', login);
router.post('/forgot', forgotPassword);
router.post('/reset', resetPassword);
router.get('/me', protect, getMe);
router.patch('/me', protect, updateMe);

// Auth handled inside the controller: requires an admin token normally, but
// bootstraps the first admin with no token on an empty database.
router.post('/register', optionalAuth, registerStaff);
router.get('/staff', protect, restrictTo('admin'), getAllStaff);
router.patch('/staff/:id/toggle-active', protect, restrictTo('admin'), toggleStaffActive);
router.delete('/staff/:id', protect, restrictTo('admin'), deleteStaff);

module.exports = router;
