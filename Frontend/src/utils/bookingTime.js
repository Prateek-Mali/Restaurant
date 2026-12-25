// Booking times are the restaurant's (India), whatever the visitor's phone is set to.
const ZONE = 'Asia/Kolkata';
export const dayIn = (days) => new Date(Date.now() + days * 24 * 3600 * 1000).toLocaleDateString('en-CA', { timeZone: ZONE });
// day '2026-12-31' and hour 20.5 → a moment
export const moment = (day, hour) => new Date(`${day}T${String(Math.floor(hour)).padStart(2, '0')}:${hour % 1 ? '30' : '00'}:00+05:30`);
export const niceDay = (at) => new Date(at).toLocaleDateString('en-IN', { timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long' });
export const clock = (at) => new Date(at).toLocaleTimeString('en-IN', { timeZone: ZONE, hour: 'numeric', minute: '2-digit', hour12: true }).replace(':00', '');
export const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;

// Opening hours are saved as '11:00' and '23:00'. Closing before opening means after midnight.
const hourOf = (t) => Number(t.slice(0, 2)) + Number(t.slice(3)) / 60;
export const isOpen = ({ openAt, closeAt }, hour) => {
  if (!openAt || !closeAt || openAt === closeAt) return true;
  const [from, to] = [hourOf(openAt), hourOf(closeAt)];
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
};
const said = (t) => clock(`2026-01-01T${t}:00+05:30`);

// Every quarter of an hour from 30 minutes to 12 hours from now, while the restaurant is open. The server checks the same.
const QUARTER = 15 * 60 * 1000;
const hourAt = (t) => ((t / 3600000 + 5.5) % 24); // India time
export const collectTimes = (info) => {
  const first = Math.ceil((Date.now() + 2 * QUARTER) / QUARTER) * QUARTER;
  return Array.from({ length: 46 }, (_, i) => first + i * QUARTER).filter((t) => isOpen(info, hourAt(t)));
};
export const hoursText = ({ openAt, closeAt }) => (!openAt || !closeAt ? '' : openAt === closeAt ? 'open every day, day and night' : `open every day, ${said(openAt)} to ${said(closeAt)}`);
