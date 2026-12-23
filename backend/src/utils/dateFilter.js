const { httpError } = require('./tenant');

// A sale counts on the day it was paid. Orders not paid yet, or paid before paidAt was saved, count on the day they were ordered.
const SOLD_AT = { $ifNull: ['$paidAt', '$createdAt'] };
const soldIn = (range) => ({ $or: [{ paidAt: range }, { paidAt: null, createdAt: range }] });

// ?startDate&endDate from the address → a database filter on createdAt (nothing when no dates are given).
// by=sold: the day of the sale, as above.
function dateFilter({ startDate, endDate, by }) {
  if (!startDate && !endDate) return {};
  if ([startDate, endDate].some((d) => d && Number.isNaN(Date.parse(d)))) throw httpError(400, 'Wrong date. Please pick the dates again.');
  const range = { ...(startDate && { $gte: new Date(startDate) }), ...(endDate && { $lte: new Date(endDate) }) };
  return by === 'sold' ? soldIn(range) : { createdAt: range };
}

module.exports = { dateFilter, soldIn, SOLD_AT };
