const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const UdhaarCustomer = require('../models/UdhaarCustomer');
const UdhaarPayment = require('../models/UdhaarPayment');
const { logAction } = require('../utils/activity');
const { fail } = require('../utils/fail');
const { httpError } = require('../utils/tenant');
const { duesOf } = require('../utils/udhaar');

const shown = (c, { due, last } = {}) => ({ _id: c._id, name: c.name, phone: c.phone, oldDue: c.oldDue, due, last });

async function findCustomer(req, session = null) {
  const customer = mongoose.isValidObjectId(req.params.id) && (await UdhaarCustomer.findOne({ _id: String(req.params.id), restaurant: req.restaurantId }).session(session));
  if (!customer) throw httpError(404, 'Customer not found');
  return customer;
}

// The checked name and number, or the reason they are refused. id: the customer being changed.
async function customerFields(req, id) {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().replace(/\s+/g, ' ') : '';
  const phone = String(req.body?.phone ?? '').replace(/\D/g, '').replace(/^0+/, '').replace(/^91(?=\d{10}$)/, '');
  if (name.length < 2 || name.length > 60) return "Write the customer's name";
  if (phone && !/^\d{8,15}$/.test(phone)) return 'Enter a 10-digit mobile number, or leave it empty';
  const others = await UdhaarCustomer.find({ restaurant: req.restaurantId, removed: false, _id: { $ne: id } }).select('name phone').lean();
  const same = others.find((c) => (phone ? c.phone === phone : c.name.toLowerCase() === name.toLowerCase()));
  if (same) return phone ? `${same.name} already has this number` : `${same.name} is already in the list. For another person with this name, add a phone number.`;
  const fields = { name, phone };
  if (req.user.role === 'admin' && req.body.oldDue !== undefined) {
    const { oldDue } = req.body;
    if (typeof oldDue !== 'number' || !(oldDue >= 0 && oldDue <= 1e7)) return 'Enter the old udhaar, 0 or more';
    fields.oldDue = Math.round(oldDue * 100) / 100;
  }
  return fields;
}

// GET /api/udhaar — admin, cashier, chef: everyone in the book and what they owe, most first.
async function listCustomers(req, res) {
  const all = await UdhaarCustomer.find({ restaurant: req.restaurantId }).lean();
  const dues = await duesOf(req.restaurantId, all);
  const customers = all.filter((c) => !c.removed || dues[c._id].due).map((c) => shown(c, dues[c._id])).sort((a, b) => b.due - a.due || a.name.localeCompare(b.name));
  res.json({ success: true, customers });
}

// GET /api/udhaar/:id — admin, cashier: the customer's last bills and payments, newest first.
async function getCustomer(req, res) {
  const customer = await findCustomer(req);
  const its = { restaurant: req.restaurantId };
  const [bills, payments, dues] = await Promise.all([
    Bill.find({ ...its, 'udhaar.customer': customer._id }).select('billNo paidAt payable udhaar.amount cancelled.at').sort({ paidAt: -1 }).limit(100).lean(),
    UdhaarPayment.find({ ...its, customer: customer._id }).select('amount mode at by').sort({ at: -1 }).limit(100).lean(),
    duesOf(req.restaurantId, [customer]),
  ]);
  res.json({ success: true, customer: shown(customer, dues[customer._id]), bills, payments });
}

// POST /api/udhaar { name, phone, oldDue } — admin, cashier, chef. Only an admin can write an old udhaar.
async function addCustomer(req, res) {
  const fields = await customerFields(req);
  if (typeof fields === 'string') return fail(res, 400, fields);
  const customer = await UdhaarCustomer.create({ ...fields, restaurant: req.restaurantId });
  await logAction(req, 'udhaar.add', `${customer.name} added${customer.oldDue ? `, old udhaar ₹${customer.oldDue}` : ''}`);
  res.status(201).json({ success: true, customer: shown(customer, { due: customer.oldDue }) });
}

