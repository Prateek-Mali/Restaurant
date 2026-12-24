import { useCallback, useEffect, useState } from 'react';
import orderService from '../services/orderService';
import { apiMessage } from '../utils/apiMessage';
import { useSocket } from './useSocket';

// Anything not yet settled is part of the table's running tab. Kept in sync with
// UNPAID_STATUSES on the backend (orderController.js) — if one changes, change both.
export const UNPAID_STATUSES = new Set(['placed', 'preparing', 'ready', 'served']);

// A new order the kitchen said yes to is shown as its own step.
export const stepOf = (o) => (o.status === 'placed' && o.acceptedAt ? 'accepted' : o.status);

// Tells a customer screen whether this table has an open order, and keeps it live.
// Used to decide whether to surface "Order status" / "Bill" navigation — on a fresh
// scan with no orders yet, there's nothing to link to, so it stays hidden.
export function useActiveOrder(tableId) {
  const socket = useSocket();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState('');
  const [me, setMe] = useState({}); // this phone at this table: { code }, { needCode } or { waitUntil }

  const load = useCallback(() => {
    if (!tableId) return Promise.resolve();
    return orderService
      .getTableOrders(tableId)
      .then(({ orders: all, me: mine }) => {
        setMe(mine || {});
        setOrders(all.filter((o) => UNPAID_STATUSES.has(o.status)));
        setFailed('');
      })
      .catch((err) => setFailed(apiMessage(err, 'Could not load your order. Check the internet and try again.'))); // the last orders stay
  }, [tableId]);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  // The wait after paying is over: look again.
  useEffect(() => {
    if (!me.waitUntil) return;
    const timer = setTimeout(load, Math.max(1000, new Date(me.waitUntil) - Date.now() + 1000));
    return () => clearTimeout(timer);
  }, [me.waitUntil, load]);

  useEffect(() => {
    if (!socket || !tableId) return;

    function joinTable() {
      socket.emit('join_table', tableId);
      load(); // resync after a reconnect, in case events were missed
    }

    joinTable();
    socket.on('connect', joinTable);
    const events = ['new_order', 'order_status_updated', 'payment_updated'];
    events.forEach((name) => socket.on(name, load));

    return () => {
      socket.off('connect', joinTable);
      events.forEach((name) => socket.off(name, load));
    };
  }, [socket, tableId, load]);

  return {
    loading,
    failed,
    me,
    reload: load,
    orders,
    hasActiveOrder: orders.length > 0,
    // The newest order is the one worth reporting — it's what the kitchen is working on.
    latestStatus: orders[0] ? stepOf(orders[0]) : null,
    total: orders.reduce((sum, o) => sum + o.totalAmount, 0),
  };
}
