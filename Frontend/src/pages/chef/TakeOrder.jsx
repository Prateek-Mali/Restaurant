import { QrOrderingSwitch } from '../../components/admin/QrOrderingSwitch';
import { useEffect, useRef, useState } from 'react';
import { Problem } from '../../components/Problem';
import { ServerNote } from '../../components/chef/ServerNote';
import { useLocation, useNavigate } from 'react-router-dom';
import tableService from '../../services/tableService';
import orderService from '../../services/orderService';
import reservationService from '../../services/reservationService';
import menuService from '../../services/menuService';
import { remember, seen } from '../../utils/offlineOrders';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { stepOf } from '../../hooks/useActiveOrder';
import { useIsNew } from '../../hooks/useLook';
import { FloorTable, StaffButton } from '../../components/tmc/Staff';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { PageHead } from '../../components/tmc/Admin';

// Floor view: every table grouped by area and coloured by what is happening there.
// Tap a table to order for it; 👁 shows its orders; ₹ opens its bill.
// ponytail: "bill printed" isn't tracked, so there is no separate Printed colour.
const STATES = {
  free: { label: 'Free', bg: '#FFFFFF', border: '1.5px dashed var(--border-strong, #D1D5DB)', text: 'var(--muted, #6B7280)' },
  new: { label: 'New', bg: '#FBE9E5', border: '1.5px solid #A3341F', text: '#A3341F' },
  kitchen: { label: 'Cooking', bg: '#FFF1B8', border: '1.5px solid #E9C43A', text: '#6B5200' },
  ready: { label: 'Ready', bg: '#FFD9C2', border: '1.5px solid var(--accent, #DC2626)', text: '#9A3412' },
  paid: { label: 'Paid, food pending', bg: '#E3F1E8', border: '1.5px solid #1E6B41', text: '#1E6B41' },
  eating: { label: 'Served', bg: 'var(--blue-bg, #CFE8FF)', border: '1.5px solid #5AA6E8', text: 'var(--blue, #1E4E79)' },
};

// Legend swatches in the 2nd design: [background, icon colour, icon]
const SWATCH = {
  free: ['#FFFFFF', 'var(--text, #1B1A17)', 'add'],
  new: ['#A3341F', '#FFFFFF', 'new'],
  kitchen: ['var(--brass, #F2A625)', 'var(--text, #1B1A17)', 'kitchen'],
  ready: ['#1E6B41', '#FFFFFF', 'food-ready'],
  paid: ['#E3F1E8', '#1E6B41', 'kitchen'],
  eating: ['var(--text, #1B1A17)', '#FFFFFF', 'eating'],
  reserved: ['var(--linen, #EFECE5)', 'var(--text, #1B1A17)', 'booking'],
};

