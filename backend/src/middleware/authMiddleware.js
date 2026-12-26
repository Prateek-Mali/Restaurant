const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Restaurant = require('../models/Restaurant');
const Settings = require('../models/Settings');
const { BLOCK_MESSAGES } = require('../utils/tenant');
const { sessionOf, renewed } = require('../utils/token');

// Verifies a Bearer token and returns its user, or null.
async function userFromToken(token) {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('+signedOut');
    const session = sessionOf(decoded);
    if (user?.signedOut?.includes(session.sid)) return null; // Sign out was tapped
    if (user?.passwordChangedAt && decoded.iat * 1000 < user.passwordChangedAt.getTime() - 1000) return null; // logged in before a reset
    // An owner of several outlets has one of them open. The link is checked every time, so
    // unlinking takes effect at once. No fallback to the first outlet: that could save to the wrong one.
    if (user && decoded.outlet && decoded.outlet !== String(user.restaurant)) {
      if (user.role !== 'admin' || !user.outlets.some((o) => String(o) === decoded.outlet)) return null;
      user.restaurant = decoded.outlet; // in memory only; never save this document
    }
    if (user) user.$locals.session = session;
    return user;
  } catch {
    return null;
  }
}

// Why this staff account can't be used right now, or null. Checked on every
// request, so suspending a restaurant or a staff member takes effect at once
// instead of waiting for their token to expire.
// ponytail: one Restaurant lookup per request; cache it if request volume ever matters.
async function accessBlock(user) {
  if (!user.active) return { status: 403, message: 'This account has been deactivated' };
  if (user.role === 'superadmin') return null;

  const restaurant = await Restaurant.findById(user.restaurant);
  const reason = restaurant ? restaurant.blockReason() : 'missing';
  if (reason) {
    const { supportPhone, supportEmail } = await Settings.load();
    const contact = [supportPhone, supportEmail].filter(Boolean).join(' or ');
    return { status: 403, message: BLOCK_MESSAGES[reason] + (contact ? ` Support: ${contact}` : ''), code: 'RESTAURANT_UNAVAILABLE' };
  }
  return null;
}

async function protect(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
  }

  const user = await userFromToken(authHeader.split(' ')[1]);
  if (!user) {
    return res.status(401).json({ success: false, code: 'SIGNED_OUT', message: 'Please sign in again.' });
  }

  const block = await accessBlock(user);
  if (block) {
    return res.status(block.status).json({ success: false, message: block.message, code: block.code });
  }

  req.user = user;
  // Every restaurant-scoped query filters on this. Undefined for the super admin,
  // who is kept out of restaurant routes by restrictTo().
  req.restaurantId = user.restaurant;
  const fresh = renewed(user, user.$locals.session);
  if (fresh) res.set('X-New-Token', fresh);
  next();
}

// A chef confirms no money unless the admin allows it (chefBills in My restaurant). After restrictTo, on every route that does.
async function billsAllowed(req, res, next) {
  if (req.user.role === 'chef' && (await Restaurant.findById(req.restaurantId).select('chefBills'))?.chefBills !== 'yes') {
    return res.status(403).json({ success: false, code: 'CHEF_NO_BILLS', message: 'A chef cannot take payments here. The admin can allow it in My restaurant.' });
  }
  next();
}

function restrictTo(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Forbidden: insufficient permissions' });
    }
    next();
  };
}

// Populates req.user when a valid token is present, but never rejects the
// request outright — lets a route decide its own authorization rules (used to
// let registerStaff bootstrap the very first account on an empty database).
async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const user = await userFromToken(authHeader.split(' ')[1]);
    if (user && !(await accessBlock(user))) {
      req.user = user;
      req.restaurantId = user.restaurant;
    }
  }
  next();
}

module.exports = { protect, restrictTo, billsAllowed, optionalAuth, userFromToken, accessBlock };
