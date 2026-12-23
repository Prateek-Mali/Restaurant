const { logAction } = require('../utils/activity');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { sendMail } = require('../utils/dailySummary');
const User = require('../models/User');
const Restaurant = require('../models/Restaurant');
const { accessBlock } = require('../middleware/authMiddleware');

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role, ...(user.outlets?.length ? { outlet: String(user.restaurant) } : {}) }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });
}

// POST /api/auth/login — chef/admin only
// Stops password guessing: 5 wrong tries on one email, or 20 from one internet address
// (staff of one restaurant share the Wi-Fi), lock it for 15 minutes.
// ponytail: kept in memory, so a server restart clears it; move to the database if that matters.
const LOCK_MS = 15 * 60 * 1000;
const loginFails = new Map(); // 'e:<email>' or 'ip:<address>' → times of wrong tries
const recentFails = (key) => (loginFails.get(key) || []).filter((t) => Date.now() - t < LOCK_MS);

async function login(req, res) {
  const { email, password } = req.body;

  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required' });
  }

  const keys = [['e:' + email.trim().toLowerCase(), 5], ['ip:' + req.ip, 20]];
  const locked = keys.find(([k, max]) => recentFails(k).length >= max);
  if (locked) {
    const mins = Math.ceil((recentFails(locked[0])[0] + LOCK_MS - Date.now()) / 60000);
    return res.status(429).json({ success: false, code: 'TOO_MANY_LOGINS', message: `Too many wrong passwords. Please wait ${mins} minute${mins === 1 ? '' : 's'} and try again, or use Forgot password.` });
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    if (loginFails.size > 10000) loginFails.clear(); // keep memory small under a flood
    keys.forEach(([k]) => loginFails.set(k, [...recentFails(k), Date.now()]));
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  }
  loginFails.delete(keys[0][0]); // right password: this email starts fresh

  let block = await accessBlock(user);
  // One closed outlet must not lock the owner out of the others: open the first that works.
  if (block?.code === 'RESTAURANT_UNAVAILABLE' && user.role === 'admin') {
    for (const id of user.outlets) {
      user.restaurant = id;
      if (!(await accessBlock(user))) { block = null; break; }
    }
  }
  if (block) {
    return res.status(block.status).json({ success: false, message: block.message, code: block.code });
  }

  const token = signToken(user);
  const ua = req.get('user-agent') || '';
  const device = /iPad|Tablet|Android(?!.*Mobi)/i.test(ua) ? 'tablet' : /Mobi/i.test(ua) ? 'phone' : 'computer';
  await logAction({ restaurantId: user.restaurant, user }, 'login', `On a ${device}`);

  res.json({ success: true, token, user: await publicUser(user) });
}

// ---- Forgot password ----
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// ponytail: per-visitor limit kept in memory (resets on restart): 5 asks an hour.
const resetAsks = new Map();

// POST /api/auth/forgot { email } — emails a one-time link that works for 30 minutes.
// Same answer whether or not the email has an account, so nobody can test which emails exist.
async function forgotPassword(req, res) {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email) return res.status(400).json({ success: false, message: 'Enter your email' });
  if (!process.env.BREVO_API_KEY || !process.env.MAIL_FROM) {
    return res.status(503).json({ success: false, message: 'Password reset by email is not set up yet. Ask your restaurant admin or the super admin to change it for you.' });
  }
  const now = Date.now();
  const mine = (resetAsks.get(req.ip) || []).filter((t) => now - t < 3600 * 1000);
  if (mine.length >= 5) return res.status(429).json({ success: false, message: 'Too many tries. Please wait an hour and try again.' });
  resetAsks.set(req.ip, [...mine, now]);

  const done = { success: true, message: 'If this email has an account, a reset link is on its way. Check your inbox and spam folder.' };
  const user = await User.findOne({ email, active: true });
  if (!user) return res.json(done);

  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne({ _id: user._id }, { resetHash: sha256(token), resetUntil: new Date(now + 30 * 60 * 1000) });
  const link = `${(process.env.FRONTEND_URL || '').replace(/\/$/, '')}/reset-password?token=${token}`;
  const sent = await sendMail(
    [user.email],
    'Reset your password',
    `<p>Hi ${esc(user.name)},</p><p>Someone asked to reset the password for this login. Click below to set a new one. The link works once, for 30 minutes.</p><p><a href="${link}" style="background:#DE5B33;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Set a new password</a></p><p>If it wasn't you, ignore this email. Your password stays the same.</p>`
  ).catch((e) => ({ sent: false, reason: e.message }));
  if (!sent.sent) console.error('Reset email failed:', sent.reason);
  res.json(done);
}

// POST /api/auth/reset { token, password }
async function resetPassword(req, res) {
  const { token, password } = req.body || {};
  if (typeof token !== 'string' || typeof password !== 'string') return res.status(400).json({ success: false, message: 'Bad request' });
  if (password.length < 8) return res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
  const user = await User.findOne({ resetHash: sha256(token), resetUntil: { $gt: new Date() } }).select('+password');
  if (!user) return res.status(400).json({ success: false, message: 'This reset link is wrong, used, or expired. Ask for a new one.' });
  user.password = password;
  user.resetHash = undefined;
  user.resetUntil = undefined;
  user.passwordChangedAt = new Date();
  await user.save();
  res.json({ success: true, message: 'Password changed. You can sign in now.' });
}

// What the frontend gets to know about the signed-in account, including which
// restaurant it belongs to so screens can show the right name.
async function publicUser(user) {
  let restaurant = null;
  if (user.restaurant) {
    const r = await Restaurant.findById(user.restaurant).select('name theme');
    if (r) restaurant = { id: r._id, name: r.name, theme: r.theme || 'new' };
  }
  const outlets = user.role === 'admin' && user.outlets?.length > 1 ? user.outlets.map(String) : undefined;
  return { id: user._id, name: user.name, email: user.email, role: user.role, restaurant, outlets };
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

// POST /api/auth/outlet { id } — an owner opens another of their outlets: a new token for that one.
async function openOutlet(req, res) {
  const id = String(req.body?.id);
  if (!req.user.outlets.some((o) => String(o) === id)) return res.status(403).json({ success: false, message: 'This outlet is not linked to your login' });
  req.user.restaurant = id;
  const block = await accessBlock(req.user);
  // No code here: the website signs out on RESTAURANT_UNAVAILABLE, but the outlet they are in still works.
  if (block) return res.status(409).json({ success: false, message: block.message });
  res.json({ success: true, token: signToken(req.user), user: await publicUser(req.user) });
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
  user.restaurant = req.restaurantId; // the outlet that is open now (after the save, so it is not stored)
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

module.exports = { openOutlet, forgotPassword, resetPassword, login, registerStaff, getMe, updateMe, getAllStaff, toggleStaffActive, deleteStaff };
