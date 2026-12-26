import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { stepOf, useActiveOrder } from '../../hooks/useActiveOrder';
import { CustomerHeader } from '../../components/layout/CustomerHeader';
import { OrderStatusTracker } from '../../components/customer/OrderStatusTracker';
import { formatCurrency } from '../../utils/formatCurrency';
import { useIsNew } from '../../hooks/useLook';
import { TapTips } from '../../components/customer/TapTips';
import { D, MainButton, Progress, SecondButton, WaitPicture } from '../../components/tmc/Customer';
import { Problem } from '../../components/Problem';
import { ShowCode } from '../../components/customer/TableCode';
import { lowest, withHappy } from '../../utils/happyHour';
import menuService from '../../services/menuService';

const STAGE_INDEX = { placed: 0, accepted: 0, preparing: 1, ready: 2, served: 3, paid: 3 };
const STAGE_COPY = {
  placed: { headline: 'Order placed', sub: 'We have your order and will confirm it soon.' },
  accepted: { headline: 'Order accepted', sub: 'The restaurant confirmed it. The kitchen will start soon.' },
  preparing: { headline: 'Preparing your food', sub: 'Your dishes are being cooked fresh.' },
  ready: { headline: 'Ready for pickup', sub: 'Your order is ready — a server is bringing it over.' },
  served: { headline: 'Served — enjoy!', sub: "Bon appétit. Tap below whenever you're ready to pay." },
  paid: { headline: 'Paid — thank you!', sub: 'See you again soon.' },
};

const CANCELLED = 'The restaurant cancelled your last order. There is nothing to pay for it. Please ask a waiter, or order again from the menu.';

