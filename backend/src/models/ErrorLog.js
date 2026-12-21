const mongoose = require('mongoose');

// Server errors, saved so the super admin can see what broke and for which
// restaurant without reading host logs. Kept for 30 days.
const errorLogSchema = new mongoose.Schema({
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', default: null },
  source: { type: String, enum: ['api', 'process'], default: 'api' },
  method: { type: String },
  path: { type: String },
  statusCode: { type: Number },
  message: { type: String },
  stack: { type: String },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 },
});

errorLogSchema.index({ restaurant: 1, createdAt: -1 });

module.exports = mongoose.model('ErrorLog', errorLogSchema);
