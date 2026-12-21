// One-time upgrade of a single-restaurant database to the multi-restaurant setup.
//
//   1. Puts every existing table, menu item, order, payment and staff login into
//      one restaurant (created if needed, named by RESTAURANT_NAME, default "TMC").
//   2. Replaces the old platform-wide unique table number index with one per restaurant.
//   3. Creates your super admin login if SUPER_EMAIL and SUPER_PASSWORD are set
//      and no super admin exists yet.
//
// Safe to run more than once: it only touches records that have no restaurant yet.
//
// Preview first (changes nothing):
//   node scripts/migrate-to-multi-restaurant.js --dry-run
// Then run it:
//   SUPER_NAME="Your Name" SUPER_EMAIL=you@example.com SUPER_PASSWORD='...' \
//     node scripts/migrate-to-multi-restaurant.js

require('dotenv').config();
const mongoose = require('mongoose');
const Restaurant = require('../src/models/Restaurant');
const User = require('../src/models/User');
const Table = require('../src/models/Table');
const MenuItem = require('../src/models/MenuItem');
const Order = require('../src/models/Order');
const Payment = require('../src/models/Payment');
const ErrorLog = require('../src/models/ErrorLog');

const DRY_RUN = process.argv.includes('--dry-run');
const RESTAURANT_NAME = process.env.RESTAURANT_NAME || 'TMC';
const NO_RESTAURANT = { $or: [{ restaurant: { $exists: false } }, { restaurant: null }] };

async function main() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set');
  // Mongoose otherwise creates collections and indexes the moment it connects,
  // which would make a --dry-run write to the database. Indexes are built
  // explicitly below instead, after the old ones are fixed.
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
  console.log(`Connected to ${mongoose.connection.host}/${mongoose.connection.name}${DRY_RUN ? ' (dry run)' : ''}`);

  const unscoped = {
    tables: await Table.countDocuments(NO_RESTAURANT),
    menuItems: await MenuItem.countDocuments(NO_RESTAURANT),
    orders: await Order.countDocuments(NO_RESTAURANT),
    payments: await Payment.countDocuments(NO_RESTAURANT),
    staff: await User.countDocuments({ ...NO_RESTAURANT, role: { $in: ['admin', 'chef'] } }),
  };
  console.log('Records without a restaurant:', unscoped);
  const needsMove = Object.values(unscoped).some((n) => n > 0);

  if (needsMove) {
    let restaurant = await Restaurant.findOne({ name: RESTAURANT_NAME });
    console.log(restaurant ? `Using existing restaurant "${RESTAURANT_NAME}"` : `Will create restaurant "${RESTAURANT_NAME}"`);
    if (!DRY_RUN) {
      restaurant = restaurant || (await Restaurant.create({ name: RESTAURANT_NAME }));
      const set = { $set: { restaurant: restaurant._id } };
      // Raw collection updates: the models now require `restaurant`, and the old
      // documents must be fixed without re-running unrelated validation.
      await Table.collection.updateMany(NO_RESTAURANT, set);
      await MenuItem.collection.updateMany(NO_RESTAURANT, set);
      await Order.collection.updateMany(NO_RESTAURANT, set);
      await Payment.collection.updateMany(NO_RESTAURANT, set);
      await User.collection.updateMany({ ...NO_RESTAURANT, role: { $in: ['admin', 'chef'] } }, set);
      console.log(`Moved all records into "${RESTAURANT_NAME}"`);
    }
  }

  const tableIndexes = await Table.collection.indexes().catch(() => []);
  if (tableIndexes.some((i) => i.name === 'tableNumber_1')) {
    console.log('Old index tableNumber_1 (unique across all restaurants) will be replaced');
    if (!DRY_RUN) await Table.collection.dropIndex('tableNumber_1');
  }
  if (!DRY_RUN) {
    for (const model of [Restaurant, User, Table, MenuItem, Order, Payment, ErrorLog]) await model.createIndexes();
    console.log('Indexes up to date');
  }

  const superExists = await User.exists({ role: 'superadmin' });
  if (superExists) {
    console.log('A super admin already exists');
  } else if (process.env.SUPER_EMAIL && process.env.SUPER_PASSWORD) {
    const email = process.env.SUPER_EMAIL.toLowerCase();
    if (await User.exists({ email })) throw new Error(`${email} is already used by another account`);
    if (!DRY_RUN) {
      await User.create({
        name: process.env.SUPER_NAME || 'Super Admin',
        email,
        password: process.env.SUPER_PASSWORD,
        role: 'superadmin',
      });
    }
    console.log(`${DRY_RUN ? 'Would create' : 'Created'} super admin ${email}`);
  } else {
    console.log('No super admin yet. Re-run with SUPER_EMAIL and SUPER_PASSWORD set to create yours.');
  }

  await mongoose.disconnect();
  console.log('Done');
}

main().catch(async (err) => {
  console.error('Migration failed:', err.message);
  await mongoose.disconnect();
  process.exit(1);
});
