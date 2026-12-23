const { httpError } = require('./tenant');

// ?startDate&endDate from the address → a database filter on createdAt (nothing when no dates are given).
function dateFilter({ startDate, endDate }) {
  if (!startDate && !endDate) return {};
  if ([startDate, endDate].some((d) => d && Number.isNaN(Date.parse(d)))) throw httpError(400, 'Wrong date. Please pick the dates again.');
  return { createdAt: { ...(startDate && { $gte: new Date(startDate) }), ...(endDate && { $lte: new Date(endDate) }) } };
}

module.exports = { dateFilter };
