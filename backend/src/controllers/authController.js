const { logAction } = require('../utils/activity');
const { pinOk, DISCOUNT_LIMIT, pinProblem, hashPin } = require('../utils/payPin');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { signToken } = require('../utils/token');
const { sendMail } = require('../utils/dailySummary');
const User = require('../models/User');
const Restaurant = require('../models/Restaurant');
const Settings = require('../models/Settings');
const CollectOrder = require('../models/CollectOrder');
const { takesCollect } = CollectOrder;
const { accessBlock } = require('../middleware/authMiddleware');
const { fail } = require('../utils/fail');
const { visitorIp } = require('../utils/visitorIp');
const { recheckStaff } = require('../config/socket');

// POST /api/auth/login — chef/admin only
// Stops password guessing: 5 wrong tries on one email, or 20 from one internet address
// (staff of one restaurant share the Wi-Fi), lock it for 15 minutes.
// ponytail: kept in memory, so a server restart clears it; move to the database if that matters.
const LOCK_MS = 15 * 60 * 1000;
const loginFails = new Map(); // 'e:<email>' or 'ip:<address>' → times of wrong tries
const NOBODY = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10); // checked for an unknown email, so it takes as long as a real one
const MOST_CHECKS = 10; // passwords checked at the same moment: each needs much computer time, and orders must go on
let checking = 0;
const recentFails = (key) => (loginFails.get(key) || []).filter((t) => Date.now() - t < LOCK_MS);

async function login(req, res) {
  const { email, password } = req.body;

  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) return fail(res, 400, 'Email and password are required');

  const keys = [['e:' + email.trim().toLowerCase(), 5], ['ip:' + visitorIp(req), 20]];
  const locked = keys.find(([k, max]) => recentFails(k).length >= max);
  if (locked) {
    const mins = Math.ceil((recentFails(locked[0])[0] + LOCK_MS - Date.now()) / 60000);
    return res.status(429).json({ success: false, code: 'TOO_MANY_LOGINS', message: `Too many wrong passwords. Please wait ${mins} minute${mins === 1 ? '' : 's'} and try again, or use Forgot password.` });
  }

  if (checking >= MOST_CHECKS) return fail(res, 503, 'Many people are signing in right now. Please try again in a few seconds.');
  // Counted before the password is checked, or many guesses sent at the same moment would all pass the limit.
  const now = Date.now();
  if (loginFails.size > 10000) for (const k of loginFails.keys()) if (!recentFails(k).length) loginFails.delete(k); // keep memory small under a flood
  keys.forEach(([k]) => loginFails.set(k, [...recentFails(k), now]));

  let user;
  let right;
  checking += 1;
  try {
    user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
    right = await bcrypt.compare(password, user?.password || NOBODY);
  } finally {
    checking -= 1;
  }
  if (!user || !right) {
    // Written once per lock, so the owner sees that someone is guessing.
    if (user && recentFails(keys[0][0]).length === keys[0][1]) await logAction({ restaurantId: user.restaurant, user: { name: user.name, role: user.role } }, 'blocked.login', `Login of ${user.name} locked for 15 minutes after ${keys[0][1]} wrong passwords`);
    return fail(res, 401, 'Wrong email or password. Check both and try again.');
  }
  loginFails.delete(keys[0][0]); // right password: this email starts fresh
  const others = recentFails(keys[1][0]);
  others.splice(others.indexOf(now), 1);
  loginFails.set(keys[1][0], others);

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