// What is happening at a table, from its unpaid orders. waits: it paid, but its food is not served yet.
function stateOf(tab, waits) {
  if (!tab) return waits ? 'paid' : 'free';
  const s = tab.orders.map((o) => o.status);
  if (s.includes('placed')) return 'new';
  if (s.includes('preparing')) return 'kitchen';
  if (s.includes('ready')) return 'ready';
  return 'eating';
}
const since = (d) => {
  const m = Math.max(0, Math.floor((Date.now() - new Date(d)) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} m`;
};
const clock = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const ORDER_STEP = { placed: ['New', '#DC2626'], accepted: ['New', '#DC2626'], preparing: ['Cooking', '#8A5300'], ready: ['Ready', '#15803D'], served: ['Served', '#6B7280'] };
const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const plainBtn = { height: 34, borderRadius: 10, border: '1px solid var(--border, #E5E7EB)', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.12)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '12px 16px', fontSize: 14.5, fontWeight: 700 };

export function TakeOrder() {
  const isNew = useIsNew();
  const navigate = useNavigate();
  const inAdmin = useLocation().pathname.startsWith('/sonnet');
  const { user } = useAuth();
  const socket = useSocket();
  const rid = user?.restaurant?.id;
  const menusSaved = useRef(false);
  const [tables, setTables] = useState(null);
  const [tabs, setTabs] = useState({}); // table id → { orders, totalAmount }
  const [pending, setPending] = useState({}); // table id → since when its paid food is waited for
  const [known, setKnown] = useState(false); // the orders are here too: before that every table would look free
  const [booked, setBooked] = useState({}); // table id → today's next booking
  const [view, setView] = useState(null); // table whose orders are shown
  const [details, setDetails] = useState(false); // new look: the bar at the bottom first, the orders after "See orders"
  const [, tick] = useState(0);
  const [offline, setOffline] = useState(false);
  const [noBookings, setNoBookings] = useState(false);
  const openOrder = (t) => navigate(isNew ? `${inAdmin ? '/sonnet/floor' : '/haiku/tables'}/${t.tableId}` : `/menu/${t.tableId}`);
  const openBill = (t) => navigate(`${inAdmin ? '/sonnet/floor' : '/haiku/tables'}/${t.tableId}?bill=1`);
  const close = () => {
    setView(null);
    setDetails(false);
  };
  const canBill = ['admin', 'chef', 'cashier', 'waiter'].includes(user?.role);

  async function loadTabs() {
    try {
      const { tabs: list, pending: waits = [] } = await orderService.getFloor();
      const next = Object.fromEntries(list.map((t) => [t.table._id, t]));
      setTabs(next);
      setOffline(false);
      const food = Object.fromEntries(waits.map((w) => [w.table, w.since]));
      setPending(food);
      remember(rid, { tabs: next, pending: food, tabsAt: Date.now() });
      setKnown(true);
    } catch {
      setOffline(true); // keep the last picture, but say it may be old
      setTabs((now) => (Object.keys(now).length ? now : seen(rid).tabs));
      setPending((now) => (Object.keys(now).length ? now : seen(rid).pending || {}));
      if (seen(rid).tabsAt) setKnown(true); // never loaded here: a table must not look free
    }
  }

  function loadBookings() {
    setNoBookings(false);
    reservationService
      .getForDay(new Date().toLocaleDateString('en-CA'))
      .then((list) => {
        const next = {};
        list.filter((r) => r.status === 'booked' && r.table && new Date(r.at) > Date.now() - 30 * 60000).forEach((r) => (next[r.table._id] ||= r));
        setBooked(next);
      })
      .catch(() => setNoBookings(true));
  }

  // Keep every area's menu on this phone, so orders can be taken when the internet goes.
  async function saveMenus(list) {
    if (menusSaved.current || !isNew) return;
    menusSaved.current = true;
    try {
      const menus = {};
      for (const t of list) if (!menus[t.area || '']) menus[t.area || ''] = await menuService.getMenu(t.tableId);
      remember(rid, { tables: list, menus });
    } catch {
      menusSaved.current = false; // tried again with the next refresh
    }
  }

  useEffect(() => {
    const loadTables = () =>
      tableService
        .getAllTables()
        .then((list) => {
          setTables(list);
          saveMenus(list);
        })
        .catch(() => {
          setOffline(true);
          const old = seen(rid); // opened without internet: the last picture
          if (!old.tables.length) return;
          setTables((now) => now || old.tables);
          setTabs((now) => (Object.keys(now).length ? now : old.tabs));
        });
    loadTables();
    loadTabs();
    loadBookings();
    const t = setInterval(() => {
      loadTables();
      loadTabs();
      tick((n) => n + 1);
    }, 30000);
    return () => clearInterval(t);
  }, []);

  // Live: new orders, kitchen status changes and payments repaint the floor at once.
  useEffect(() => {
    if (!socket) return undefined;
    socket.emit('join_kitchen', localStorage.getItem('token'));
    const events = ['new_order', 'order_status_updated', 'payment_updated'];
    events.forEach((e) => socket.on(e, loadTabs));
    return () => events.forEach((e) => socket.off(e, loadTabs));
  }, [socket]);

  const areas = {};
  (tables || []).forEach((t) => (areas[t.area || 'Main hall'] ||= []).push(t));
  const counts = { free: 0, new: 0, kitchen: 0, ready: 0, paid: 0, eating: 0 };
  (tables || []).forEach((t) => counts[stateOf(tabs[t._id], pending[t._id])]++);
  const viewTab = view && tabs[view._id];
  const viewBooking = view && booked[view._id];

  return (
    <div style={{ padding: inAdmin ? 0 : 'clamp(14px, 4vw, 24px)', background: 'var(--bg, #F7F7F7)', minHeight: inAdmin ? 0 : 'calc(100vh - 60px)', boxSizing: 'border-box', fontFamily: 'var(--font, Inter), system-ui, sans-serif', color: 'var(--text, #111111)' }}>
      {isNew ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginBottom: 18, fontSize: 17 }}>
          <PageHead title="Tables" sub="Tap a table to take an order">
            <StaffButton icon="booking" onClick={() => navigate(inAdmin ? '/sonnet/bookings' : '/haiku/bookings')}>Table booking</StaffButton>
          </PageHead>
          <div style={{ display: 'flex', gap: '10px 18px', flexWrap: 'wrap' }}>
            {Object.entries(SWATCH).map(([k, [bg, ink, icon]]) => (
              <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 16 }}>
                <span style={{ width: 30, height: 30, borderRadius: 9, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', background: bg, color: ink, border: k === 'free' ? '1.5px solid var(--faint, #8C877B)' : 0 }}><TmcIcon name={icon} size={17} /></span>
                {k === 'reserved' ? 'Reserved' : STATES[k].label} {!tables || !known ? '' : k === 'reserved' ? Object.keys(booked).length : counts[k]}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ flex: '1 1 auto' }}>
          <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 22 }}>Tables</div>
          <div style={{ fontSize: 13, color: 'var(--muted, #6B7280)', marginTop: 2 }}>Tap a table to take an order.</div>
        </div>
        <button onClick={() => navigate('/haiku/bookings')} style={{ border: 0, borderRadius: 10, padding: '10px 14px', background: 'var(--accent, #DC2626)', color: '#fff', fontWeight: 800, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }}>
          + Table booking
        </button>
      </div>

      {/* Legend with live counts */}
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 16, fontSize: 12.5, color: 'var(--muted, #4B5563)' }}>
        {Object.entries(STATES).map(([k, s]) => (
          <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 14, height: 14, borderRadius: 4, background: s.bg, border: s.border, boxSizing: 'border-box' }} />
            {s.label} <b>{tables && known ? counts[k] : ''}</b>
          </span>
        ))}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 14, height: 14, borderRadius: 4, border: '2px solid var(--purple, #8B5CF6)', background: 'transparent', boxSizing: 'border-box' }} />
          Reserved
        </span>
      </div>
        </>
      )}

      <div style={{ marginBottom: isNew ? 18 : 0 }}>
        <QrOrderingSwitch />
      </div>

      <ServerNote show={offline} />
      {noBookings && !offline && <Problem onRetry={loadBookings}>Could not load today&apos;s bookings, so reserved tables are not marked.</Problem>}
      {tables && !known && offline ? (
        <Problem onRetry={loadTabs}>Could not load the open orders, so we can&apos;t say which tables are free.</Problem>
      ) : !tables || !known ? (
        <div style={{ color: 'var(--muted, #6B7280)', fontSize: 14 }}>Loading tables…</div>
      ) : tables.length === 0 ? (
        <div style={{ color: 'var(--muted, #6B7280)', fontSize: 14 }}>No tables yet. The admin adds them under Tables, QR & settings.</div>
      ) : (
        Object.entries(areas).map(([area, list]) => (
          <div key={area} style={{ marginBottom: 22 }}>
            <div style={isNew ? { fontFamily: 'var(--font-head, inherit)', fontWeight: 700, letterSpacing: '-.01em', fontSize: 22, margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 10 } : { fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 16, margin: '0 0 10px' }}>{isNew && <TmcIcon name={/roof/i.test(area) ? 'new' : 'dashboard'} size={24} />}{area}</div>
            <div style={{ display: 'grid', gridTemplateColumns: isNew ? 'repeat(auto-fill, minmax(min(176px, 46%), 1fr))' : 'repeat(auto-fill, minmax(118px, 1fr))', gap: '14px 12px' }}>
              {list.map((t) => {
                const tab = tabs[t._id];
                const waits = !tab && pending[t._id];
                const st = STATES[stateOf(tab, waits)];
                const b = booked[t._id];
                if (isNew)
                  return (
                    <FloorTable
                      key={t._id}
                      seats={t.seats}
                      state={!tab && !waits && b ? 'reserved' : stateOf(tab, waits)}
                      number={`T${t.tableNumber}`}
                      big={tab ? rupees(tab.totalAmount) : waits ? 'Paid' : b ? clock(b.at) : 'Free'}
                      small={tab ? `${st.label} · ${since(tab.orders[0].createdAt)}${b ? ' · booked' : ''}` : waits ? `Food pending · ${since(waits)}${b ? ' · booked' : ''}` : b ? (b.people ? `Reserved, ${b.people} people` : 'Reserved') : 'Tap to order'}
                      ring={(tab || waits) && b}
                      onClick={() => (tab || b ? setView(t) : openOrder(t))}
                    />
                  );
                return (
                  <div key={t._id}>
                    <button
                      onClick={() => (tab || b ? setView(t) : openOrder(t))}
                      title={tab || b ? 'See orders and booking' : 'Take an order'}
                      style={{ width: '100%', minHeight: 104, borderRadius: 14, border: st.border, outline: b ? '2px solid var(--purple, #8B5CF6)' : 'none', outlineOffset: 2, background: st.bg, color: st.text, cursor: 'pointer', fontFamily: 'inherit', padding: '10px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3 }}
                    >
                      <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 17, color: 'var(--text, #111111)' }}>Table {t.tableNumber}</div>
                      {tab ? (
                        <>
                          <div style={{ fontWeight: 800, fontSize: 14 }}>{rupees(tab.totalAmount)}</div>
                          <div style={{ fontSize: 11.5 }}>
                            {st.label} · {since(tab.orders[0].createdAt)}
                          </div>
                        </>
                      ) : (
                        <div style={{ fontSize: 11.5 }}>{st.label}</div>
                      )}
                      {b && (
                        <div style={{ fontSize: 10.5, fontWeight: 800, color: 'var(--purple, #6D28D9)' }}>
                          Reserved {clock(b.at)}
                        </div>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}

      {isNew && view && !details && (
        <div style={{ position: 'sticky', bottom: 12, zIndex: 20, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', borderRadius: 18, padding: '14px 16px', background: 'var(--side-bg, #1B1A17)', color: '#FFFFFF', fontSize: 17 }}>
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: 54, height: 56, borderRadius: 12, flexShrink: 0, fontWeight: 700, background: 'var(--brass, #F2A625)', color: 'var(--text, #1B1A17)' }}><TmcIcon name="table" size={18} />T{view.tableNumber}</span>
          <span style={{ display: 'flex', flexDirection: 'column', flex: '1 1 170px', minWidth: 0 }}>
            <span style={{ fontWeight: 700, fontSize: 18 }}>Table {view.tableNumber}: {viewTab ? STATES[stateOf(viewTab)].label : pending[view._id] ? STATES.paid.label : viewBooking ? 'Reserved' : 'Free'}</span>
            <span style={{ fontSize: 16, color: 'var(--side-muted, #C9C4B8)' }}>{viewTab ? `${viewTab.orders.length} ${viewTab.orders.length === 1 ? 'order' : 'orders'}, ${rupees(viewTab.totalAmount)} so far` : viewBooking ? `${viewBooking.name}, ${clock(viewBooking.at)}` : 'No open orders'}</span>
          </span>
          <StaffButton kind="onblack" icon="take-order" onClick={() => setDetails(true)}>{viewTab ? 'See orders' : 'See booking'}</StaffButton>
          <StaffButton kind="second" icon="add" onClick={() => openOrder(view)}>{viewTab ? 'Add items' : 'Take order'}</StaffButton>
          {canBill && viewTab && <StaffButton kind="second" icon="money" onClick={() => openBill(view)}>Bill this table</StaffButton>}
          <button type="button" aria-label="Close" onClick={() => setView(null)} style={{ width: 44, height: 44, border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer', display: 'grid', placeItems: 'center' }}><TmcIcon name="close" size={20} /></button>
        </div>
      )}

      {view && (!isNew || details) && (
        <div onClick={close} style={{ position: 'fixed', inset: 0, background: 'rgba(43,36,32,0.4)', zIndex: 70, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, maxHeight: '85vh', overflowY: 'auto', background: 'var(--bg, #F7F7F7)', borderRadius: 18, padding: 20, boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 18, flex: 1 }}>
                Table {view.tableNumber}
                {view.area ? ` · ${view.area}` : ''}
              </div>
              {viewTab && <div style={{ fontWeight: 800 }}>{rupees(viewTab.totalAmount)}</div>}
            </div>
            {viewBooking && (
              <div style={{ background: '#fff', border: '1.5px solid var(--purple, #8B5CF6)', borderRadius: 12, padding: '10px 12px', marginBottom: 10, fontSize: 14 }}>
                <div style={{ fontWeight: 700, color: 'var(--purple, #6D28D9)' }}>
                  Booked for {clock(viewBooking.at)} · {viewBooking.people} {viewBooking.people === 1 ? 'person' : 'people'}
                </div>
                <div style={{ marginTop: 2 }}>{viewBooking.name}</div>
                {viewBooking.phone && (
                  <a href={`tel:${viewBooking.phone}`} style={{ display: 'inline-block', marginTop: 4, fontWeight: 700, color: 'var(--text, #111111)' }}>
                    📞 {viewBooking.phone}
                  </a>
                )}
                {viewBooking.note && <div style={{ marginTop: 4, color: 'var(--muted, #6B7280)', fontSize: 13 }}>{viewBooking.note}</div>}
              </div>
            )}
            {!viewTab ? (
              <div style={{ color: 'var(--muted, #6B7280)', fontSize: 14 }}>{pending[view._id] ? 'Paid. The food is not served yet.' : 'No open orders. The table is free.'}</div>
            ) : (
              viewTab.orders.map((o) => (
                <div key={o._id} style={{ background: '#fff', border: '1px solid var(--soft, #F3F4F6)', borderRadius: 12, padding: '10px 12px', marginBottom: 8 }}>
                  <div style={{ display: 'flex', fontSize: 12, color: 'var(--muted, #6B7280)', marginBottom: 4 }}>
                    <span style={{ flex: 1 }}>
                      {clock(o.createdAt)}
                      {o.token ? ` · Token ${o.token}` : ''}
                    </span>
                    <b style={{ color: (ORDER_STEP[stepOf(o)] || [])[1] || 'var(--text, #111111)' }}>{(ORDER_STEP[stepOf(o)] || [o.status])[0]}</b>
                  </div>
                  {o.items.map((it, i) => (
                    <div key={i} style={{ fontSize: 13.5 }}>
                      {it.quantity}× {it.name}
                      {it.note && <b> ({it.note})</b>}
                    </div>
                  ))}
                </div>
              ))
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10, flexWrap: 'wrap' }}>
              <button onClick={close} style={plainBtn}>
                Close
              </button>
              {canBill && viewTab && (
                <button onClick={() => openBill(view)} style={plainBtn}>
                  ₹ Bill
                </button>
              )}
              <button onClick={() => openOrder(view)} style={{ border: 0, borderRadius: 10, padding: '12px 18px', background: 'var(--text, #111111)', color: '#fff', fontWeight: 800, fontSize: 14.5, cursor: 'pointer', fontFamily: 'inherit' }}>
                {viewTab ? '+ Add items' : 'Take order'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
