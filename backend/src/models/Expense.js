const mongoose = require('mongoose');

// Money spent to run the restaurant: rent, salary, gas. Food bought is not here: Reports takes it from the recipes.
const KINDS = ['Rent', 'Salary', 'Electricity', 'Gas', 'Water', 'Internet and phone', 'Repairs', 'Cleaning', 'Packing', 'Advertising', 'Other'];

const expenseSchema = new mongoose.Schema(
  {
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    day: { type: String, required: true }, // YYYY-MM-DD, India time
    kind: { type: String, enum: KINDS, required: true },
    amount: { type: Number, required: true, min: 0.01, max: 1e7 },
    note: { type: String, trim: true, maxlength: 200, default: '' },
    by: String,
  },
  { timestamps: true }
);

expenseSchema.index({ restaurant: 1, day: -1 });

module.exports = mongoose.model('Expense', expenseSchema);
module.exports.KINDS = KINDS;
