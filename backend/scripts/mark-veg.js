// Marks existing dishes as veg / non-veg by name, only where not marked yet.
// A dish whose name has chicken, mutton, egg, fish etc. becomes non-veg; the rest veg.
// Check the list it prints, then fix any wrong one from Admin → Manage menu.
//
// Preview first (changes nothing):
//   node scripts/mark-veg.js --dry-run
// Then run it:
//   node scripts/mark-veg.js

require('dotenv').config();
const mongoose = require('mongoose');
const MenuItem = require('../src/models/MenuItem');

const DRY_RUN = process.argv.includes('--dry-run');
const NON_VEG = /chicken|mutton|lamb|egg|omelet|fish|prawn|shrimp|crab|keema|meat|beef|pork|bacon|ham\b|seekh|mach|mangsho|gosht|murg|anda|jhinga|kheema/i;

async function main() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set');
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
  console.log(`Connected to ${mongoose.connection.host}/${mongoose.connection.name}${DRY_RUN ? ' (dry run)' : ''}`);

  const items = await MenuItem.find({ isVeg: { $in: [null] } }).select('name').lean();
  const nonVeg = items.filter((i) => NON_VEG.test(i.name));
  const veg = items.filter((i) => !NON_VEG.test(i.name));

  console.log(`\nNon-veg (${nonVeg.length}): ${nonVeg.map((i) => i.name).join(', ') || '-'}`);
  console.log(`\nVeg (${veg.length}): ${veg.map((i) => i.name).join(', ') || '-'}`);

  if (!DRY_RUN) {
    // updateMany skips the taxonomy hook, so old category data can't block this.
    await MenuItem.updateMany({ _id: { $in: nonVeg.map((i) => i._id) } }, { isVeg: false });
    await MenuItem.updateMany({ _id: { $in: veg.map((i) => i._id) } }, { isVeg: true });
    console.log('\nSaved.');
  }
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