export function OrderStatus() {
  const { tableId } = useParams();
  const navigate = useNavigate();
  const [now, setNow] = useState(Date.now());
  const [menu, setMenu] = useState([]); // TMC look: dish photos and the sweets row
  const isNew = useIsNew();
  useEffect(() => {
    if (isNew) menuService.getMenu(tableId).then((m) => setMenu(withHappy(m))).catch(() => {});
  }, [isNew, tableId]);

  // Shares one source of truth with the menu's ActiveOrderBanner. Previously this
  // page located the order via localStorage, which could disagree with the banner
  // (cleared storage, a second phone at the same table) and wrongly claim there was
  // no active order while the banner linked here.
  const { orders, loading, failed, reload, me } = useActiveOrder(tableId);

  // Orders arrive newest-first, so the newest unpaid one is what's being cooked.
  const trackedId = localStorage.getItem(`order:${tableId}`);
  const order = orders.find((o) => o._id === trackedId) || orders[0] || null;

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  // Once the tab is settled there's nothing left to track — send them to the receipt.
  useEffect(() => {
    if (!loading && !failed && orders.length === 0 && trackedId) {
      localStorage.removeItem(`order:${tableId}`);
      if (!me.cancelled) navigate(`/menu/${tableId}/bill`);
    }
  }, [loading, failed, orders.length, trackedId, me.cancelled, tableId, navigate]);

  if (loading) {
    return <div style={{ minHeight: '100vh', background: 'var(--bg, #FFFBF5)', padding: 24, color: 'var(--muted, #6B6259)' }}>Loading order…</div>;
  }

  if (!order) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg, #FFFBF5)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
        <CustomerHeader title="Order status" onBack={() => navigate(`/menu/${tableId}`)} />
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 40, textAlign: 'center', color: 'var(--muted, #6B6259)', fontSize: 13 }}>
          {failed ? <Problem onRetry={reload}>{failed}</Problem> : me.cancelled ? <Problem>{CANCELLED}</Problem> : 'No active order for this table yet. Place an order from the menu to see live status here.'}
        </div>
      </div>
    );
  }

  const old = me.cancelled ? <Problem>{CANCELLED}</Problem> : failed && <Problem onRetry={reload}>{failed} What you see may be old.</Problem>;
  const step = stepOf(order);
  const stageIndex = STAGE_INDEX[step] ?? 0;
  const copy = STAGE_COPY[step] || STAGE_COPY.placed;
  const elapsedSec = Math.max(0, Math.floor((now - new Date(order.createdAt).getTime()) / 1000));
  const elapsedLabel = elapsedSec < 60 ? `${elapsedSec}s ago` : `${Math.floor(elapsedSec / 60)} min ago`;
  const cameLabel = new Date(Math.min(...orders.map((o) => new Date(o.offlineAt || o.createdAt)))).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const placedAtLabel = new Date(order.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  if (isNew) {
    const photo = (name) => menu.find((m) => m.name === name)?.imageUrl;
    const ordered = new Set(order.items.map((it) => it.name));
    const sweets = menu.filter((m) => /dessert|sweet/i.test(`${m.section} ${m.group}`) && m.isAvailable && !ordered.has(m.name)).slice(0, 6);
    const h2 = { margin: '0 0 4px', fontWeight: 600, fontSize: 18 };
    return (
      <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: '#FFFFFF', color: D.ink }}>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          <WaitPicture stage={stageIndex} onBack={() => navigate(`/menu/${tableId}`)} onCall={() => navigate(`/menu/${tableId}`, { state: { call: true } })} />
          <div style={{ padding: '20px 18px 0' }}>
            {old}
            {order.token && <div style={{ color: D.mut }}>Your token <strong style={{ color: D.ink, fontSize: 22 }}>#{order.token}</strong>, collect at the counter</div>}
            <h1 style={{ margin: 0, fontWeight: 700, letterSpacing: '-.01em', fontSize: 30, lineHeight: 1.1 }}>{copy.headline}</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: D.mut, paddingTop: 5 }}>
              <span className="tmc-dot" style={{ width: 9, height: 9, borderRadius: 5, background: D.brass, flexShrink: 0 }} />
              {copy.sub} Placed {placedAtLabel}, {elapsedLabel}.
            </div>
            <div style={{ color: D.mut, paddingTop: 5 }}>You came at {cameLabel}</div>
            <div data-tip="track" style={{ paddingTop: 18 }}><Progress stage={stageIndex} accepted={step === 'accepted'} /></div>
            {me.code && <div style={{ paddingTop: 18 }}><ShowCode code={me.code} /></div>}
          </div>
          <div style={{ padding: '24px 18px 0' }}>
            <h2 style={h2}>Your order</h2>
            {order.items.map((it, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 0', borderBottom: `1px solid ${D.line}` }}>
                <span style={{ width: 44, height: 44, borderRadius: 10, background: D.soft, overflow: 'hidden', flexShrink: 0 }}>
                  {photo(it.name) && <img src={photo(it.name)} alt="" style={{ width: 44, height: 44, objectFit: 'cover', display: 'block' }} />}
                </span>
                <span style={{ flex: 1, fontWeight: 500 }}>{it.quantity} × {it.name}{it.note && <span style={{ display: 'block', fontSize: 16, color: D.mut }}>{it.note}</span>}</span>
                <span>{formatCurrency(it.price * it.quantity)}</span>
              </div>
            ))}
          </div>
          {sweets.length > 0 && (
            <div style={{ padding: '22px 0 18px 18px' }}>
              <h2 style={{ ...h2, margin: '0 0 10px' }}>Something sweet after?</h2>
              <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingRight: 18 }}>
                {sweets.map((d) => (
                  <button key={d._id} type="button" onClick={() => navigate(`/menu/${tableId}`)} style={{ font: 'inherit', color: D.ink, textAlign: 'left', border: 0, background: 'transparent', padding: 0, width: 124, flexShrink: 0, cursor: 'pointer' }}>
                    <span style={{ display: 'block', width: 124, height: 104, borderRadius: 12, background: D.soft, overflow: 'hidden' }}>
                      {d.imageUrl && <img src={d.imageUrl} alt="" style={{ width: 124, height: 104, objectFit: 'cover', display: 'block' }} />}
                    </span>
                    <span style={{ display: 'block', fontWeight: 600, paddingTop: 7 }}>{d.name}</span>
                    {formatCurrency(lowest(d))}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div style={{ flexShrink: 0, display: 'flex', gap: 8, padding: '12px 18px 16px', borderTop: `1px solid ${D.line}` }}>
          <SecondButton tip="more" onClick={() => navigate(`/menu/${tableId}`)}>Order more</SecondButton>
          <MainButton tip="bill" onClick={() => navigate(`/menu/${tableId}/bill`)} style={{ minHeight: 54, fontSize: 17 }}>View bill</MainButton>
        </div>
        <TapTips tableId={tableId} tips={['track', 'more', 'waiter', 'bill']} />
      </div>
    );
  }

  const card = { background: '#FFFFFF', border: '1px solid var(--border, #EDE6DC)', borderRadius: 16 };
  const btn = { flex: 1, height: 52, borderRadius: 12, fontSize: 16.5, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit' };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg, #FFFBF5)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
      <CustomerHeader title="Order status" tableNumber={order.table?.tableNumber} onBack={() => navigate(`/menu/${tableId}`)} />

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px 24px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {old}
        <div style={{ padding: '18px 20px', borderRadius: 16, background: 'var(--text, #1F1A17)', color: '#FFFFFF', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontSize: 13.5, color: 'var(--border-strong, #D6CCBF)' }}>{order.token ? 'Your token' : 'Right now'}</div>
            <div style={{ fontWeight: 700, fontSize: order.token ? 44 : 24, lineHeight: 1.15, marginTop: 4 }}>{order.token ? `#${order.token}` : copy.headline}</div>
            <div style={{ fontSize: 13.5, color: 'var(--border-strong, #D6CCBF)', marginTop: 4 }}>{order.token ? 'Collect at the counter when this number is called' : copy.sub}</div>
            <div style={{ fontSize: 13.5, color: 'var(--border-strong, #D6CCBF)', marginTop: 4 }}>You came at {cameLabel}</div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontSize: 13, color: 'var(--border-strong, #D6CCBF)', display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
              <span style={{ width: 7, height: 7, borderRadius: 999, background: '#4ADE80' }} />Live
            </div>
            <div style={{ fontWeight: 600, fontSize: 17, marginTop: 4 }}>{elapsedLabel}</div>
          </div>
        </div>

        <OrderStatusTracker accepted={step === 'accepted'} stageIndex={stageIndex} placedAt={placedAtLabel} />
        <ShowCode code={me.code} />

        <div style={{ ...card, padding: '16px 18px' }}>
          <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text, #1F1A17)', marginBottom: 6 }}>Items in this order</div>
          {order.items.map((it, idx) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '7px 0', fontSize: 15, color: 'var(--text, #1F1A17)' }}>
              <span>
                {it.quantity}× {it.name}
                {it.note && <span style={{ display: 'block', color: 'var(--muted, #6B6259)' }}>{it.note}</span>}
              </span>
              <span>{formatCurrency(it.price * it.quantity)}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ flexShrink: 0, display: 'flex', gap: 12, padding: '14px 18px 24px', boxSizing: 'border-box', background: 'var(--bg, #FFFBF5)', borderTop: '1px solid var(--border, #EDE6DC)' }}>
        <button onClick={() => navigate(`/menu/${tableId}`)} style={{ ...btn, background: '#FFFFFF', color: 'var(--text, #1F1A17)', border: '1px solid var(--border-strong, #D6CCBF)' }}>
          Order more
        </button>
        <button onClick={() => navigate(`/menu/${tableId}/bill`)} style={{ ...btn, background: 'var(--accent, #DC2626)', color: '#fff', border: 0 }}>
          View bill
        </button>
      </div>
    </div>
  );
}
