// Keeps strangers off a table's bill, without looking at internet addresses (so a VPN changes nothing).
// - Every phone sends its own secret id (X-Phone). After its bill is paid it waits 10 minutes before ordering again.
// - The first phone to order gets a 4-digit table code. Another phone can see the order, but needs the code to add to it.
// ponytail: someone who clears their browser is a new phone; the location check and the order limit still hold for them.
const crypto = require('crypto');
const Bill = require('../models/Bill');
const Order = require('../models/Order');

const WAIT = 10 * 60 * 1000;
const WRONG_CODES = 10; // per table in 10 minutes. Phones already on the bill are not affected
const wrong = new Map(); // table id → times of wrong codes, in memory

const phoneOf = (req) => (/^[\w-]{16,64}$/.test(req.get('x-phone') || '') ? req.get('x-phone') : undefined);

// open: the table's unpaid orders, with phone and tableCode. anyone: a takeaway counter, where every guest has their own order.
// Returns { code } for a phone on the bill, { needCode: true } for another one, { waitUntil, paid } after paying: paid is their receipt.
async function standing({ restaurantId, phone, open, anyone }) {
  const mine = phone && open.find((o) => o.phone === phone);
  if (mine) return { code: anyone ? undefined : mine.tableCode };
  const paid = phone && (await Order.findOne({ restaurant: restaurantId, phone, status: 'paid', paidAt: { $gt: new Date(Date.now() - WAIT) } }).sort({ paidAt: -1 }).select('paidAt billNo'));
  if (paid) {
    const bill = await Bill.findOne({ restaurant: restaurantId, billNo: paid.billNo, cancelled: null }).select('billNo payable paidAt -_id');
    return { waitUntil: new Date(paid.paidAt.getTime() + WAIT), paid: bill || undefined };
  }
  return { needCode: !anyone && open.some((o) => o.tableCode) };
}

// null: the code is right. Otherwise what to tell the guest.
function codeProblem(tableId, open, code) {
  if (code === undefined || code === '') return { code: 'CODE_NEEDED', message: 'Someone at this table has already ordered. Type the table code from their phone, or ask a waiter.' };
  const recent = (wrong.get(tableId) || []).filter((t) => t > Date.now() - WAIT);
  if (recent.length >= WRONG_CODES) return { code: 'CODE_LOCKED', message: 'Too many wrong codes for this table. Please ask a waiter to take your order.' };
  if (typeof code === 'string' && open.some((o) => o.tableCode && o.tableCode === code)) return null;
  wrong.set(tableId, [...recent, Date.now()]);
  return { code: 'CODE_WRONG', message: 'That table code is not right. Check it on the phone that ordered first, or ask a waiter.' };
}

const newCode = () => String(crypto.randomInt(1000, 10000));

module.exports = { phoneOf, standing, codeProblem, newCode };
