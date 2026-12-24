const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const UdhaarCustomer = require('../models/UdhaarCustomer');
const UdhaarPayment = require('../models/UdhaarPayment');
const { zoneOf } = require('./businessDay');

const round = (n) => Math.round(n * 100) / 100;

// The udhaar part of a bill that is about to be saved: { customer, name, amount }, null when there is none,
// or a text saying what is wrong. how: from readPayment.
async function udhaarOf(restaurant, { payMode, payments }, payable, customerId) {
  const amount = payments ? round(payments.filter((p) => p.mode === 'udhaar').reduce((sum, p) => sum + p.amount, 0)) : payMode === 'udhaar' ? payable : 0;
  if (!amount) return null;
  if (typeof customerId !== 'string' || !mongoose.isValidObjectId(customerId)) return 'Pick who takes this udhaar';
  const customer = await UdhaarCustomer.findOneAndUpdate({ _id: customerId, restaurant }, { removed: false }); // removed while the bill waited on a device: shown again
  return customer ? { customer: customer._id, name: customer.name, amount } : 'This udhaar customer was not found. Pick the customer again.';
}

// What customers owe: { customer id: ₹ }. Old book + bills − payments. Below 0: they paid for a bill that was cancelled later.
async function duesOf(restaurant, customers, session = null) {
  const ids = customers.map((c) => c._id);
  const [bills, paid] = [
    await Bill.aggregate([{ $match: { restaurant, 'udhaar.customer': { $in: ids }, cancelled: null } }, { $group: { _id: '$udhaar.customer', amount: { $sum: '$udhaar.amount' }, last: { $max: '$paidAt' } } }]).session(session),
    await UdhaarPayment.aggregate([{ $match: { restaurant, customer: { $in: ids } } }, { $group: { _id: '$customer', amount: { $sum: '$amount' } } }]).session(session),
  ];
  const by = (list) => new Map(list.map((x) => [String(x._id), x]));
  const [billsOf, paidOf] = [by(bills), by(paid)];
  return Object.fromEntries(customers.map((c) => {
    const id = String(c._id);
    return [id, { due: round((c.oldDue || 0) + (billsOf.get(id)?.amount || 0) - (paidOf.get(id)?.amount || 0)), last: billsOf.get(id)?.last }];
  }));
}

// Udhaar money received, per India day: { day: { cash, upi, card } }. The cash is in the drawer, so every cash count needs it.
async function receivedOn(restaurant, at, endsAt, session = null) {
  const rows = await UdhaarPayment.aggregate([
    { $match: { restaurant, at } },
    { $group: { _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$at', timezone: zoneOf(endsAt) } }, mode: '$mode' }, amount: { $sum: '$amount' } } },
  ]).session(session);
  const days = {};
  rows.forEach(({ _id, amount }) => ((days[_id.day] ||= { cash: 0, upi: 0, card: 0 })[_id.mode] = round(amount)));
  return days;
}

module.exports = { udhaarOf, duesOf, receivedOn };
