const express = require('express');
const {
  login,
  logout,
  openOutlet,
  registerStaff,
  getMe,
  updateMe,
  getAllStaff,
  setStaffPin,
  setStaffSalary,
  toggleStaffActive,
  deleteStaff,
  forgotPassword,
  resetPassword,
  verifyEmail,
  askVerify,
} = require('../controllers/authController');
const { protect, restrictTo, optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/login', login);
router.post('/logout', protect, logout);
router.post('/forgot', forgotPassword);
router.post('/reset', resetPassword);
router.post('/verify', verifyEmail);
router.post('/verify-email', protect, askVerify);
router.get('/me', protect, getMe);
router.post('/outlet', protect, restrictTo('admin'), openOutlet);
router.patch('/me', protect, updateMe);

// Auth handled inside the controller: requires an admin token normally, but
// bootstraps the first admin with no token on an empty database.
router.post('/register', optionalAuth, registerStaff);
router.get('/staff', protect, restrictTo('admin'), getAllStaff);
router.patch('/staff/:id/toggle-active', protect, restrictTo('admin'), toggleStaffActive);
router.patch('/staff/:id/pin', protect, restrictTo('admin'), setStaffPin);
router.patch('/staff/:id/salary', protect, restrictTo('admin'), setStaffSalary);
router.delete('/staff/:id', protect, restrictTo('admin'), deleteStaff);

module.exports = router;
