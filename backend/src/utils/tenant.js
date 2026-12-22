const Table = require('../models/Table');
const Restaurant = require('../models/Restaurant');

const BLOCK_MESSAGES = {
  suspended: 'This restaurant account is suspended. Please contact support.',
  expired: 'This restaurant subscription has expired. Please contact support.',
  missing: 'This restaurant no longer exists.',
};

function httpError(statusCode, message, code) {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
}

// Throws a 403 if the restaurant can't be used right now (suspended, expired, deleted).
function assertRestaurantOpen(restaurant) {
  const reason = restaurant ? restaurant.blockReason() : 'missing';
  if (reason) throw httpError(403, BLOCK_MESSAGES[reason], 'RESTAURANT_UNAVAILABLE');
  return restaurant;
}

// Public customer routes only know the table's secret uuid from the QR code.
// This turns it into { table, restaurant } and refuses closed restaurants, so a
// customer can never order from a suspended restaurant or see another one's menu.
async function resolveTableContext(tableId) {
  // Plain text only: an object like {"$ne": null} would be run as a search and match any table.
  if (typeof tableId !== 'string') throw httpError(404, 'Table not found');
  const table = await Table.findOne({ tableId });
  if (!table) throw httpError(404, 'Table not found');
  const restaurant = await Restaurant.findById(table.restaurant);
  assertRestaurantOpen(restaurant);
  return { table, restaurant };
}

module.exports = { httpError, assertRestaurantOpen, resolveTableContext, BLOCK_MESSAGES };
