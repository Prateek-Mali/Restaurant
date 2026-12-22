const { logAction } = require('../utils/activity');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Restaurant = require('../models/Restaurant');
const { accessBlock } = require('../middleware/authMiddleware');

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
}

// POST /api/auth/login — chef/admin only
async function login(req, res) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required' });
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  }

  const block = await accessBlock(user);
  if (block) {
    return res.status(block.status).json({ success: false, message: block.message, code: block.code });
  }

  const token = signToken(user);

  res.json({ success: true, token, user: await publicUser(user) });
}

// What the frontend gets to know about the signed-in account, including which
// restaurant it belongs to so screens can show the right name.
async function publicUser(user) {
  let restaurant = null;
  if (user.restaurant) {
    const r = await Restaurant.findById(user.restaurant).select('name');
    if (r) restaurant = { id: r._id, name: r.name };
  }
  return { id: user._id, name: user.name, email: user.email, role: user.role, restaurant };
}

// POST /api/auth/register — a restaurant admin adds chef or admin accounts to
// their own restaurant. Exception: on a brand-new database with zero users, this
// bootstraps the very first account as the platform's super admin with no auth
// required — there's nobody yet to grant permission, so this is the only way in.
// It locks itself out the moment any user exists. Restaurants and their first
// admin are then created from the super admin panel.
async function registerStaff(req, res) {
  const { name, email, password, role } = req.body;

  const userCount = await User.countDocuments();
  const isBootstrap = userCount === 0;

  if (!isBootstrap) {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
    }
    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: insufficient permissions' });
    }
  }

  if (!name || !email || !password || (!isBootstrap && !role)) {
    return res.status(400).json({ success: false, message: 'name, email, password and role are required' });
  }

  const finalRole = isBootstrap ? 'superadmin' : role;
  if (!isBootstrap && !User.STAFF_ROLES.includes(finalRole)) {
    return res.status(400).json({ success: false, message: 'role must be one of: ' + User.STAFF_ROLES.join(', ') });
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    return res.status(409).json({ success: false, message: 'A user with this email already exists' });
  }

  const user = await User.create({
    name,
    email: email.toLowerCase(),
    password,
    role: finalRole,
    restaurant: isBootstrap ? undefined : req.restaurantId,
  });

  res.status(201).json({
    success: true,
    bootstrap: isBootstrap,
    user: { id: user._id, name: user.name, email: user.email, role: user.role },
  });
}

// GET /api/auth/me
async function getMe(req, res) {
  res.json({ success: true, user: await publicUser(req.user) });
}

// PATCH /api/auth/me — change your own email and/or password. Needs the current
// password, so a stolen session alone can't take over the account.
async function updateMe(req, res) {
  const { currentPassword, email, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');

  if (!currentPassword || !(await user.comparePassword(currentPassword))) {
    return res.status(401).json({ success: false, message: 'Current password is wrong' });
  }
  if (newPassword !== undefined && newPassword !== '') {
    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
    }
    user.password = newPassword;
  }
  if (email && email.toLowerCase() !== user.email) {
    if (await User.exists({ email: email.toLowerCase() })) {
      return res.status(409).json({ success: false, message: 'Another account already uses this email' });
    }
    user.email = email.toLowerCase();
  }

  const what = [user.isModified('password') && 'password', user.isModified('email') && 'login email'].filter(Boolean);
  await user.save();
  if (what.length) await logAction(req, 'account', `Changed own ${what.join(' and ')}`);
  res.json({ success: true, user: await publicUser(user) });
}

// GET /api/auth/staff — admin-only
async function getAllStaff(req, res) {
  const staff = await User.find({ restaurant: req.restaurantId }).sort({ createdAt: 1 });
  res.json({ success: true, staff });
}

// PATCH /api/auth/staff/:id/toggle-active — admin-only
async function toggleStaffActive(req, res) {
  const user = await User.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!user) {
    return res.status(404).json({ success: false, message: 'Staff member not found' });
  }

  user.active = !user.active;
  await user.save();

  res.json({
    success: true,
    user: { id: user._id, name: user.name, email: user.email, role: user.role, active: user.active },
  });
}

// DELETE /api/auth/staff/:id — admin-only
async function deleteStaff(req, res) {
  if (req.params.id === String(req.user._id)) {
    return res.status(400).json({ success: false, message: 'You cannot remove your own account' });
  }

  const user = await User.findOneAndDelete({ _id: req.params.id, restaurant: req.restaurantId });
  if (!user) {
    return res.status(404).json({ success: false, message: 'Staff member not found' });
  }

  res.json({ success: true, message: 'Staff member removed' });
}

module.exports = { login, registerStaff, getMe, updateMe, getAllStaff, toggleStaffActive, deleteStaff };
