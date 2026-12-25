const mongoose = require('mongoose');

// One stretch of work of one staff login: Start work → End work.
const shiftSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, default: '' }, // still readable after the login is removed
    inAt: { type: Date, required: true },
    outAt: { type: Date, default: null },
    // How far from the restaurant's spot the button was pressed, in metres. Only shown to the admin, never blocks: a counter PC has no GPS.
    inAway: { type: Number, default: undefined },
    outAway: { type: Number, default: undefined },
    fixedBy: { type: String, default: undefined }, // the admin who typed or changed the times
  },
  { timestamps: true }
);
shiftSchema.index({ restaurant: 1, inAt: -1 });
shiftSchema.index({ user: 1, inAt: -1 });

module.exports = mongoose.model('Shift', shiftSchema);
