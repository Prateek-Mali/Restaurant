// Happy hour: a % off the menu between two times on chosen days (India time).
// Frontend/src/utils/happyHour.js shows the same prices; the server's are the ones that count.
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

// Is it happy hour at this moment? 22:00 to 01:00 runs past midnight and belongs to the day it started.
function isOn({ from, to, days }, at) {
  const india = new Date(new Date(at).getTime() + 5.5 * 3600 * 1000);
  const [now, day, start, end] = [india.getUTCHours() * 60 + india.getUTCMinutes(), india.getUTCDay(), minutes(from), minutes(to)];
  if (start < end) return days.includes(day) && now >= start && now < end;
  return (now >= start && days.includes(day)) || (now < end && days.includes((day + 6) % 7));
}

// Whole rupees, never more than the normal price.
const happyPrice = (price, percent) => Math.min(price, Math.max(1, Math.round((price * (100 - percent)) / 100)));

// The rule that covers this dish, or null. Combos already have their own low price.
function ruleFor(restaurant, item) {
  const h = restaurant?.happyHour;
  if (!h?.on || !h.percent || item.combo?.length || (h.groups.length && !h.groups.includes(`${item.section}/${item.group}`))) return null;
  return { percent: h.percent, from: h.from, to: h.to, days: [...h.days] };
}

module.exports = { TIME, isOn, happyPrice, ruleFor };
