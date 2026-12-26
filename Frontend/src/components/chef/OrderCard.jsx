import { useState } from 'react';
import { printKot, stationsOf } from '../../utils/printKot';
import { useIsNew } from '../../hooks/useLook';
import { StaffButton, TableBadge, Ticket } from '../tmc/Staff';
import { useAuth } from '../../hooks/useAuth';
import { LATE_MIN, WARN_MIN, getElapsedColor, getElapsedMinutes, formatElapsedLabel } from '../../utils/formatElapsedTime';

// The waiter may already have told the kitchen about an order taken without internet: say so.
const takenOffline = (o) => o.offlineAt && `Taken ${new Date(o.offlineAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, no internet${o.kitchenTold ? '. The waiter already showed it to you' : ''}`;

const ACTION_BY_STATUS = {
  placed: { label: 'Start cooking', bg: '#5FA8E0', next: 'preparing' },
  preparing: { label: 'Mark ready', bg: '#4ADE80', next: 'ready' },
  ready: { label: 'Mark served', bg: '#FFFFFF', next: 'served' },
};

// A QR order waits for the waiter or the kitchen to confirm it. Staff orders are confirmed already.
const canAccept = (order) => order.status === 'placed' && !order.acceptedAt;
// The next step, if this person may take it. Nothing is cooked before the order is confirmed. The API enforces both.
const actionFor = (order, role) => (canAccept(order) || (role === 'waiter' && order.status !== 'ready') ? null : ACTION_BY_STATUS[order.status]);
// The API enforces the same: a waiter only before it is confirmed.
const canCancel = (order, role) => !order.paid && order.status === 'placed' && (role === 'admin' || (role === 'waiter' && !order.acceptedAt));
const confirmText = (order) => order.status === 'placed' && (order.acceptedAt ? 'Confirmed' : 'QR order, confirm it first');

// Asks once more, so a wrong tap cancels nothing.
function CancelOrder({ onCancel, render }) {
  const [sure, setSure] = useState(false);
  if (!sure) return render('Cancel order', () => setSure(true));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div role="alert" style={{ fontWeight: 700, fontSize: 16 }}>Is the table empty? The guest will see that the order is cancelled.</div>
      {render('Yes, cancel it', onCancel)}
      {render('Keep the order', () => setSure(false))}
    </div>
  );
}

