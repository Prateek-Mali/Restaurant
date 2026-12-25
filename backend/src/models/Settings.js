const mongoose = require('mongoose');

// Platform-wide settings of the super admin. There is only one document, made the first time it is read.
const settingsSchema = new mongoose.Schema({
  _id: { type: String, default: 'platform' },
  supportPhone: { type: String, trim: true, maxlength: 20, default: '' },
  supportEmail: { type: String, trim: true, lowercase: true, maxlength: 100, default: '' },
  trialDays: { type: Number, min: [0, 'Free trial can be 0 to 365 days'], max: [365, 'Free trial can be 0 to 365 days'], default: 14 }, // fills "Paid until" of a new restaurant
  remindDays: { type: Number, min: [0, 'Reminder can be 0 to 60 days before'], max: [60, 'Reminder can be 0 to 60 days before'], default: 7 }, // owner sees a notice this many days before the end
  // Demo of the mobile number check without SMS: only this number works, always with this code. See controllers/otpController.js.
  otpTestPhone: { type: String, trim: true, default: '', match: [/^([6-9]\d{9})?$/, 'Test number must be a 10-digit mobile number'] },
  otpTestCode: { type: String, trim: true, default: '', match: [/^(\d{6})?$/, 'Test code must be 6 digits'] },
  plans: {
    type: [
      {
        name: { type: String, required: [true, 'Every plan needs a name'], trim: true, maxlength: 40 },
        months: { type: Number, required: [true, 'Every plan needs its months'], min: [1, 'A plan is 1 to 60 months'], max: [60, 'A plan is 1 to 60 months'], validate: { validator: Number.isInteger, message: 'Months must be a whole number' } },
        price: { type: Number, min: [0, 'Price cannot be below 0'], default: 0 },
      },
    ],
    default: [
      { name: 'Monthly', months: 1 },
      { name: 'Quarterly', months: 3 },
      { name: 'Yearly', months: 12 },
    ],
    validate: { validator: (l) => l.length <= 20, message: 'Up to 20 plans' },
  },
});

settingsSchema.statics.load = function load() {
  return this.findByIdAndUpdate('platform', {}, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
};

module.exports = mongoose.model('Settings', settingsSchema);
