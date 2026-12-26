import { useEffect, useState } from 'react';
import collectService from '../../services/collectService';
import { useAuth } from '../../hooks/useAuth';
import { formatElapsedLabel } from '../../utils/formatElapsedTime';
import { useAction } from '../../hooks/useAction';
import { useSocket } from '../../hooks/useSocket';
import { formatCurrency } from '../../utils/formatCurrency';
import { playNewOrderChime } from '../../utils/playNotificationSound';
import { Problem } from '../Problem';
import { D } from '../tmc/Customer';
import { StaffButton } from '../tmc/Staff';

const NEXT = { confirmed: ['cooking', 'Start cooking'], cooking: ['ready', 'Mark ready'], ready: ['collected', 'Handed over'] };
const LABEL = { sent: 'Check payment and call', confirmed: 'New, paid', cooking: 'Cooking', ready: 'Ready', collected: 'Collected', cancelled: 'Cancelled' };
const when = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const card = { background: '#FFFFFF', color: D.ink, border: `1px solid ${D.line}`, borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 };
const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(320px, 100%), 1fr))', gap: 14 };

// Orders to collect, soonest first. kitchen: the strip on the kitchen screen, only what is confirmed and not handed over,
// with nothing shown when there is none.
export function CollectOrders({ kitchen, onOrders }) {
  const socket = useSocket();
  const [orders, setOrders] = useState(null);
  const [failed, setFailed] = useState(false);
  const [, tick] = useState(0);
  const { run, busy, problem } = useAction();

  const load = () => collectService.list().then((l) => { setOrders(l); setFailed(false); }).catch(() => setFailed(true));
  const put = (o) => setOrders((l) => [...(l || []).filter((x) => x._id !== o._id), o].sort((a, b) => new Date(a.collectAt) - new Date(b.collectAt)));

  useEffect(() => {
    load();
    const timer = setInterval(() => { tick((n) => n + 1); load(); }, 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!socket) return undefined;
    const join = () => { socket.emit('join_kitchen', localStorage.getItem('token')); load(); };
    const onOrder = (o) => {
      put(o);
      if (!kitchen || o.status !== 'confirmed') return;
      playNewOrderChime();
    };
    join();
    socket.on('connect', join);
    socket.on('collect_order', onOrder);
    socket.on('payment_updated', load); // a cancelled bill takes its order along
    return () => {
      socket.off('connect', join);
      socket.off('collect_order', onOrder);
      socket.off('payment_updated', load);
    };
  }, [socket, kitchen]);

  const move = (o, status, reason) => run(async () => put(await collectService.update(o._id, status, reason)), 'Could not change this order.', o._id, `Order of ${o.name}: ${{ confirmed: 'confirmed, sent to the kitchen', cooking: 'cooking started', ready: 'ready to collect', collected: 'collected', cancelled: 'cancelled' }[status] || 'saved'}`);

  useEffect(() => { if (orders) onOrders?.(orders); }, [orders]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = orders || [];
  const open = all.filter((o) => (kitchen ? ['confirmed', 'cooking', 'ready'] : ['sent', 'confirmed', 'cooking', 'ready']).includes(o.status));
  const done = kitchen ? [] : all.filter((o) => ['collected', 'cancelled'].includes(o.status)).reverse();
  if (kitchen && !open.length) return problem || null;
  const same = (o) => open.filter((x) => x.phone === o.phone && x._id !== o._id); // ordered again: one customer, more than one bill

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: kitchen ? 20 : 0, fontSize: 16, lineHeight: 1.4 }}>
      {problem}
      {!kitchen && failed && <Problem onRetry={load} style={{ marginBottom: 0 }}>Could not load the orders. {orders && 'What you see may be old.'}</Problem>}
      {!kitchen && !orders && !failed && <div>Loading…</div>}
      {!kitchen && orders && !open.length && <div style={{ ...card, color: D.mut }}>No order to collect right now. New ones show here after the customer has paid.</div>}
      <div style={grid}>{open.map((o) => <Card key={o._id} o={o} same={same(o)} kitchen={kitchen} busy={busy(o._id)} onMove={(status, reason) => move(o, status, reason)} />)}</div>
      {done.length > 0 && (
        <>
          <h2 style={{ margin: '10px 0 0', fontSize: 20 }}>Finished</h2>
          <div style={grid}>{done.map((o) => <Card key={o._id} o={o} />)}</div>
        </>
      )}
    </div>
  );
}

