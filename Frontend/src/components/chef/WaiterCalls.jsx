import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { playNewOrderChime } from '../../utils/playNotificationSound';
import { useIsNew } from '../../hooks/useLook';
import { CallStrip } from '../tmc/Staff';

// "Call waiter" alerts from customers' phones, shown on every staff screen.
// ponytail: "Done" clears it on this screen only; calls also clear themselves after 15 min.
// How a call reads on the strip, e.g. "Table 3 wants water".
const WANTS = { Water: 'wants water', 'Bill please': 'wants the bill', 'Needs help': 'needs help' };

export function WaiterCalls() {
  const socket = useSocket();
  const { user } = useAuth();
  const waiter = user?.role === 'waiter';
  const [calls, setCalls] = useState([]);
  const [, tick] = useState(0);
  const isNew = useIsNew();

  useEffect(() => {
    if (!socket) return undefined;
    const join = () => socket.emit('join_kitchen', localStorage.getItem('token'));
    const onCall = (c, quiet) => {
      setCalls((list) => [...list, c]);
      if (quiet !== true) playNewOrderChime();
    };
    // A QR order nobody confirmed yet: the waiter looks at the table first. The kitchen screen rings by itself.
    const onOrder = (o) => !o.acceptedAt && onCall({ id: o._id, at: new Date(), icon: 'take-order', title: `Table ${o.table?.tableNumber ?? ''}: new QR order${o.orderNo ? ` ${o.orderNo}` : ''}`, reason: 'Check the table, then confirm it in Kitchen' }, window.location.pathname === '/haiku');
    const onChanged = (o) => setCalls((list) => list.filter((c) => c.id !== o._id));
    const onBooking = (b) => onCall({ id: b.id, at: new Date(), title: 'New booking request', reason: `${b.name} · ${b.people} people · ${new Date(b.at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` });
    // The customer says it is paid: someone checks the money and calls. Confirmed or cancelled anywhere, the alert goes.
    const onCollect = (o) => (o.status === 'sent' ? onCall({ id: o._id, at: new Date(), icon: 'cart', title: 'New order to collect', reason: `${o.name}, ₹${o.totalAmount}. Check the payment, call, then confirm it in Collect` }) : onChanged(o));
    join();
    socket.on('connect', join);
    socket.on('collect_order', onCollect);
    socket.on('waiter_call', onCall);
    socket.on('booking_request', onBooking);
    if (waiter) socket.on('new_order', onOrder);
    socket.on('order_status_updated', onChanged);
    const timer = setInterval(() => {
      setCalls((list) => list.filter((c) => Date.now() - new Date(c.at) < 15 * 60000));
      tick((n) => n + 1);
    }, 30000);
    return () => {
      socket.off('connect', join);
      socket.off('collect_order', onCollect);
      socket.off('waiter_call', onCall);
      socket.off('booking_request', onBooking);
      socket.off('new_order', onOrder);
      socket.off('order_status_updated', onChanged);
      clearInterval(timer);
    };
  }, [socket, waiter]);

  if (!calls.length) return null;
  return (
    <div style={isNew ? { display: 'flex', gap: 12, flexWrap: 'wrap', padding: '16px 24px 0' } : { position: 'fixed', top: 70, right: 16, zIndex: 60, display: 'flex', flexDirection: 'column', gap: 8, width: 280 }}>
      {calls.map((c) => {
        const min = Math.floor((Date.now() - new Date(c.at)) / 60000);
        if (isNew)
          return (
            <CallStrip
              key={c.id}
              icon={c.icon || (c.title ? 'booking' : 'call-waiter')}
              booking={!!c.title && !c.icon}
              title={c.title || `Table ${c.tableNumber}${c.area ? ` · ${c.area}` : ''} ${WANTS[c.reason] || c.reason}`}
              sub={c.title ? c.reason : min ? `${min} min ago` : 'just now'}
              onDone={() => setCalls((list) => list.filter((x) => x.id !== c.id))}
            />
          );
        return (
          <div key={c.id} role="alert" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 14, background: 'var(--accent, #DC2626)', color: '#fff', boxShadow: '0 6px 20px rgba(0,0,0,0.18)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
            <div style={{ fontSize: 22 }}>{c.title && !c.icon ? '📅' : '🔔'}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 800, fontSize: 15 }}>
                {c.title || `Table ${c.tableNumber}${c.area ? ` · ${c.area}` : ''}`}
              </div>
              <div style={{ fontSize: 13 }}>
                {c.reason} · {min ? `${min} min ago` : 'just now'}
              </div>
            </div>
            <button onClick={() => setCalls((list) => list.filter((x) => x.id !== c.id))} style={{ border: 0, borderRadius: 10, padding: '8px 12px', background: '#fff', color: 'var(--accent, #DC2626)', fontWeight: 800, cursor: 'pointer' }}>
              Done
            </button>
          </div>
        );
      })}
    </div>
  );
}
