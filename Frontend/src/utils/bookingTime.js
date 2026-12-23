// Booking times are the restaurant's (India), whatever the visitor's phone is set to.
const ZONE = 'Asia/Kolkata';
export const dayIn = (days) => new Date(Date.now() + days * 24 * 3600 * 1000).toLocaleDateString('en-CA', { timeZone: ZONE });
// day '2026-12-31' and hour 20.5 → a moment
export const moment = (day, hour) => new Date(`${day}T${String(Math.floor(hour)).padStart(2, '0')}:${hour % 1 ? '30' : '00'}:00+05:30`);
export const niceDay = (at) => new Date(at).toLocaleDateString('en-IN', { timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long' });
export const clock = (at) => new Date(at).toLocaleTimeString('en-IN', { timeZone: ZONE, hour: 'numeric', minute: '2-digit', hour12: true }).replace(':00', '');
export const people = (n) => `${n} ${n === 1 ? 'person' : 'people'}`;
