// ?startDate&endDate from the address → a database filter on createdAt (nothing when no dates are given).
function dateFilter({ startDate, endDate }) {
  if (!startDate && !endDate) return {};
  return { createdAt: { ...(startDate && { $gte: new Date(startDate) }), ...(endDate && { $lte: new Date(endDate) }) } };
}

module.exports = { dateFilter };
