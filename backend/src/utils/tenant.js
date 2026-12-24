const mongoose = require('mongoose');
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

// The public website knows the restaurant's id. null = wrong id, suspended or expired.
async function openRestaurant(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  const r = await Restaurant.findById(id);
  return r && !r.blockReason() ? r : null;
}

// Straight-line distance in metres between two lat/lng points (haversine).
function metresBetween(lat1, lng1, lat2, lng2) {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

// A spot is saved and the admin has not switched the check off.
const locationOn = (r) => r.geoLat != null && !r.geoOff;

// Location check, used when ordering and for the early warning on the menu.
// null = OK (or the restaurant has no spot set); otherwise { code, message }.
// ponytail: a phone's GPS can be faked; this stops casual orders from outside, not a determined faker.
function locationProblem(restaurant, loc) {
  if (!locationOn(restaurant)) return null;
  if (!loc || !Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) {
    return { code: 'LOCATION_NEEDED', message: 'Please allow location to order. Orders are taken only from inside the restaurant.' };
  }
  const away = metresBetween(restaurant.geoLat, restaurant.geoLng, loc.lat, loc.lng);
  // How much error to forgive. Good GPS (±5–50 m): its own error, up to 300 m indoors.
  // A phone set to "approximate location" (Android rounds it to a ~2 km area, ±2000 m) can never
  // be exact, so judge it by that whole area: 1.5 × its error, up to 3 km. People in the
  // restaurant get in; someone across the city is still stopped.
  // ponytail: approximate mode lets anyone within ~3 km order; turning on precise location fixes it.
  const acc = Number.isFinite(loc.accuracy) ? Math.max(loc.accuracy, 0) : 0;
  const slack = acc <= 300 ? acc : Math.min(acc * 1.5, 3000);
  if (away - slack > (restaurant.geoRadius || 100)) {
    return { code: 'TOO_FAR', away: Math.round(away), message: `You seem to be about ${Math.round(away)} m away. Orders are taken only from inside the restaurant. If you are inside, please ask a waiter.` };
  }
  return null;
}

module.exports = { httpError, openRestaurant, assertRestaurantOpen, resolveTableContext, locationOn, locationProblem, metresBetween, BLOCK_MESSAGES };