function OldOrderCard({ order, now, isNew, onAdvance, station }) {
  const elapsedMin = getElapsedMinutes(order.createdAt, now);
  const elapsedColor = getElapsedColor(elapsedMin);
  const { user } = useAuth();
  const action = actionFor(order, user?.role);

  const borderColor = isNew ? '#EF4444' : elapsedMin > 10 ? '#FF5A5A' : '#333333';

  return (
    <div
      style={{
        background: '#1C1C1C',
        borderRadius: 16,
        padding: 18,
        border: `2px solid ${borderColor}`,
        animation: isNew ? 'cardPulse 1.4s ease-in-out infinite' : 'none',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 }}>
        <div>
          {isNew && (
            <div
              style={{
                display: 'inline-block',
                background: '#EF4444',
                color: 'var(--text, #111111)',
                fontSize: 10,
                fontWeight: 800,
                letterSpacing: 0.4,
                padding: '2px 8px',
                borderRadius: 6,
                marginBottom: 6,
              }}
            >
              NEW
            </div>
          )}
          <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 26, color: '#FFFFFF' }}>
            {order.token ? `Token ${order.token} · ` : order.orderNo ? `#${order.orderNo} · ` : ''}Table {order.table?.tableNumber ?? '—'}{order.table?.area ? ` · ${order.table.area}` : ''}
          </div>
        </div>
        <div
          style={{
            background: 'var(--text, #111111)',
            color: elapsedColor,
            fontWeight: 800,
            fontSize: 13,
            padding: '5px 10px',
            borderRadius: 8,
            flexShrink: 0,
          }}
        >
          {formatElapsedLabel(elapsedMin)}
        </div>
      </div>

      {order.offlineAt && <div style={{ color: '#FBBF24', fontSize: 14, fontWeight: 700, marginBottom: 8 }}>{takenOffline(order)}</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 16 }}>
        {order.items.filter((it) => !station || stationsOf(it).includes(station)).map((it, idx) => (
          <div key={idx} style={{ fontSize: 14.5, color: 'var(--border-strong, #D1D5DB)' }}>
            {it.quantity}× {it.name}
            {it.note && <div style={{ color: '#FBBF24', fontWeight: 700, fontSize: 15 }}>{it.note}</div>}
          </div>
        ))}
        <div
          onClick={() => printKot(order, user?.restaurant?.name, station)}
          style={{ alignSelf: 'flex-start', marginTop: 6, fontSize: 12, fontWeight: 700, color: '#A3A3A3', border: '1px solid #2A2A2A', borderRadius: 8, padding: '4px 10px', cursor: 'pointer' }}
        >
          🖨 Print KOT
        </div>
      </div>

      {confirmText(order) && <div style={{ color: order.acceptedAt ? '#4ADE80' : '#FBBF24', fontSize: 14, fontWeight: 700, marginBottom: 10 }}>{confirmText(order)}</div>}
      {canAccept(order) && (
        <button type="button" onClick={() => onAdvance(order._id, 'accepted')} style={{ width: '100%', minHeight: 48, marginBottom: 10, borderRadius: 12, border: '2px solid #4ADE80', background: 'transparent', color: '#4ADE80', font: 'inherit', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>Confirm order</button>
      )}
      {action && (
        <div
          onClick={() => onAdvance(order._id, action.next)}
          style={{
            background: action.bg,
            color: 'var(--text, #111111)',
            textAlign: 'center',
            padding: 15,
            borderRadius: 12,
            fontFamily: 'var(--font, Inter), system-ui, sans-serif',
            fontWeight: 800,
            fontSize: 15,
            cursor: 'pointer',
          }}
        >
          {action.label}
        </div>
      )}
      {canCancel(order, user?.role) && (
        <div style={{ marginTop: 10, color: '#FFFFFF' }}>
          <CancelOrder onCancel={() => onAdvance(order._id, 'cancelled')} render={(text, onClick) => <button type="button" onClick={onClick} style={{ width: '100%', minHeight: 48, borderRadius: 12, border: '2px solid #6B6B6B', background: 'transparent', color: '#FFFFFF', font: 'inherit', fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>{text}</button>} />
        </div>
      )}
    </div>
  );
}

// "Paneer Tikka (Half) + Extra cheese" -> name "Paneer Tikka", note "Half, Extra cheese" (the ticket's brown line).
const splitName = ({ name: full, parts }) => {
  if (parts?.length) {
    // A combo: what is inside goes on the brown line.
    const inside = parts.map((p) => (p.qty > 1 ? `${p.qty} ${p.name}` : p.name)).join(' + ');
    const [name, extras] = full.split(` (${inside})`);
    if (extras !== undefined) return { name, note: inside + extras };
  }
  const m = /^(.*?)(?: \(([^)]+)\))?(?: \+ (.+))?$/.exec(full) || [];
  return { name: m[1] || full, note: [m[2], m[3]].filter(Boolean).join(', ') };
};

function NewOrderCard({ order, now, isNew, onAdvance, station }) {
  const { user } = useAuth();
  const min = getElapsedMinutes(order.createdAt, now);
  const action = actionFor(order, user?.role);
  const t = order.table?.tableNumber ?? '—';
  return (
    <Ticket
      fresh={isNew}
      badge={<TableBadge token={order.token} status={order.status} label={order.token ? `#${order.token}` : `T${t}`} />}
      time={formatElapsedLabel(min)}
      late={min >= LATE_MIN ? 'red' : min >= WARN_MIN ? 'yellow' : ''}
      where={[order.paid && 'Paid', order.orderNo && `Order ${order.orderNo}`, order.token ? 'Takeaway' : 'Dine in', order.table?.area, confirmText(order), takenOffline(order)].filter(Boolean).join(', ')}
      onReprint={() => printKot(order, user?.restaurant?.name, station)}
      lines={order.items.filter((it) => !station || stationsOf(it).includes(station)).map((it) => ({ qty: it.quantity, ...splitName(it), ask: it.note }))}
      action={<>
        {canAccept(order) && <StaffButton kind={action ? 'second' : 'kitchen'} icon="yes" onClick={() => onAdvance(order._id, 'accepted')}>Confirm order</StaffButton>}
        {canCancel(order, user?.role) && <CancelOrder onCancel={() => onAdvance(order._id, 'cancelled')} render={(text, onClick) => <StaffButton kind="second" icon={text === 'Keep the order' ? 'back' : 'close'} onClick={onClick}>{text}</StaffButton>} />}
        {action && <StaffButton kind="kitchen" icon={order.status === 'placed' ? 'kitchen' : order.status === 'preparing' ? 'food-ready' : 'eating'} onClick={() => onAdvance(order._id, action.next)}>{action.label}</StaffButton>}
      </>}
    />
  );
}

export function OrderCard(props) {
  return useIsNew() ? <NewOrderCard {...props} /> : <OldOrderCard {...props} />;
}
