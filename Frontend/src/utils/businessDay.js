// A restaurant open past midnight can end its day later (0 to 6 in the morning): with 2, a bill paid at
// 1:30 am still belongs to the day before. Set from the signed-in restaurant (AuthContext); the server does the same.
let endsAt = 0;
export const setDayEnd = (hour) => { endsAt = hour || 0; };
export const dayEndMs = () => endsAt * 3600 * 1000;
export const businessNow = () => new Date(Date.now() - dayEndMs());
