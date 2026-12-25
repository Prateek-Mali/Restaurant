import { Link } from 'react-router-dom';
import { myOrders } from '../../utils/myOrders';

// Shows only in a browser that has ordered from this restaurant.
export const OrdersLink = ({ id, className }) => (myOrders(id).length > 0 ? <Link className={className} to={`/r/${id}/orders`}>Your orders</Link> : null);
