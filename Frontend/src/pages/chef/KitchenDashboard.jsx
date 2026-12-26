import { useEffect, useRef, useState } from 'react';
import { ServerNote } from '../../components/chef/ServerNote';
import { say } from '../../utils/say';
import { useAction } from '../../hooks/useAction';
import { useSocket } from '../../hooks/useSocket';
import orderService from '../../services/orderService';
import { CollectOrders } from '../../components/chef/CollectOrders';
import { StatusColumn } from '../../components/chef/StatusColumn';
import { playNewOrderChime } from '../../utils/playNotificationSound';
import { autoKot as kot, stationsOf } from '../../utils/printKot';
import { useAuth } from '../../hooks/useAuth';
import { useNarrow } from '../../hooks/useNarrow';
import { useIsNew } from '../../hooks/useLook';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { Switch } from '../../components/tmc/Staff';
import '../../styles/chef.css';

// Station buttons: the stations seen in today's orders, Kitchen first.
const STATIONS_OF = (orders, station) => [...new Set(['Kitchen', station, ...orders.flatMap((o) => o.items.flatMap(stationsOf))].filter(Boolean))];
const STATION_ICON = { Kitchen: 'kitchen', Tandoor: 'tandoor', Bar: 'bar' };

const COLUMN_DEFS = [
  { key: 'placed', label: 'New', color: '#EF4444' },
  { key: 'preparing', label: 'Cooking', color: '#5FA8E0' },
  { key: 'ready', label: 'Ready', color: '#4ADE80' },
];

const DONE = { accepted: 'order confirmed', preparing: 'cooking started', ready: 'food is ready to serve', served: 'food served', cancelled: 'order cancelled' };
const ACTIVE_STATUSES = new Set(['placed', 'preparing', 'ready']);

