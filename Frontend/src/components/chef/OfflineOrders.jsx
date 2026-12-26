import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useIsNew } from '../../hooks/useLook';
import { billList, isOld, isSending, orderList, sendWaiting } from '../../utils/offlineOrders';
import { askBox } from '../../utils/askBox';
import { paidByText } from '../../utils/payment';
import { formatCurrency } from '../../utils/formatCurrency';
import { StaffButton } from '../tmc/Staff';
import { TmcIcon } from '../tmc/TmcIcon';

// On every staff screen: sends orders and paid bills saved on this device, and shows the ones not sent yet.
export function OfflineOrders({ style }) {
  const { user } = useAuth();
  const rid = user?.restaurant?.id;
  const isNew = useIsNew();
  const takesOrders = ['admin', 'waiter', 'cashier'].includes(user?.role);
  const canBill = ['admin', 'cashier', 'waiter'].includes(user?.role) || Boolean(user?.restaurant?.chefBills);
  const [orders, setOrders] = useState([]);
  const [bills, setBills] = useState([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [ticket, setTicket] = useState(null); // the order shown big for the kitchen

  useEffect(() => {
    if (!rid) return undefined;
    let slow;
    const show = () => {
      const all = orderList.all(rid);
      setOrders(all.filter((o) => !isSending(o)));
      clearTimeout(slow);
      if (all.some(isSending)) slow = setTimeout(show, 1000);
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
      clearTimeout(slow);
    };
  }, [rid]);

  if (!orders.length && !bills.length && (online || !isNew || !takesOrders)) return null;

  const untold = orders.filter((o) => !o.given).length;
  function given(o) {
    orderList.patch(rid, o.clientId, { given: true }); // the kitchen screen will say so, so it is not cooked twice
    setTicket(null);
  }
  function sendNow(o) {
    orderList.patch(rid, o.clientId, { error: undefined, note: undefined, sendAnyway: true });
    sendWaiting(rid);
  }
  async function remove(o) {
    if (bills.some((b) => b.body.clientIds.includes(o.clientId))) return askBox({ title: 'This order must be sent', text: 'It is on a paid bill. Tap Try again.', ok: 'OK' });
    if (await askBox({ title: `Remove the order of ${o.tableName}?`, text: 'The kitchen will not get it.', ok: 'Remove' })) orderList.remove(rid, o.clientId);
    return undefined;
  }
  function retryBill(b) {
    billList.patch(rid, b.clientId, { error: undefined, note: undefined });
    sendWaiting(rid, b.clientId);
  }
  async function removeBill(b) {
    if (await askBox({ title: `Remove the bill of Table ${b.table.tableNumber}, ${formatCurrency(b.payable)}?`, text: 'It will not be in your sales. First check in Payments that this table is paid.', ok: 'Remove' })) billList.remove(rid, b.clientId);
  }

  return (
    <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 10, borderRadius: 14, padding: '12px 14px', margin: '16px 24px 0', background: 'var(--brass-light, #F9E7C3)', color: 'var(--text, #1B1A17)', fontSize: 16, lineHeight: 1.4, ...style }}>
      {(orders.length > 0 || !bills.length) && <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <TmcIcon name="offline" size={24} />
        <span style={{ flex: 1 }}>
          <b>{untold ? `${untold} ${untold === 1 ? 'order' : 'orders'} not in the kitchen yet.` : orders.length ? 'The kitchen has seen these orders.' : 'No internet.'}</b>{' '}
          {untold ? 'Tap Kitchen slip and show it to the kitchen.' : orders.length ? 'They are sent when the internet is back.' : 'You can still take orders. They are sent when it is back.'}
        </span>
      </div>}
      {orders.map((o) => {
        const held = o.error || isOld(o);
        return (
          <div key={o.clientId} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, borderTop: '1px solid rgba(0,0,0,.15)', paddingTop: 10 }}>
            <span style={{ flex: '1 1 220px', minWidth: 0 }}>
              <b>{o.tableName}</b>, {new Date(o.madeAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: {o.lines.join(', ')}
              <span style={{ display: 'block', fontWeight: 600, color: held ? '#A3341F' : 'inherit' }}>
                {o.error ? `Not sent: ${o.error}` : isOld(o) ? 'More than 1 hour old. Still needed?' : o.note || (o.given ? 'The kitchen has seen it.' : 'Sends by itself when the internet is back.')}
              </span>
            </span>
            {!o.error && <StaffButton kind={o.given ? 'second' : 'main'} icon="kitchen" onClick={() => setTicket(o)}>Kitchen slip</StaffButton>}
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
          {b.error && canBill && user.role !== 'waiter' && <StaffButton kind="sayno" onClick={() => removeBill(b)}>Remove</StaffButton>}
        </div>
      ))}
      {ticket && (
        <div role="dialog" aria-modal="true" aria-label="Kitchen slip" style={{ position: 'fixed', inset: 0, zIndex: 60, background: '#FFFFFF', color: '#111111', padding: 20, boxSizing: 'border-box', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.15 }}>{ticket.tableName}</div>
            <div style={{ fontSize: 18 }}>Taken {new Date(ticket.madeAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, no internet</div>
          </div>
          <div style={{ flex: 1 }}>
            {ticket.lines.map((l, i) => <div key={i} style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.3, padding: '12px 0', borderTop: '2px solid #111111', overflowWrap: 'anywhere' }}>{l}</div>)}
          </div>
          <StaffButton icon="yes" onClick={() => given(ticket)} style={{ minHeight: 56, fontSize: 18, flexShrink: 0 }}>Kitchen has it</StaffButton>
          <StaffButton kind="second" onClick={() => setTicket(null)} style={{ flexShrink: 0 }}>Back</StaffButton>
        </div>
      )}
    </div>
  );
}
