import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useIsNew } from '../../hooks/useLook';
import { isOld, patchOrder, removeOrder, sendWaiting, waitingOrders } from '../../utils/offlineOrders';
import { StaffButton } from '../tmc/Staff';
import { TmcIcon } from '../tmc/TmcIcon';

// On every staff screen: sends orders saved on this phone, and shows the ones the kitchen doesn't have yet.
export function OfflineOrders({ style }) {
  const { user } = useAuth();
  const rid = user?.restaurant?.id;
  const isNew = useIsNew();
  const takesOrders = ['admin', 'waiter', 'cashier'].includes(user?.role);
  const [orders, setOrders] = useState([]);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    if (!rid || !takesOrders) return undefined;
    const show = () => setOrders(waitingOrders(rid));
    const net = () => {
      setOnline(navigator.onLine);
      sendWaiting(rid);
    };
    const tick = () => {
      show(); // an order can turn old while waiting
      net();
    };
    tick();
    window.addEventListener('owQueue', show);
    window.addEventListener('storage', show);
    window.addEventListener('online', net);
    window.addEventListener('offline', net);
    const timer = setInterval(tick, 15000);
    return () => {
      window.removeEventListener('owQueue', show);
      window.removeEventListener('storage', show);
      window.removeEventListener('online', net);
      window.removeEventListener('offline', net);
      clearInterval(timer);
    };
  }, [rid, takesOrders]);

  if (!takesOrders || (!orders.length && (online || !isNew))) return null;

  function sendNow(o) {
    patchOrder(rid, o.clientId, { error: undefined, note: undefined, sendAnyway: true });
    sendWaiting(rid);
  }
  function remove(o) {
    if (window.confirm(`Remove this order for ${o.tableName}? The kitchen will not get it.`)) removeOrder(rid, o.clientId);
  }

  return (
    <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderRadius: 14, padding: '12px 14px', margin: '16px 24px 0', background: 'var(--brass-light, #F9E7C3)', color: 'var(--text, #1B1A17)', fontSize: 16, lineHeight: 1.4, ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <TmcIcon name="offline" size={24} />
        <span style={{ flex: 1 }}>
          <b>{orders.length ? `${orders.length} ${orders.length === 1 ? 'order' : 'orders'} not in the kitchen yet.` : 'No internet.'}</b>{' '}
          {orders.length ? 'Show this to the kitchen if it is urgent.' : 'You can still take orders. They are sent when it is back.'}
        </span>
      </div>
      {orders.map((o) => {
        const held = o.error || isOld(o);
        return (
          <div key={o.clientId} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, borderTop: '1px solid rgba(0,0,0,.15)', paddingTop: 10 }}>
            <span style={{ flex: '1 1 220px', minWidth: 0 }}>
              <b>{o.tableName}</b>, {new Date(o.madeAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: {o.lines.join(', ')}
              <span style={{ display: 'block', fontWeight: 600, color: held ? '#A3341F' : 'inherit' }}>
                {o.error ? `Not sent: ${o.error}` : isOld(o) ? 'More than 1 hour old. Still needed?' : o.note || 'Sends by itself when the internet is back.'}
              </span>
            </span>
            {held && <StaffButton kind="second" onClick={() => sendNow(o)}>{o.error ? 'Try again' : 'Send now'}</StaffButton>}
            <StaffButton kind="sayno" onClick={() => remove(o)}>Remove</StaffButton>
          </div>
        );
      })}
    </div>
  );
}