export function KitchenDashboard() {
  const socket = useSocket();

  const [orders, setOrders] = useState([]);
  const [pickups, setPickups] = useState([]); // orders to collect, from CollectOrders
  const [now, setNow] = useState(Date.now());
  const [newOrderIds, setNewOrderIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);

  function loadOrders() {
    return orderService
      .getKitchenOrders()
      .then((list) => {
        setOrders(list);
        setOffline(false);
      })
      .catch(() => setOffline(true));
  }
  // An order changed: show it in its new column, or drop it when the kitchen is done with it.
  function applyUpdate(order) {
    setOrders((prev) => (ACTIVE_STATUSES.has(order.status) ? prev.map((o) => (o._id === order._id ? order : o)) : prev.filter((o) => o._id !== order._id)));
  }
  const newOrderTimers = useRef([]);
  const { user } = useAuth();
  const narrow = useNarrow();
  const isNew = useIsNew();
  // New look: the light board from the design; old looks keep the dark kitchen screen.
  const k = isNew
    ? { bg: 'var(--bg, #FAF9F6)', title: 'var(--text, #1B1A17)', dim: 'var(--muted, #66625A)', bar: 'var(--soft, #F5F3EE)', line: 'var(--border, #E9E6DF)', on: 'var(--accent, #1B1A17)', onText: '#FFFFFF' }
    : { bg: 'var(--text, #111111)', title: '#FFFFFF', dim: '#A3A3A3', bar: '#1C1C1C', line: '#2A2A2A', on: '#FFFFFF', onText: '#111111', live: '#4ADE80' };
  // On a phone one column fits: start on New (orders to confirm or cook).
  const [showCol, setShowCol] = useState('placed');
  // Per device: only the kitchen screen next to the printer should auto-print.
  const [autoKot, setAutoKot] = useState(() => kot.on(user?.restaurant?.id));
  // '' = all stations. A bar tablet picks "Bar" and sees and prints only bar dishes.
  const [station, setStation] = useState(() => localStorage.getItem('kdsStation') || '');
  const cooksRef = useRef(false);
  cooksRef.current = user?.role !== 'waiter';
  const pickStation = (name) => {
    setStation(name);
    localStorage.setItem('kdsStation', name);
  };
  const pickAutoKot = (on) => {
    setAutoKot(on);
    kot.set(on && user.restaurant.id);
  };

  useEffect(() => {
    loadOrders().finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    // Safety net: resync from the API periodically in case a socket event is
    // ever missed (e.g. a dropped connection), so the display self-heals
    // instead of silently drifting from reality.
    const resync = setInterval(loadOrders, 15000);
    return () => clearInterval(resync);
  }, []);

  useEffect(() => {
    return () => newOrderTimers.current.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (!socket) return;

    function joinKitchen() {
      socket.emit('join_kitchen', localStorage.getItem('token'));
      // Resync in case orders changed while disconnected (e.g. a server restart).
      loadOrders();
    }

    joinKitchen();
    socket.on('connect', joinKitchen);

    function markAsNew(orderId) {
      setNewOrderIds((prev) => new Set(prev).add(orderId));
      const timer = setTimeout(() => {
        setNewOrderIds((prev) => {
          const next = new Set(prev);
          next.delete(orderId);
          return next;
        });
      }, 3500);
      newOrderTimers.current.push(timer);
    }

    function handleNewOrder(order) {
      setOrders((prev) => (prev.some((o) => o._id === order._id) ? prev : [...prev, order]));
      markAsNew(order._id);
      playNewOrderChime();
    }
    function handleUpdate(order) {
      applyUpdate(order);
      if (order.status !== 'placed' || !order.acceptedAt) return;
      markAsNew(order._id);
      if (cooksRef.current) playNewOrderChime();
    }

    socket.on('new_order', handleNewOrder);
    socket.on('order_status_updated', handleUpdate);
    socket.on('payment_updated', loadOrders); // paid ones stay, marked as paid

    return () => {
      socket.off('connect', joinKitchen);
      socket.off('new_order', handleNewOrder);
      socket.off('order_status_updated', handleUpdate);
      socket.off('payment_updated', loadOrders);
    };
  }, [socket]);

  const { run, problem } = useAction();
  const handleAdvance = (orderId, nextStatus, reason) => run(async () => {
    const o = await orderService.updateOrderStatus(orderId, nextStatus, reason);
    applyUpdate(o);
    if (isNew) say(`${o.token ? `Token ${o.token}` : `Table ${o.table?.tableNumber ?? ''}`}: ${DONE[nextStatus]}`);
  }, 'Could not change this order.', orderId);

  // Own work first: orders to confirm for the waiter, confirmed ones for the kitchen. Then the oldest.
  const toConfirm = (o) => (o.status === 'placed' && !o.acceptedAt ? (user?.role === 'waiter' ? 1 : -1) : 0);
  const columns = COLUMN_DEFS.map((cd) => ({
    ...cd,
    orders: orders.filter((o) => o.status === cd.key && (!station || o.items.some((it) => stationsOf(it).includes(station)))).sort((a, b) => toConfirm(b) - toConfirm(a) || new Date(a.createdAt) - new Date(b.createdAt)),
  }));

  // Everything still to cook of confirmed orders, the same dish added up. A pickup order counts from an hour before its time.
  const pickupsNow = pickups.filter((o) => o.status === 'cooking' || (o.status === 'confirmed' && new Date(o.collectAt) - now < 3600000));
  const cook = {};
  columns.slice(0, 2).flatMap((c) => c.orders).filter((o) => o.acceptedAt || o.status === 'preparing').concat(pickupsNow).flatMap((o) => o.items).filter((it) => !station || stationsOf(it).includes(station))
    .forEach((it) => { cook[it.name] = (cook[it.name] || 0) + it.quantity; });
  const toCook = Object.entries(cook).sort((a, b) => b[1] - a[1]);

  return (
    <div style={{ width: '100%', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
      <div style={{ background: k.bg, minHeight: narrow ? 'calc(100vh - 106px)' : 'calc(100vh - 60px)', padding: isNew ? (narrow ? '16px 14px 24px' : '20px 24px 28px') : narrow ? '16px 14px 24px' : '28px 32px 40px', boxSizing: 'border-box' }}>
        <ServerNote show={offline} />
        {problem}
        {isNew ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
            <h1 style={{ margin: 0, fontWeight: 700, letterSpacing: '-.01em', fontSize: 30, flexShrink: 0 }}>Kitchen display</h1>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', fontWeight: 600, fontSize: 16, padding: '5px 11px', borderRadius: 99, color: '#1E6B41', background: 'var(--soft, #F5F3EE)' }}>
              <TmcIcon name="sound-on" size={16} stroke={2.2} />Live
            </span>
            {!narrow && (
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginLeft: 'auto' }}>
                <div style={{ display: 'flex', gap: 4, background: 'var(--soft, #F5F3EE)', borderRadius: 14, flexWrap: 'wrap', padding: 4 }}>
                  {[['', 'All stations', 'new'], ...STATIONS_OF(orders, station).map((st) => [st, st, STATION_ICON[st] || 'kitchen'])].map(([key, label, icon]) => {
                    const on = station === key;
                    return (
                      <button key={key || 'all'} type="button" aria-pressed={on} onClick={() => pickStation(key)} style={{ font: 'inherit', border: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, borderRadius: 10, whiteSpace: 'nowrap', minHeight: 44, padding: '0 14px', background: on ? 'var(--accent, #1B1A17)' : 'transparent', color: on ? '#FFFFFF' : 'var(--text, #1B1A17)' }}>
                        <TmcIcon name={icon} size={19} />{label}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#FFFFFF', borderRadius: 14, border: '1px solid var(--border, #E9E6DF)', padding: '3px 8px 3px 14px' }}>
                  <TmcIcon name="print" size={20} />
                  <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>Auto-print kitchen slip</span>
                  <Switch on={autoKot} label="Auto-print kitchen slip" onClick={() => pickAutoKot(!autoKot)} />
                </div>
              </div>
            )}
          </div>
        ) : (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 }}>
          <div>
            <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: narrow ? 20 : 26, color: k.title }}>
              {narrow ? 'Kitchen' : 'Kitchen Display'}
            </div>
            {!narrow && (
              <div style={{ fontSize: 13, color: k.dim, marginTop: 2 }}>
                Oldest orders float to the top of each column
              </div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {!narrow && (<>
            <select
              value={station}
              onChange={(e) => pickStation(e.target.value)}
              title="Show only this station's dishes"
              style={{ marginRight: 14, padding: '5px 8px', borderRadius: 8, background: 'var(--text, #111111)', color: 'var(--border-strong, #D1D5DB)', border: `1px solid ${k.line}`, fontSize: 13 }}
            >
              <option value="">All stations</option>
              {STATIONS_OF(orders, station).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginRight: 16, fontSize: 13, color: 'var(--border-strong, #D1D5DB)', cursor: 'pointer' }}>
              <input type="checkbox" checked={autoKot} onChange={(e) => pickAutoKot(e.target.checked)} />
              Auto-print KOT
            </label>
            </>)}
            <div style={{ width: 7, height: 7, borderRadius: 999, background: k.live, animation: 'livePulse 1.4s ease-in-out infinite' }} />
            <div style={{ fontSize: 12, color: k.live, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4 }}>Live</div>
          </div>
        </div>
        )}

        {isNew && toCook.length > 0 && (
          <section aria-label="Total to cook" style={{ display: 'flex', alignItems: 'center', gap: '8px 10px', flexWrap: 'wrap', marginBottom: 16, padding: '12px 14px', borderRadius: 14, background: '#FFFFFF', border: `1px solid ${k.line}`, fontSize: 17 }}>
            <b>Total to cook</b>
            {toCook.map(([name, n]) => <span key={name} style={{ padding: '5px 11px', borderRadius: 10, background: k.bar }}>{name} <b>x {n}</b></span>)}
          </section>
        )}
        <CollectOrders kitchen onOrders={setPickups} />
        {loading ? (
          <div style={{ color: k.dim, fontSize: 14 }}>Loading orders…</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : isNew ? 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))' : 'repeat(3, 1fr)', gap: isNew ? 16 : 20 }}>
            {narrow && (
              <div style={{ display: 'flex', background: k.bar, borderRadius: isNew ? 14 : 12, padding: 4 }}>
                {columns.map((col) => (
                  <button key={col.key} onClick={() => setShowCol(col.key)} style={{ flex: 1, border: 0, borderRadius: 9, padding: '10px 4px', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer', background: showCol === col.key ? k.on : 'transparent', color: showCol === col.key ? k.onText : k.dim, ...(isNew ? { minHeight: 44, borderRadius: 10 } : null) }}>
                    {col.label} <span style={{ color: isNew ? 'inherit' : col.color }}>{col.orders.length}</span>
                  </button>
                ))}
              </div>
            )}
            {columns.filter((col) => !narrow || col.key === showCol).map((col) => (
              <StatusColumn
                key={col.key}
                status={col.key}
                label={col.label}
                color={col.color}
                orders={col.orders}
                now={now}
                newOrderIds={newOrderIds}
                onAdvance={handleAdvance}
                station={station || undefined}
                hideHeader={narrow}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
