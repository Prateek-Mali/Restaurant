// Where a quick bill can be for. Takeaway is always the first choice, also for a restaurant that made no takeaway table:
// then the server is told "takeaway", and the prices are the normal ones of the website's menu.
export const TAKEAWAY = 'takeaway';
export const isTakeaway = (t) => /take ?away|parcel/i.test(t?.area || '');

export function billPlaces(tables, restaurantId) {
  const list = tables.map(({ _id, tableNumber, tableId, area }) => ({ _id, tableNumber, tableId, area }));
  const away = list.filter(isTakeaway);
  return [...(away.length ? away : [{ _id: TAKEAWAY, tableId: `out-${restaurantId}`, area: 'Takeaway' }]), ...list.filter((t) => !isTakeaway(t))];
}
