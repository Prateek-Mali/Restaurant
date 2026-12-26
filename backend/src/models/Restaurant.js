const mongoose = require('mongoose');

// One customer of the platform. Every table, menu item, order, payment and staff
// account belongs to exactly one restaurant, and the super admin controls this
// record: suspending it or letting paidUntil lapse shuts the whole restaurant off.
const restaurantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    ownerName: { type: String, trim: true },
    ownerPhone: { type: String, trim: true },
    ownerEmail: { type: String, trim: true, lowercase: true },
    city: { type: String, trim: true },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    // null = no expiry. Access stops automatically the day after this date.
    paidUntil: { type: Date, default: null },
    plan: { type: String, trim: true, default: '' }, // name of the last plan, set by Renew
    // Admin or waiter can pause customer QR ordering (e.g. in a rush). Staff can still order.
    qrOrdering: { type: Boolean, default: true },
    // Customers check their mobile number with a code (OTP) before the first order. See controllers/otpController.js.
    askOtp: { type: Boolean, default: undefined },
    // Colour set for all screens of this restaurant; the admin can switch back any time.
    theme: { type: String, enum: ['new', 'classic', 'chilli'], default: 'new' },
    // Admin turns on order-and-collect on the public menu page. Needs a UPI ID. See controllers/collectController.js.
    collectOrders: { type: Boolean, default: undefined },
    // Staff press Start work and End work, the admin sees the hours. Not set = off.
    attendance: { type: Boolean, default: undefined },
    // Yesterday's report by email every morning (utils/weeklyReport.js), and the day sent last. Not set = off.
    dailyEmail: { type: Boolean, default: undefined },
    dailySent: { type: String, default: undefined },
    // The last email about the plan ending (utils/planMail.js): its end date and which reminder.
    planMailed: { type: String, default: undefined },
    // Last week's profit or loss by email every Sunday (utils/weeklyReport.js), and the last day of the week sent last. Not set = off.
    weeklyEmail: { type: Boolean, default: undefined },
    weeklySent: { type: String, default: undefined },
    // What goes in that email and its Excel file (PARTS in utils/weeklyReport.js). Not set = everything.
    reportParts: { type: [String], default: undefined },
    // Reports sent by hand in the last minutes, so one press never sends two (onePress in controllers/reportController.js).
    sentNow: { type: [{ _id: false, key: String, at: Date }], default: undefined, select: false },
    // ₹ a month, spread over the days (utils/costs.js). Not set = not told yet, 0 = has no such cost.
    fixedCosts: { rent: { type: Number, min: 0, max: 1e7 }, electricity: { type: Number, min: 0, max: 1e7 }, other: { type: Number, min: 0, max: 1e7 } },
    // Last month's raw data for the CA by email, on the 1st (utils/caReport.js), and the month sent last ('2026-12'). Not set = off.
    monthlyEmail: { type: Boolean, default: undefined },
    monthlySent: { type: String, default: undefined },
    // Admin turns on the public "Book a table" page (/book/<restaurant id>).
    onlineBooking: { type: Boolean, default: false },
    // Location check: customer QR orders are taken only within geoRadius metres of this spot.
    // Not set = no check (works as before). Staff are never checked.
    geoLat: { type: Number, default: null, min: -90, max: 90 },
    geoLng: { type: Number, default: null, min: -180, max: 180 },
    geoRadius: { type: Number, default: 100, min: 30, max: 1000 },
    geoOff: { type: Boolean, default: undefined }, // switched off by the admin; the spot stays saved for later
    // Parts of the room drawn on the floor plan. Not set = shown.
    floorPlan: { wash: Boolean, counter: Boolean, kitchen: Boolean },
    // Shown on the public website. Hours are India time, e.g. 11:00 to 23:00; a closing time
    // before the opening time means after midnight. Not set = not shown, and any booking time is fine.
    phone: { type: String, trim: true, default: null, match: [/^\+?[\d\s-]{8,16}$/, 'Public phone looks wrong (8 to 16 digits)'] },
    openAt: { type: String, default: null, match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Opening time looks wrong'] },
    closeAt: { type: String, default: null, match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Closing time looks wrong'] },
    // Open past midnight: until this hour (India time) sales still count on the day before. See utils/businessDay.js.
    dayEndsAt: { type: Number, default: 0, min: 0, max: 6 },
    // Lower prices at set times (utils/happyHour.js). days: 0 = Sunday. groups: 'section/group', empty = the whole menu.
    happyHour: { on: Boolean, percent: Number, from: String, to: String, days: [Number], groups: [String] },
    // Loyalty: `amount` rupees off on every `every`-th visit. Not set = off. See controllers/customerController.js.
    reward: { every: Number, amount: Number },
    // Printed on the customer's bill. GSTIN set = bill shows the GST breakup.
    address: { type: String, trim: true, default: null },
    gstin: { type: String, trim: true, uppercase: true, default: null, match: [/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'GSTIN looks wrong (15 characters, e.g. 08ABCDE1234F1Z5)'] },
    // GST inside the menu prices, in percent; used only with a GSTIN (rateOf in utils/bills.js). 0 = composition scheme: no GST on the bill. Not set = 5.
    gstPercent: { type: Number, default: undefined, enum: { values: [0, 5, 18, null], message: 'GST can be 0, 5 or 18 percent' } },
    // A discount above this many percent needs a reason and an admin's PIN (utils/payPin.js). Not set = 50.
    discountLimit: { type: Number, default: undefined, min: [0, 'Discount limit can be 0 to 100'], max: [100, 'Discount limit can be 0 to 100'] },
    // 'yes' = a chef may take payments and give discounts too (billsAllowed in middleware/authMiddleware.js). Not set = no.
    chefBills: { type: String, default: undefined, enum: { values: ['yes', null], message: 'Payments by the chef can be yes or no' } },
    fssai: { type: String, trim: true, default: null, match: [/^\d{14}$/, 'FSSAI number must be 14 digits'] },
    // Restaurant's UPI ID (e.g. tmc@okaxis). Shows a UPI QR code on the bill.
    upiId: { type: String, trim: true, default: null, match: [/^[\w.-]{2,}@[a-zA-Z]{2,}$/, 'UPI ID looks wrong (example: name@okaxis)'] },
    // 'business' = the ID is from a business account, so customers also get a button that opens their UPI app. Not set = personal (see utils/upi.js).
    upiKind: { type: String, default: undefined, enum: { values: ['business', null], message: 'UPI ID type can be personal or business' } },
    // Link to the restaurant's logo image, shown on top of the bill.
    logoUrl: { type: String, trim: true, default: null, match: [/^(https?:\/\/\S+|\/api\/photos\/[0-9a-f]{24})$/, 'Logo must be a web link (https://…)'] },
    // Menu categories of this restaurant's own, and new names for the built-in ones (same section + key).
    categories: [{ _id: false, section: { type: String, required: true }, key: { type: String, required: true }, label: { type: String, required: true, trim: true, maxlength: 40 } }],
    // Last bill number given out. Each settled bill takes the next one (1, 2, 3…).
    billSeq: { type: Number, default: 0 },
    billSeal: { type: String, default: undefined }, // the seal of that bill (utils/bills.js)
    // How many bills the super admin downloaded (see utils/billsCsv.js). Deleting the restaurant needs all of them.
    billsSaved: { type: Number, default: undefined },
    // Pickup tokens: 1, 2, 3… starting again each day (India date).
    tokenDay: { type: String, default: '' },
    tokenSeq: { type: Number, default: 0 },
    // Order numbers for the kitchen, the same way.
    orderNoDay: { type: String, default: undefined },
    orderNoSeq: { type: Number, default: undefined },
  },
  { timestamps: true }
);

// Why a restaurant can't be used right now, or null if it can.
restaurantSchema.methods.blockReason = function blockReason(now = new Date()) {
  if (this.status === 'suspended') return 'suspended';
  if (this.paidUntil && endOfDay(this.paidUntil) < now) return 'expired';
  return null;
};

function endOfDay(date) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

module.exports = mongoose.model('Restaurant', restaurantSchema);
