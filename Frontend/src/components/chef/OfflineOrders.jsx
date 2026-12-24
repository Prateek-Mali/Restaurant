import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useIsNew } from '../../hooks/useLook';
import { billList, isOld, orderList, sendWaiting } from '../../utils/offlineOrders';
import { paidByText } from '../../utils/whatsapp';
import { formatCurrency } from '../../utils/formatCurrency';
import { StaffButton } from '../tmc/Staff';
import { TmcIcon } from '../tmc/TmcIcon';

// On every staff screen: sends orders and paid bills saved on this device, and shows the ones not sent yet.
export function OfflineOrders({ style }) {
  const { user } = useAuth();
  const rid = user?.restaurant?.id;
  const isNew = useIsNew();
  const takesOrders = ['admin', 'waiter', 'cashier'].includes(user?.role);
  const canBill = ['admin', 'chef', 'cashier'].includes(user?.role);
  const [orders, setOrders] = useState([]);
  const [bills, setBills] = useState([]);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    if (!rid) return undefined;
    const show = () => {
      setOrders(orderList.all(rid));
      setBills(billList.all(rid));
    };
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
  }, [rid]);

  if (!orders.length && !bills.length && (online || !isNew || !takesOrders)) return null;

  function sendNow(o) {
    orderList.patch(rid, o.clientId, { error: undefined, note: undefined, sendAnyway: true });
    sendWaiting(rid);
  }
  function remove(o) {
    if (bills.some((b) => b.body.clientIds.includes(o.clientId))) return window.alert('This order is on a paid bill, so it must be sent.');
    if (window.confirm(`Remove this order for ${o.tableName}? The kitchen will not get it.`)) orderList.remove(rid, o.clientId);
  }
  function retryBill(b) {
    billList.patch(rid, b.clientId, { error: undefined, note: undefined });
    sendWaiting(rid);
  }
  function removeBill(b) {
    if (window.confirm(`Remove bill ${b.offlineNo} (${formatCurrency(b.payable)})? It will not be in your sales. Do this only after you checked Payments.`)) billList.remove(rid, b.clientId);
  }

  return (
    <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderRadius: 14, padding: '12px 14px', margin: '16px 24px 0', background: 'var(--brass-light, #F9E7C3)', color: 'var(--text, #1B1A17)', fontSize: 16, lineHeight: 1.4, ...style }}>
      {(orders.length > 0 || !bills.length) && <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <TmcIcon name="offline" size={24} />
        <span style={{ flex: 1 }}>
          <b>{orders.length ? `${orders.length} ${orders.length === 1 ? 'order' : 'orders'} not in the kitchen yet.` : 'No internet.'}</b>{' '}
          {orders.length ? 'Show this to the kitchen if it is urgent.' : 'You can still take orders. They are sent when it is back.'}
        </span>
      </div>}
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
      {bills.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, ...(orders.length ? { borderTop: '1px solid rgba(0,0,0,.15)', paddingTop: 10 } : null) }}>
          <TmcIcon name="payments" size={24} />
          <span style={{ flex: 1 }}><b>{bills.length} paid {bills.length === 1 ? 'bill' : 'bills'} not uploaded yet.</b> Uploads by itself when the internet is back.</span>
        </div>
      )}
      {bills.map((b) => (
        <div key={b.clientId} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, borderTop: '1px solid rgba(0,0,0,.15)', paddingTop: 10 }}>
          <span style={{ flex: '1 1 220px', minWidth: 0 }}>
            <b>Table {b.table.tableNumber}</b>, {new Date(b.madeAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: {formatCurrency(b.payable)} by {paidByText(b)}{b.offlineNo ? `, ${b.offlineNo}` : ''}
            {(b.error || b.note) && <span style={{ display: 'block', fontWeight: 600, color: '#A3341F' }}>{b.error ? `Not uploaded: ${b.error}` : b.note}</span>}
          </span>
          {b.error && canBill && <StaffButton kind="second" onClick={() => retryBill(b)}>Try again</StaffButton>}
          {b.error && canBill && <StaffButton kind="sayno" onClick={() => removeBill(b)}>Remove</StaffButton>}
        </div>
      ))}
    </div>
  );
}
