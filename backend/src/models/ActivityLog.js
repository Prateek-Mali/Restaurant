const mongoose = require('mongoose');

// Staff action log: who did what (cancel, discount, price change, stock count…), for the owner.
const activityLogSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, default: '' },
    role: { type: String, default: '' },
    action: { type: String, required: true }, // short tag, e.g. 'order.cancel'
    details: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

activityLogSchema.index({ restaurant: 1, createdAt: -1 });
// Kept for 8 years, then removed by MongoDB itself.
const KEEP = 8 * 365.25 * 24 * 3600;
activityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: KEEP });

const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);

// A database made when it was 1 year keeps that until told otherwise: creating the index again does not change it.
ActivityLog.keepLonger = () =>
  mongoose.connection.db.command({ collMod: ActivityLog.collection.name, index: { keyPattern: { createdAt: 1 }, expireAfterSeconds: KEEP } }).catch((err) => {
    if (!['NamespaceNotFound', 'IndexNotFound'].includes(err.codeName)) console.error('Activity log still expires early:', err.message); // not found: a new database, made with 8 years
  });

module.exports = ActivityLog;
