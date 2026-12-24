// A restaurant open past midnight can end its day later (Restaurant.dayEndsAt, 0 to 6 in the morning, India time).
// With 2, a bill paid at 1:30 am on the 5th belongs to the 4th. That is the same as counting days in a
// time zone 2 hours behind India, so that is how it is done here and in the database.
const zoneOf = (endsAt = 0) => (endsAt <= 5 ? `+0${5 - endsAt}:30` : '-00:30');

const dayOfDate = (date, endsAt = 0) => new Date(date.getTime() + (5.5 - endsAt) * 3600 * 1000).toISOString().slice(0, 10);

module.exports = { zoneOf, dayOfDate };
