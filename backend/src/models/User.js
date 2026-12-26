const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Roles a restaurant's own logins can have. What each may do lives in the routes.
const STAFF_ROLES = ['admin', 'chef', 'waiter', 'cashier'];

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, minlength: [8, 'Password must be at least 8 characters'], select: false },
  // superadmin = the platform owner: belongs to no restaurant and manages all of them.
  role: { type: String, enum: ['superadmin', ...STAFF_ROLES], required: true },
  restaurant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Restaurant',
    index: true,
    required() {
      return this.role !== 'superadmin';
    },
  },
  // An admin who owns several restaurants: all of them, this one included. Empty = just the one above.
  // Only the super admin can set it. Which one is open now is in the login token (userFromToken).
  outlets: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant' }],
  active: { type: Boolean, default: true },
  payPin: { type: String, select: false }, // hash of the payment PIN (utils/payPin.js). Empty = none is asked
  salary: { type: Number, min: 0, max: 1e7, select: false }, // ₹ per month, seen by the admin only (utils/salary.js)
  // Forgot password: hash of the emailed one-time link, and when it stops working.
  resetHash: { type: String, select: false },
  resetUntil: { type: Date },
  signedOut: { type: [String], select: false, default: undefined }, // sign-ins that were ended with Sign out (sid in utils/token.js), the last 200
  // Set on every password change; tokens issued before it stop working (logs out everywhere).
  passwordChangedAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  if (!this.isNew) this.passwordChangedAt = new Date();
});

userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
module.exports.STAFF_ROLES = STAFF_ROLES;
