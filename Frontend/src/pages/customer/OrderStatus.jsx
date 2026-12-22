import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useActiveOrder } from '../../hooks/useActiveOrder';
import { CustomerHeader } from '../../components/layout/CustomerHeader';
import { OrderStatusTracker } from '../../components/customer/OrderStatusTracker';
import { formatCurrency } from '../../utils/formatCurrency';
import { useIsNew } from '../../hooks/useLook';
import { BillLines, MainButton, Progress, SecondButton, WaitPicture } from '../../components/tmc/Customer';

const STAGE_INDEX = { placed: 0, preparing: 1, ready: 2, served: 3, paid: 3 };
const STAGE_COPY = {
  placed: { headline: 'Order placed', sub: 'The kitchen has received your order.' },
  preparing: { headline: 'Preparing your food', sub: 'Your dishes are being cooked fresh.' },
  ready: { headline: 'Ready for pickup', sub: 'Your order is ready — a server is bringing it over.' },
  served: { headline: 'Served — enjoy!', sub: "Bon appétit. Tap below whenever you're ready to pay." },
  paid: { headline: 'Paid — thank you!', sub: 'See you again soon.' },
};

export function OrderStatus() {
  const { tableId } = useParams();
  const navigate = useNavigate();
  const [now, setNow] = useState(Date.now());
  const isNew = useIsNew();

  // Shares one source of truth with the menu's ActiveOrderBanner. Previously this
  // page located the order via localStorage, which could disagree with the banner
  // (cleared storage, a second phone at the same table) and wrongly claim there was
  // no active order while the banner linked here.
  const { orders, loading } = useActiveOrder(tableId);

  // Orders arrive newest-first, so the newest unpaid one is what's being cooked.
  const trackedId = localStorage.getItem(`order:${tableId}`);
  const order = orders.find((o) => o._id === trackedId) || orders[0] || null;

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  // Once the tab is settled there's nothing left to track — send them to the receipt.
  useEffect(() => {
    if (!loading && orders.length === 0 && trackedId) {
      localStorage.removeItem(`order:${tableId}`);
      navigate(`/menu/${tableId}/bill`);
    }
  }, [loading, orders.length, trackedId, tableId, navigate]);

  if (loading) {
    return <div style={{ minHeight: '100vh', background: 'var(--bg, #FFFBF5)', padding: 24, color: 'var(--muted, #6B6259)' }}>Loading order…</div>;
  }

  if (!order) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg, #FFFBF5)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
        <CustomerHeader title="Order status" onBack={() => navigate(`/menu/${tableId}`)} />
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 40, textAlign: 'center', color: 'var(--muted, #6B6259)', fontSize: 13 }}>
          No active order for this table yet. Place an order from the menu to see live status here.
        </div>
      </div>
    );
  }

  const stageIndex = STAGE_INDEX[order.status] ?? 0;
  const copy = STAGE_COPY[order.status] || STAGE_COPY.placed;
  const elapsedSec = Math.max(0, Math.floor((now - new Date(order.createdAt).getTime()) / 1000));
  const elapsedLabel = elapsedSec < 60 ? `${elapsedSec}s ago` : `${Math.floor(elapsedSec / 60)} min ago`;
  const placedAtLabel = new Date(order.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  if (isNew) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg, #FAF9F6)', color: 'var(--text, #1B1A17)' }}>
        <CustomerHeader title="Your order" tableNumber={order.table?.tableNumber} onBack={() => navigate(`/menu/${tableId}`)} />
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 18px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <WaitPicture stage={stageIndex} />
          <div>
            {order.token ? (
              <>
                <div style={{ color: 'var(--muted, #66625A)' }}>Your token</div>
                <div style={{ fontWeight: 700, fontSize: 56, lineHeight: 1.05 }}>#{order.token}</div>
                <div style={{ color: 'var(--muted, #66625A)' }}>Collect at the counter when this number is called · {copy.headline}</div>
              </>
            ) : (
              <>
                <div style={{ fontFamily: 'var(--font-head, inherit)', fontWeight: 500, fontSize: 30, lineHeight: 1.15 }}>{copy.headline}</div>
                <div style={{ color: 'var(--muted, #66625A)', marginTop: 4 }}>{copy.sub} Placed {placedAtLabel}, {elapsedLabel}.</div>
              </>
            )}
          </div>
          <Progress stage={stageIndex} />
          <BillLines rows={order.items.map((it) => [`${it.quantity} × ${it.name}`, formatCurrency(it.price * it.quantity)])} total={order.totalAmount} totalLabel="This order" />
        </div>
        <div style={{ flexShrink: 0, display: 'flex', gap: 12, padding: '12px 18px 22px', borderTop: '1px solid var(--border, #E9E6DF)' }}>
          <SecondButton onClick={() => navigate(`/menu/${tableId}`)}>Order more</SecondButton>
          <MainButton onClick={() => navigate(`/menu/${tableId}/bill`)} style={{ minHeight: 54 }}>View bill</MainButton>
        </div>
      </div>
    );
  }

  const card = { background: '#FFFFFF', border: '1px solid var(--border, #EDE6DC)', borderRadius: 16 };
  const btn = { flex: 1, height: 52, borderRadius: 12, fontSize: 16.5, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit' };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg, #FFFBF5)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
      <CustomerHeader title="Order status" tableNumber={order.table?.tableNumber} onBack={() => navigate(`/menu/${tableId}`)} />

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px 24px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ padding: '18px 20px', borderRadius: 16, background: 'var(--text, #1F1A17)', color: '#FFFFFF', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontSize: 13.5, color: 'var(--border-strong, #D6CCBF)' }}>{order.token ? 'Your token' : 'Right now'}</div>
            <div style={{ fontWeight: 700, fontSize: order.token ? 44 : 24, lineHeight: 1.15, marginTop: 4 }}>{order.token ? `#${order.token}` : copy.headline}</div>
            <div style={{ fontSize: 13.5, color: 'var(--border-strong, #D6CCBF)', marginTop: 4 }}>{order.token ? 'Collect at the counter when this number is called' : copy.sub}</div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontSize: 13, color: 'var(--border-strong, #D6CCBF)', display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
              <span style={{ width: 7, height: 7, borderRadius: 999, background: '#4ADE80' }} />Live
            </div>
            <div style={{ fontWeight: 600, fontSize: 17, marginTop: 4 }}>{elapsedLabel}</div>
          </div>
        </div>

        <OrderStatusTracker stageIndex={stageIndex} placedAt={placedAtLabel} />

        <div style={{ ...card, padding: '16px 18px' }}>
          <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text, #1F1A17)', marginBottom: 6 }}>Items in this order</div>
          {order.items.map((it, idx) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '7px 0', fontSize: 15, color: 'var(--text, #1F1A17)' }}>
              <span>
                {it.quantity}× {it.name}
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
