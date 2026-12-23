const mongoose = require('mongoose');

// A table booking taken by phone or at the counter.
const reservationSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    name: { type: String, required: true, trim: true, maxlength: [60, 'Name is too long (60 letters max)'] },
    phone: { type: String, trim: true, maxlength: [20, 'Phone is too long'], default: '' },
    people: { type: Number, required: true, min: 1, max: 100 },
    at: { type: Date, required: true },
    table: { type: mongoose.Schema.Types.ObjectId, ref: 'Table', default: null },
    note: { type: String, trim: true, maxlength: [200, 'Note is too long (200 letters max)'], default: '' },
    // requested = sent by a customer online, waiting for staff to confirm.
    status: { type: String, enum: ['requested', 'booked', 'seated', 'cancelled', 'noshow'], default: 'booked' },
    source: { type: String, enum: ['staff', 'online'], default: 'staff' },
    by: { type: String, default: '' },
    // Secret in the customer's private link. Never sent to staff screens.
    code: { type: String, select: false },
  },
  { timestamps: true }
);

reservationSchema.index({ restaurant: 1, at: 1 });
reservationSchema.index({ code: 1 }, { sparse: true });

module.exports = mongoose.model('Reservation', reservationSchema);
