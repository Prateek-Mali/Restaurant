const mongoose = require('mongoose');

// Dish photos and logos. The browser makes them small first (about 100 KB), so they fit in the database.
// ponytail: about 4,000 photos fit in the free 512 MB; move them to file storage when that gets close.
const photoSchema = new mongoose.Schema({
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
  type: { type: String, required: true },
  data: { type: Buffer, required: true },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Photo', photoSchema);