// POST /api/auth/logout — ends this sign-in on the server too: a copy of its token stops working, and its live screens.
async function logout(req, res) {
  await User.updateOne({ _id: req.user._id }, { $push: { signedOut: { $each: [req.user.$locals.session.sid], $slice: -200 } } });
  await recheckStaff(req.user._id);
  res.removeHeader('X-New-Token');
  res.json({ success: true });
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
  if (!email) return fail(res, 400, 'Enter your email');
  // Only with Brevo, on purpose: MAIL_SCRIPT_URL alone must not turn this on, as TMC's login emails may not be the owner's real inboxes.
  if (!process.env.BREVO_API_KEY || !process.env.MAIL_FROM) {
    return fail(res, 503, 'Password reset by email is not set up yet. Ask your restaurant admin or the super admin to change it for you.');
  }
  const now = Date.now();
  const mine = (resetAsks.get(visitorIp(req)) || []).filter((t) => now - t < 3600 * 1000);
  if (mine.length >= 5) return fail(res, 429, 'Too many tries. Please wait an hour and try again.');
  resetAsks.set(visitorIp(req), [...mine, now]);

  const done = { success: true, message: 'If this email has an account, a reset link is on its way. Check your inbox and spam folder.' };
  res.json(done); // before looking, so the time it takes says nothing either
  const user = await User.findOne({ email, active: true });
  if (!user || user.resetUntil > now + 25 * 60 * 1000) return; // one email in 5 minutes, or anyone could flood this inbox

  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne({ _id: user._id }, { resetHash: sha256(token), resetUntil: new Date(now + 30 * 60 * 1000) });
  const link = `${(process.env.FRONTEND_URL || '').replace(/\/$/, '')}/reset-password?token=${token}`;
  const sent = await sendMail(
    [user.email],
    'Reset your password',
    `<p>Hi ${esc(user.name)},</p><p>Someone asked to reset the password for this login. Click below to set a new one. The link works once, for 30 minutes.</p><p><a href="${link}" style="background:#DE5B33;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Set a new password</a></p><p>If it wasn't you, ignore this email. Your password stays the same.</p>`
  ).catch((e) => ({ sent: false, reason: e.message }));
  if (!sent.sent) console.error('Reset email failed:', sent.reason);
}

// POST /api/auth/reset { token, password }
async function resetPassword(req, res) {
  const { token, password } = req.body || {};
  if (typeof token !== 'string' || typeof password !== 'string') return fail(res, 400, 'Bad request');
  if (password.length < 8) return fail(res, 400, 'New password must be at least 8 characters');
  const user = await User.findOne({ resetHash: sha256(token), resetUntil: { $gt: new Date() } }).select('+password');
  if (!user) return fail(res, 400, 'This reset link is wrong, used, or expired. Ask for a new one.');
  user.password = password;
  user.resetHash = undefined;
  user.resetUntil = undefined;
  await user.save();
  await recheckStaff(user._id);
  res.json({ success: true, message: 'Password changed. You can sign in now.' });
}

// What the frontend gets to know about the signed-in account, including which
// restaurant it belongs to so screens can show the right name.
async function publicUser(user) {
  let restaurant = null;
  if (user.restaurant) {
    const r = await Restaurant.findById(user.restaurant).select('name theme dayEndsAt collectOrders upiId openAt closeAt discountLimit chefBills');
    // collect: show the Collect page to staff. Also when it was turned off while a customer's order is still open.
    const collect = r && (takesCollect(r) || Boolean(await CollectOrder.exists({ restaurant: r._id, status: { $in: ['sent', 'confirmed', 'cooking', 'ready'] } })));
    const s = await Settings.findById('platform').select('supportPhone supportEmail').lean();
    const help = s?.supportPhone || s?.supportEmail || ''; // the Help button of staff and admin screens
    if (r) restaurant = { id: r._id, name: r.name, theme: r.theme || 'new', dayEndsAt: r.dayEndsAt || 0, collect, help, openAt: r.openAt || '', closeAt: r.closeAt || '', discountLimit: r.discountLimit ?? DISCOUNT_LIMIT, chefBills: r.chefBills === 'yes' };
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
  const { name, email, password, role } = req.body || {};
  const salary = req.body?.salary === undefined ? undefined : salaryOf(req.body.salary);

  const userCount = await User.countDocuments();
  const isBootstrap = userCount === 0;

  if (!isBootstrap) {
    if (!req.user) return fail(res, 401, 'Not authorized, no token provided');
    if (req.user.role !== 'admin') return fail(res, 403, 'Forbidden: insufficient permissions');
  }

  if (!name || !email || !password || (!isBootstrap && !role)) return fail(res, 400, 'Fill in the name, email, password and role');
  if (typeof email !== 'string') return fail(res, 400, 'Enter a valid email');

  if (typeof salary === 'string') return fail(res, 400, salary);

  const finalRole = isBootstrap ? 'superadmin' : role;
  if (!isBootstrap && !User.STAFF_ROLES.includes(finalRole)) return fail(res, 400, 'role must be one of: ' + User.STAFF_ROLES.join(', '));

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) return fail(res, 409, 'This email already has a login. Use another email.');

  // A new login has no PIN, so making one at someone's open screen must not be the way around it.
  if (!isBootstrap && !(await pinOk(req, res))) return undefined;
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    password,
    role: finalRole,
    salary,
    restaurant: isBootstrap ? undefined : req.restaurantId,
  });
  await logAction(req, 'staff.add', `${user.name} (${user.role}), ${user.email}`);

  res.status(201).json({
    success: true,
    bootstrap: isBootstrap,
    user: { id: user._id, name: user.name, email: user.email, role: user.role },
  });
}

