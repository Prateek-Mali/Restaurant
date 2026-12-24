const mongoose = require('mongoose');

// One closed day: a copy of its figures as they were when the admin closed it. A bill that arrives
// later never changes this copy; it is shown next to it as added after closing.
const id = mongoose.Schema.Types.ObjectId;
const dayCloseSchema = new mongoose.Schema(
  {
    restaurant: { type: id, ref: 'Restaurant', required: true },
    day: { type: String, required: true }, // YYYY-MM-DD, India
    closed: { type: Boolean, required: true }, // false = opened again
    start: Date, // the day's real times, so a new "day ends at" does not move a closed day
    end: Date,
    figures: mongoose.Schema.Types.Mixed, // closeController.figuresOf
    cash: { opening: Number, paidOut: Number, counted: Number, note: String },
    paidBills: [id], // the bills in the figures
    cancelledBills: [id],
    closedAt: Date,
    closedBy: String,
    history: [mongoose.Schema.Types.Mixed], // earlier closings, each with who opened it again and why
  },
  { timestamps: true }
);

dayCloseSchema.index({ restaurant: 1, day: 1 }, { unique: true });

module.exports = mongoose.model('DayClose', dayCloseSchema);
