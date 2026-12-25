/* Makes Bill records from orders paid before the bill book existed.
 * Run: node scripts/old-bills.js          test run: only prints counts and totals, saves nothing
 *      node scripts/old-bills.js --save   saves the bills (they can never be deleted, so back up first)
 * - Orders that share a bill number become one bill with that number. An order without a number becomes
 *   one bill without a number. Numbers are never made up.
 * - Missing on the order (payment mode, who settled it, guests, time of payment) = missing on the bill.
 *   paidAt is then the time of the last order, only so the sale stays on its day.
 * - Safe to stop and run again: a bill and its orders are saved together, and are not found again. */
require('dotenv').config();
const mongoose = require('mongoose');
const Bill = require('../src/models/Bill');
const Order = require('../src/models/Order');
const Restaurant = require('../src/models/Restaurant');
const Table = require('../src/models/Table');
const { oldPaid } = require('../src/utils/billsCsv');
const { gstOf, round, sellerOf } = require('../src/utils/bills');

const save = process.argv.includes('--save');
const sum = (list, get) => round(list.reduce((t, x) => t + get(x), 0));
const same = (list) => new Set(list.map(String)).size === 1;

function billOf(restaurant, orders, tables) {
  const [o] = orders;
  const table = tables[o.table];
  const totalAmount = sum(orders, (x) => x.totalAmount);
  const discount = sum(orders, (x) => x.discount || 0);
  const payable = round(totalAmount - discount);
  return {
    restaurant: restaurant._id,
    fromOldOrders: true,
    billNo: o.billNo || undefined,
    paidAt: new Date(Math.max(...orders.map((x) => x.createdAt))),
    orderedAt: new Date(Math.min(...orders.map((x) => x.offlineAt || x.createdAt))),
    table: o.table,
    tableNumber: table?.tableNumber,
    items: orders.flatMap((x) => x.items.map(({ menuItem, name, price, quantity }) => ({ menuItem, name, price, quantity }))),
    totalAmount,
    discount,
    payable,
    ...gstOf(payable, 5), // the only rate there was
    payMode: o.payMode,
    settledBy: o.settledBy,
    settledByName: o.settledByName,
    orders: orders.map((x) => x._id),
    clientId: o.billClientId,
    offlineNo: o.offlineNo,
    seller: sellerOf(restaurant),
  };
}

// Why these orders can't become one bill. Such a group is left alone, for a person to look at.
async function wrong(bill, orders) {
  if (!['table', 'payMode', 'settledBy'].every((k) => same(orders.map((o) => o[k])))) return 'its orders have different tables, payment modes or staff';
  if (bill.payable < 0) return 'its discount is more than its total';
  if (Math.abs(sum(bill.items, (i) => i.price * i.quantity) - bill.totalAmount) >= 0.01) return 'its dishes do not add up to its total';
  if (bill.billNo && (await Bill.exists({ restaurant: bill.restaurant, billNo: bill.billNo }))) return 'a bill with this number is already saved';
  const invalid = new Bill(bill).validateSync();
  return invalid && Object.values(invalid.errors).map((e) => e.message).join(', ');
}

async function run() {
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: save, autoCreate: save }); // a test run changes nothing at all
  const { host, name } = mongoose.connection;
  console.log(`Database "${name}" on ${/^(localhost|127\.0\.0\.1)$/.test(host) ? 'this computer' : 'the internet (LIVE)'}`);
  console.log(save ? 'SAVING bills.\n' : 'TEST RUN: nothing is saved.\n');
  if (save) await Bill.init(); // the rule "one bill per number" must be there first
  let problems = 0;

  for (const restaurant of await Restaurant.find().sort({ createdAt: 1 })) {
    const orders = await Order.find(oldPaid(restaurant._id)).sort({ createdAt: 1, _id: 1 }).lean();
    if (!orders.length) { console.log(`${restaurant.name}: no old paid orders\n`); continue; }
    const tables = Object.fromEntries((await Table.find({ restaurant: restaurant._id }).lean()).map((t) => [t._id, t]));
    const groups = {};
    orders.forEach((o) => (groups[o.billNo ? `no ${o.billNo}` : o._id] ||= []).push(o));

    const good = [];
    const bad = [];
    for (const list of Object.values(groups)) {
      const bill = billOf(restaurant, list, tables);
      const why = await wrong(bill, list);
      if (why) bad.push([bill, why]);
      else good.push(bill);
    }
    good.sort((a, b) => a.paidAt - b.paidAt); // saved oldest first
    const count = (get) => good.filter(get).length;
    const rows = [
      ['Old paid orders', orders.length], ['Their total ₹', sum(orders, (o) => o.totalAmount - (o.discount || 0))],
      ['Bills to make', good.length], ['Bills total ₹', sum(good, (b) => b.payable)],
      ['With a bill number', count((b) => b.billNo)], ['Without a bill number', count((b) => !b.billNo)],
      ['Payment mode not recorded', count((b) => !b.payMode)], ['Staff not recorded', count((b) => !b.settledByName)], ['Table was deleted', count((b) => b.tableNumber === undefined)],
      ['Left out, please look', bad.length],
    ];
    console.log(restaurant.name);
    rows.forEach(([k, v]) => console.log(`  ${k.padEnd(28)}${v}`));
    bad.forEach(([b, why]) => console.log(`  ! ${b.billNo ? `Bill ${b.billNo}` : `Order ${b.orders[0]}`}, ₹${b.payable}: ${why}`));
    problems += bad.length;

    if (save) {
      for (const bill of good) {
        await mongoose.connection.transaction(async (session) => {
          await Bill.create([bill], { session });
          const done = await Order.updateMany({ ...oldPaid(restaurant._id), _id: { $in: bill.orders } }, { paidAt: bill.paidAt }, { session, timestamps: false });
          if (done.modifiedCount !== bill.orders.length) throw new Error('An order changed meanwhile. Run the script again.');
        });
      }
      const [saved] = await Bill.aggregate([{ $match: { restaurant: restaurant._id, fromOldOrders: true } }, { $group: { _id: null, n: { $sum: 1 }, total: { $sum: '$payable' } } }]);
      console.log(`  Saved ${good.length}. Bills from old orders now: ${saved?.n || 0}, ₹${round(saved?.total || 0)}`);
    }
    console.log('');
  }
  if (!save) console.log('Nothing was saved. To save: back up first, then run again with --save');
  if (problems) process.exitCode = 1;
}

run()
  .catch((err) => { console.error(`Stopped: ${err.message}`); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
