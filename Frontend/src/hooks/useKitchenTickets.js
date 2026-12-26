import { useEffect, useRef } from 'react';
import { useAuth } from './useAuth';
import orderService from '../services/orderService';
import collectService from '../services/collectService';
import { autoKot, printKot } from '../utils/printKot';

const LATE = 2 * 3600 * 1000; // an older order is not news to the kitchen any more

// Prints the kitchen ticket of every confirmed order on this computer (switch: Auto-print KOT), on every staff page.
// Orders missed while the internet was off, or this website was closed, are printed when it is back.
export function useKitchenTickets(socket) {
  const { user } = useAuth();
  const id = user?.restaurant?.id;
  const name = useRef('');
  name.current = user?.restaurant?.name || '';

  useEffect(() => {
    if (!socket || !id) return undefined;
    // A table order prints when it is confirmed, so an empty table wastes no paper. Staff orders are confirmed already.
    const table = (o) => o.status === 'placed' && o.acceptedAt && print(o);
    const pickup = (o) => o.status === 'confirmed' && print(o);
    const print = (o) => {
      if (!autoKot.on(id) || (o.partOf && autoKot.printed(o.partOf))) return; // a friend paid these dishes alone: they are on the first ticket
      const once = () => autoKot.first(o._id) && printKot(o, name.current, localStorage.getItem('kdsStation') || undefined);
      // Two open tabs take turns, so one order never gives two tickets.
      if (navigator.locks) navigator.locks.request('kot', once);
      else once();
    };
    const missed = () => {
      if (!autoKot.on(id)) return;
      // Only here: a live order prints whatever the clock of this computer says.
      const fresh = (at) => new Date(at) >= Math.max(autoKot.since(), Date.now() - LATE);
      orderService.getKitchenOrders().then((l) => l.filter((o) => fresh(o.acceptedAt)).forEach(table)).catch(() => {}); // no internet: the next round
      collectService.list().then((l) => l.filter((o) => fresh(o.updatedAt)).forEach(pickup)).catch(() => {});
    };
    missed();
    const timer = setInterval(missed, 30000);
    socket.on('connect', missed);
    socket.on('new_order', table);
    socket.on('order_status_updated', table);
    socket.on('collect_order', pickup);
    return () => {
      clearInterval(timer);
      socket.off('connect', missed);
      socket.off('new_order', table);
      socket.off('order_status_updated', table);
      socket.off('collect_order', pickup);
    };
  }, [socket, id]);
}
