import { useParams } from 'react-router-dom';

// People who order from outside use the same menu and cart as guests at a table. In place of a table's id those screens
// get "out-<restaurant id>", and menuService and tableService then ask for the public menu.
const outsideId = (restaurantId) => `out-${restaurantId}`;
export const restaurantOf = (id) => (String(id).startsWith('out-') ? id.slice(4) : null);

// Where the customer is ordering: at a table (/menu/<table id>) or from outside (/r/<restaurant id>/menu).
export function usePlace() {
  const { tableId, restaurantId } = useParams();
  if (tableId) return { id: tableId, outside: false, menu: `/menu/${tableId}`, cart: `/menu/${tableId}/cart` };
  const site = `/r/${restaurantId}`;
  return { id: outsideId(restaurantId), outside: true, restaurantId, site, menu: `${site}/menu`, cart: `${site}/cart`, pickup: `${site}/pickup` };
}
