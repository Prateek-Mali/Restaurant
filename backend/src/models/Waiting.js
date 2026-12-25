const mongoose = require('mongoose');

// A group waiting for a table at busy hours. Names and numbers delete themselves after 2 days.
const waitingSchema = new mongoose.Schema({
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 60 },
  phone: { type: String, default: '' },
  people: { type: Number, required: true, min: 1, max: 100 },
  status: { type: String, enum: ['waiting', 'called', 'seated', 'left'], default: 'waiting' },
  calledAt: { type: Date, default: undefined },
  createdAt: { type: Date, default: Date.now, expires: 2 * 24 * 3600 },
});

module.exports = mongoose.model('Waiting', waitingSchema);