// POST /api/auth/outlet { id } — an owner opens another of their outlets: a new token for that one.
async function openOutlet(req, res) {
  const id = String(req.body?.id);
  if (!req.user.outlets.some((o) => String(o) === id)) return fail(res, 403, 'This outlet is not linked to your login');
  req.user.restaurant = id;
  const block = await accessBlock(req.user);
  // No code here: the website signs out on RESTAURANT_UNAVAILABLE, but the outlet they are in still works.
  if (block) return fail(res, 409, block.message);
  res.json({ success: true, token: signToken(req.user, req.user.$locals.session), user: await publicUser(req.user) });
}

// GET /api/auth/me
async function getMe(req, res) {
  res.json({ success: true, user: await publicUser(req.user) });
}

// PATCH /api/auth/me — change your own email and/or password. Needs the current
// password, so a stolen session alone can't take over the account.
async function updateMe(req, res) {
  const { currentPassword, email, newPassword } = req.body || {};
  const user = await User.findById(req.user._id).select('+password');

  // Five tries, then 15 minutes of waiting: someone at an unlocked screen must not guess on. Counted before the check, like at login.
  const key = `me:${user._id}`;
  if (recentFails(key).length >= 5) return fail(res, 429, 'Too many wrong passwords. Try again in 15 minutes.');
  loginFails.set(key, [...recentFails(key), Date.now()]);
  if (typeof currentPassword !== 'string' || !(await user.comparePassword(currentPassword))) return fail(res, 401, 'Current password is wrong');
  loginFails.delete(key);
  if (newPassword !== undefined && newPassword !== '') {
    if (typeof newPassword !== 'string' || newPassword.length < 8) return fail(res, 400, 'New password must be at least 8 characters');
    user.password = newPassword;
  }
  if (email !== undefined && typeof email !== 'string') return fail(res, 400, 'Enter a valid email');
  if (email && email.toLowerCase() !== user.email) {
    if (await User.exists({ email: email.toLowerCase() })) return fail(res, 409, 'Another account already uses this email');
    user.email = email.toLowerCase();
  }

  const what = [user.isModified('password') && 'password', user.isModified('email') && 'login email'].filter(Boolean);
  await user.save();
  if (what.length) await logAction(req, 'account', `Changed own ${what.join(' and ')}`);
  user.restaurant = req.restaurantId; // the outlet that is open now (after the save, so it is not stored)
  // A new password ends every older login, also this one, so it gets a new token.
  res.json({ success: true, token: signToken(user, what.includes('password') ? undefined : req.user.$locals.session), user: await publicUser(user) });
  if (what.includes('password')) recheckStaff(user._id).catch((err) => console.error(err)); // after the reply, so this screen has its new token first
}