// PUT /api/udhaar/:id { name, phone, oldDue } — admin
async function changeCustomer(req, res) {
  const before = await findCustomer(req);
  const fields = await customerFields(req, before._id);
  if (typeof fields === 'string') return fail(res, 400, fields);
  await UdhaarCustomer.updateOne({ _id: before._id }, fields);
  const text = (c) => `${c.name}, old udhaar ₹${c.oldDue ?? before.oldDue}`;
  await logAction(req, 'udhaar.change', `${text(fields)} (before: ${text(before)})`);
  res.json({ success: true });
}

// DELETE /api/udhaar/:id — admin: only when nothing is owed. The old bills keep the name.
async function removeCustomer(req, res) {
  const customer = await findCustomer(req);
  const { due } = (await duesOf(req.restaurantId, [customer]))[customer._id];
  if (due) return fail(res, 409, due > 0 ? `${customer.name} still has to pay ₹${due}` : `You still have to give ${customer.name} ₹${-due}`);
  await UdhaarCustomer.updateOne({ _id: customer._id }, { removed: true });
  await logAction(req, 'udhaar.remove', `${customer.name} removed from the list`);
  res.json({ success: true });
}

// POST /api/udhaar/:id/payments { amount, mode, clientId } — admin, cashier: the customer pays all or a part.
async function takePayment(req, res) {
  const { mode, clientId } = req.body || {};
  const amount = Math.round(req.body?.amount * 100) / 100;
  if (typeof req.body?.amount !== 'number' || !(amount >= 0.01)) return fail(res, 400, 'Enter the amount, more than 0');
  if (!['cash', 'upi', 'card'].includes(mode)) return fail(res, 400, 'Pick how the customer paid: Cash, UPI or Card');
  if (typeof clientId !== 'string' || !/^[\w-]{8,64}$/.test(clientId)) return fail(res, 400, 'Bad payment');
  const its = { restaurant: req.restaurantId, clientId };
  let customer;
  let due;
  try {
    const saved = await mongoose.connection.transaction(async (session) => {
      customer = await findCustomer(req, session);
      if (await UdhaarPayment.findOne(its).session(session)) return false; // sent twice
      await UdhaarCustomer.updateOne({ _id: customer._id }, { $inc: { turn: 1 } }, { session });
      due = (await duesOf(req.restaurantId, [customer], session))[customer._id].due;
      if (amount > due) throw httpError(409, due > 0 ? `${customer.name} has to pay only ₹${due}` : `${customer.name} has nothing to pay`);
      await UdhaarPayment.create([{ ...its, customer: customer._id, amount, mode, by: req.user.name }], { session });
      return true;
    });
    if (saved) await logAction(req, 'udhaar.paid', `${customer.name} paid ₹${amount} by ${mode.toUpperCase()}, ₹${Math.round((due - amount) * 100) / 100} left`);
  } catch (err) {
    if (err.code !== 11000) throw err; // the same payment arrived twice at once: it is saved
  }
  res.json({ success: true });
}

// DELETE /api/udhaar/payments/:id — admin: typed by mistake. The customer owes it again.
async function deletePayment(req, res) {
  const gone = mongoose.isValidObjectId(req.params.id) && (await UdhaarPayment.findOneAndDelete({ _id: String(req.params.id), restaurant: req.restaurantId }));
  if (!gone) return fail(res, 404, 'This payment was already deleted');
  const customer = await UdhaarCustomer.findByIdAndUpdate(gone.customer, { removed: false });
  await logAction(req, 'udhaar.delete', `Payment of ₹${gone.amount} by ${customer?.name || 'a customer'} deleted (${gone.mode.toUpperCase()}, taken by ${gone.by})`);
  res.json({ success: true });
}

module.exports = { listCustomers, getCustomer, addCustomer, changeCustomer, removeCustomer, takePayment, deletePayment };