function Card({ o, same = [], kitchen, busy, onMove }) {
  const [reason, setReason] = useState(null); // null = not cancelling
  const { user } = useAuth();
  const noBills = user?.role === 'chef' && !user.restaurant?.chefBills; // the server refuses it too
  const mins = Math.round((new Date(o.collectAt) - Date.now()) / 60000);
  const soon = ['sent', 'confirmed', 'cooking'].includes(o.status) && mins <= 25;
  const next = NEXT[o.status];
  return (
    <div style={{ ...card, ...(o.status === 'sent' && { border: `2px solid ${D.brass}` }) }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 20 }}>Collect at {when(o.collectAt)}</strong>
        {onMove && <span style={{ fontWeight: 700, color: soon ? '#A3341F' : D.mut }}>{mins >= 0 ? `in ${mins ? formatElapsedLabel(mins) : '0 min'}` : `${formatElapsedLabel(-mins)} late`}</span>}
      </div>
      <div style={{ fontWeight: 600, color: D.mut }}>{LABEL[o.status]}{o.billNo ? ` · Bill ${o.billNo}` : ''}</div>
      <div style={{ overflowWrap: 'anywhere' }}><strong>{o.name}</strong> · <a href={`tel:${o.phone}`} style={{ color: 'inherit', fontWeight: 700, display: 'inline-block', padding: '8px 0' }}>{o.phone}</a></div>
      {same.length > 0 && (
        <div style={{ background: '#FFF1B8', color: '#3D2F00', borderRadius: 10, padding: '8px 12px' }}>
          <strong>Same customer has {same.length === 1 ? '1 more order' : `${same.length} more orders`}:</strong> {same.map((x) => `${when(x.collectAt)}, ${formatCurrency(x.totalAmount)}${x.billNo ? `, Bill ${x.billNo}` : ', not confirmed yet'}`).join('; ')}
        </div>
      )}
      <div style={{ borderTop: `1px solid ${D.line}`, paddingTop: 10 }}>
        {o.items.map((i, n) => <div key={n} style={{ fontSize: 17 }}><strong>{i.quantity} ×</strong> {i.name}{i.note && <strong> ({i.note})</strong>}</div>)}
      </div>
      {o.note && <div style={{ background: 'var(--soft, #F5F3EE)', borderRadius: 10, padding: '8px 12px', overflowWrap: 'anywhere' }}><strong>Note:</strong> {o.note}</div>}
      {!kitchen && <div><strong>{formatCurrency(o.totalAmount)}</strong> by UPI, number <strong>{o.utr}</strong></div>}
      {o.cancelReason && <div>Reason: {o.cancelReason}</div>}
      {onMove && o.status === 'sent' && reason === null && (
        <>
          {noBills ? <div style={{ color: D.mut }}>The admin, a waiter or the cashier checks the money and confirms.</div> : <><div style={{ color: D.mut }}>1. Find this amount and number in your own UPI app or bank. 2. Call the customer. 3. Confirm.</div>
          <StaffButton disabled={busy} onClick={() => onMove('confirmed')}>{busy ? 'Saving…' : 'Money received, confirm'}</StaffButton></>}
          <StaffButton kind="sayno" disabled={busy} onClick={() => setReason('')}>Cancel order</StaffButton>
        </>
      )}
      {onMove && o.status === 'sent' && reason !== null && (
        <>
          <label style={{ fontWeight: 600 }}>Why? The customer sees this.
            <input autoFocus value={reason} maxLength={200} placeholder="Payment not received" onChange={(e) => setReason(e.target.value)} style={{ display: 'block', width: '100%', boxSizing: 'border-box', minHeight: 48, marginTop: 6, padding: '0 12px', font: 'inherit', border: `1px solid ${D.bd}`, borderRadius: 10 }} />
          </label>
          <div style={{ color: D.mut }}>If the money came, return it from your UPI app.</div>
          <StaffButton kind="sayno" disabled={busy || reason.trim().length < 3} onClick={() => onMove('cancelled', reason)}>Yes, cancel it</StaffButton>
          <StaffButton kind="second" onClick={() => setReason(null)}>Keep the order</StaffButton>
        </>
      )}
      {onMove && next && <StaffButton disabled={busy} onClick={() => onMove(next[0])}>{busy ? 'Saving…' : next[1]}</StaffButton>}
    </div>
  );
}