// PATCH /api/auth/staff/:id/pin { pin, password } — admin-only: sets a payment PIN, or removes it when empty.
// Asks for the admin's own password, or an open admin screen would be enough to change it.
async function setStaffPin(req, res) {
  const { pin, password } = req.body || {};
  const me = await User.findById(req.user._id).select('+password');
  const key = `me:${me._id}`; // the same five tries as updateMe
  if (recentFails(key).length >= 5) return fail(res, 429, 'Too many wrong passwords. Try again in 15 minutes.');
  loginFails.set(key, [...recentFails(key), Date.now()]);
  if (typeof password !== 'string' || !(await me.comparePassword(password))) return fail(res, 401, 'Your password is wrong');
  loginFails.delete(key);
  const problem = pin === '' ? null : pinProblem(pin);
  if (problem) return fail(res, 400, problem);
  const change = pin ? { $set: { payPin: await hashPin(pin) } } : { $unset: { payPin: 1 } };
  const user = await User.findOneAndUpdate({ _id: String(req.params.id), restaurant: req.restaurantId }, change, { returnDocument: 'after' });
  if (!user) return fail(res, 404, 'Staff member not found');
  await logAction(req, 'staff.pin', `Payment PIN of ${user.name} ${pin ? 'set' : 'removed'}`);
  res.json({ success: true, hasPin: Boolean(pin) });
}

// ₹ per month, or the reason it is refused. Empty or 0 = no salary.
const salaryOf = (v) => (typeof v === 'number' && v >= 0 && v <= 1e7 ? Math.round(v) : 'Enter the salary for one month, 0 or more');

// PATCH /api/auth/staff/:id/salary { salary } — admin-only: ₹ per month, taken off the profit day by day.
async function setStaffSalary(req, res) {
  const salary = salaryOf(req.body?.salary);
  if (typeof salary === 'string') return fail(res, 400, salary);
  const before = await User.findOneAndUpdate({ _id: String(req.params.id), restaurant: req.restaurantId }, { salary }).select('+salary');
  if (!before) return fail(res, 404, 'Staff member not found');
  await logAction(req, 'staff.salary', `Salary of ${before.name}: ₹${before.salary || 0} → ₹${salary} a month`);
  res.json({ success: true, salary });
}

// GET /api/auth/staff — admin-only
async function getAllStaff(req, res) {
  const all = await User.find({ restaurant: req.restaurantId }).select('+payPin +salary').sort({ createdAt: 1 }).lean();
  const staff = all.map(({ payPin, ...u }) => ({ ...u, hasPin: Boolean(payPin) }));
  res.json({ success: true, staff });
}

// PATCH /api/auth/staff/:id/toggle-active — admin-only
async function toggleStaffActive(req, res) {
  if (req.params.id === String(req.user._id)) return fail(res, 400, 'You cannot turn off your own login');
  const user = await User.findOne({ _id: req.params.id, restaurant: req.restaurantId });
  if (!user) return fail(res, 404, 'Staff member not found');

  user.active = !user.active;
  await user.save();
  await recheckStaff(user._id);
  await logAction(req, 'staff.switch', `${user.name} (${user.role}): login turned ${user.active ? 'ON' : 'OFF'}`);

  res.json({
    success: true,
    user: { id: user._id, name: user.name, email: user.email, role: user.role, active: user.active },
  });
}

// DELETE /api/auth/staff/:id — admin-only
async function deleteStaff(req, res) {
  if (req.params.id === String(req.user._id)) return fail(res, 400, 'You cannot remove your own account');

  const user = await User.findOneAndDelete({ _id: req.params.id, restaurant: req.restaurantId });
  if (!user) return fail(res, 404, 'Staff member not found');
  await recheckStaff(user._id);
  await logAction(req, 'staff.remove', `${user.name} (${user.role}), ${user.email}`);

  res.json({ success: true, message: 'Staff member removed' });
}

module.exports = { openOutlet, forgotPassword, resetPassword, login, logout, registerStaff, getMe, updateMe, getAllStaff, setStaffPin, setStaffSalary, toggleStaffActive, deleteStaff };
