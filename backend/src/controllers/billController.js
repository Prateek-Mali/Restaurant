const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Order = require('../models/Order');
const Table = require('../models/Table');
const { getIO, kitchenRoom } = require('../config/socket');
const { PAYMENT_UPDATED } = require('../sockets/orderEvents');
const { logAction } = require('../utils/activity');
const { fail } = require('../utils/fail');
const { httpError } = require('../utils/tenant');

const PAGE = 30;

// GET /api/bills?before=120 — admin. Newest first, 30 at a time; before = the last bill number already shown.
async function listBills(req, res) {
  const before = Number(req.query.before);
  const bills = await Bill.find({ restaurant: req.restaurantId, ...(before > 0 ? { billNo: { $lt: before } } : {}) }).sort({ billNo: -1 }).limit(PAGE + 1).lean();
  res.json({ success: true, bills: bills.slice(0, PAGE), more: bills.length > PAGE });
}

// PATCH /api/bills/:billNo/cancel { reason, after } — admin. The bill stays, with its number, marked cancelled.
// after 'returned': the money was given back, its orders are cancelled, so every sales total leaves them out.
// after 'again': its orders are unpaid again, to be billed with a new number.
async function cancelBill(req, res) {
  const { after } = req.body || {};
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  if (reason.length < 3) return fail(res, 400, 'Write why you cancel this bill');
  if (!['returned', 'again'].includes(after)) return fail(res, 400, 'Pick what happens next: money returned, or bill again');
  const which = { restaurant: req.restaurantId, billNo: Number(req.params.billNo) || 0 };

  const bill = await mongoose.connection.transaction(async (session) => {
    const cancelled = { at: new Date(), by: req.user._id, byName: req.user.name, reason, after };
    const done = await Bill.findOneAndUpdate({ ...which, cancelled: null }, { cancelled }, { new: true, session });
    if (!done) throw (await Bill.exists(which)) ? httpError(409, 'This bill is already cancelled') : httpError(404, 'Bill not found');
    const paid = { _id: { $in: done.orders }, restaurant: req.restaurantId, status: 'paid', billNo: done.billNo };
    if (after === 'again') {
      const table = await Table.findOneAndUpdate({ _id: done.table, restaurant: req.restaurantId }, { status: 'occupied' }, { session });
      if (!table) throw httpError(409, 'The table of this bill was deleted, so it can\'t be billed again. Choose "Money returned".');
    }
    const orders = await Order.updateMany(
      paid,
      after === 'again'
        ? { $set: { status: 'served', billNo: null, discount: 0 }, $unset: { paidAt: 1, payMode: 1, settledBy: 1, settledByName: 1, billClientId: 1, offlineNo: 1 } }
        : { status: 'cancelled' },
      { session }
    );
    if (orders.modifiedCount !== done.orders.length) throw httpError(409, 'The orders of this bill do not match it, so nothing was changed');
    return done;
  });

  await logAction(req, 'bill.cancel', `Bill ${bill.billNo}, Table ${bill.tableNumber}: ₹${bill.payable} cancelled, ${after === 'again' ? 'to bill again' : 'money returned'}. Reason: ${reason}`);
  getIO().to(kitchenRoom(req.restaurantId)).emit(PAYMENT_UPDATED, { cancelled: true });
  res.json({ success: true, bill });
}

module.exports = { listBills, cancelBill };
