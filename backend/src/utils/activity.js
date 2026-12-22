const ActivityLog = require('../models/ActivityLog');

// Writes one line to the staff action log. Never fails the action itself.
async function logAction(req, action, details = '') {
  if (!req.restaurantId) return; // super admin acting outside a restaurant
  try {
    await ActivityLog.create({
      restaurant: req.restaurantId,
      user: req.user?._id,
      name: req.user?.name || '',
      role: req.user?.role || '',
      action,
      details: String(details).slice(0, 500),
    });
  } catch (err) {
    console.error('activity log failed:', err.message);
  }
}

module.exports = { logAction };
