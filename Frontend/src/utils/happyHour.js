// Happy hour on the screen. The server (backend/src/utils/happyHour.js) uses the same rules and always has the last word.
const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

// India time, whatever the phone's own time zone is. 22:00 to 01:00 belongs to the day it started.
export function isOn({ from, to, days }, at = Date.now()) {
  const india = new Date(at + 5.5 * 3600 * 1000);
  const [now, day, start, end] = [india.getUTCHours() * 60 + india.getUTCMinutes(), india.getUTCDay(), minutes(from), minutes(to)];
  if (start < end) return days.includes(day) && now >= start && now < end;
  return (now >= start && days.includes(day)) || (now < end && days.includes((day + 6) % 7));
}

const cut = (price, percent) => Math.min(price, Math.max(1, Math.round((price * (100 - percent)) / 100)));
export const lowest = (item) => (item.variants?.length ? Math.min(...item.variants.map((v) => v.price)) : item.price);

// The menu with today's happy hour prices, if it is on now. oldPrice is shown crossed out.
export function withHappy(items) {
  const rule = items?.find((i) => i.happy)?.happy;
  if (!rule || !isOn(rule)) return items;
  return items.map((i) => (i.happy ? { ...i, happyNow: true, oldPrice: lowest(i), price: cut(i.price, rule.percent), variants: i.variants?.map((v) => ({ ...v, price: cut(v.price, rule.percent) })) } : i));
}

// "19:30" → "7:30 pm"
export const clock = (hhmm) => `${Number(hhmm.slice(0, 2)) % 12 || 12}${hhmm.endsWith(':00') ? '' : hhmm.slice(2)} ${hhmm < '12' ? 'am' : 'pm'}`;

// "Burger combo (Burger + Cold drink)", as on the bill.
export const dishName = (item) => (item.comboText ? `${item.name} (${item.comboText})` : item.name);
