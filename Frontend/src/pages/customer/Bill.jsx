import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import orderService from '../../services/orderService';
import paymentService from '../../services/paymentService';
import tableService from '../../services/tableService';
import { useSocket } from '../../hooks/useSocket';
import { CustomerHeader, initials } from '../../components/layout/CustomerHeader';
import { formatCurrency } from '../../utils/formatCurrency';
import { useIsNew } from '../../hooks/useLook';
import { MainButton } from '../../components/tmc/Customer';

const UNPAID_STATUSES = new Set(['placed', 'preparing', 'ready', 'served']);

export function Bill() {
  const { tableId } = useParams();
  const navigate = useNavigate();
  const socket = useSocket();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');
  const [justPaid, setJustPaid] = useState(false);
  const [restaurantName, setRestaurantName] = useState('');
  const [upiId, setUpiId] = useState(null);
  const [info, setInfo] = useState({}); // address, gstin, fssai for the printed bill
  const isNew = useIsNew();

  useEffect(() => {
    tableService
      .resolveTable(tableId)
      .then((t) => {
        setRestaurantName(t.restaurantName);
        setUpiId(t.upiId);
        setInfo(t);
      })
      .catch(() => {});
  }, [tableId]);

  function loadOrders() {
    return orderService.getOrdersByTable(tableId).then((allOrders) => {
      setOrders(allOrders.filter((o) => UNPAID_STATUSES.has(o.status)));
    });
  }

  useEffect(() => {
    loadOrders().finally(() => setLoading(false));
  }, [tableId]);

  useEffect(() => {
    if (!socket) return;
    socket.emit('join_table', tableId);

    function handleUpdate() {
      loadOrders();
    }

    // A split bill settles only some orders: show "paid" only when nothing is left.
    function handlePaymentUpdated() {
      orderService.getOrdersByTable(tableId).then((all) => {
        const open = all.filter((o) => UNPAID_STATUSES.has(o.status));
        setOrders(open);
        if (!open.length) {
          localStorage.removeItem(`order:${tableId}`);
          setJustPaid(true);
        }
      });
    }

    socket.on('order_status_updated', handleUpdate);
    socket.on('new_order', handleUpdate);
    socket.on('payment_updated', handlePaymentUpdated);
    return () => {
      socket.off('order_status_updated', handleUpdate);
      socket.off('new_order', handleUpdate);
      socket.off('payment_updated', handlePaymentUpdated);
    };
  }, [socket, tableId]);

  const grandTotal = orders.reduce((sum, o) => sum + o.totalAmount, 0);

  // TODO(payments): this is where the Razorpay checkout modal goes — see
  // docs/ADDING_PAYMENTS.md §4 Step 5. Today it just calls initiate, gets a 503
  // (no gateway keys configured), and shows the pay-at-counter fallback below.
  //
  // ⚠️ Note `orders[0]` — that's only the FIRST round of a multi-round tab. It's a
  // placeholder, NOT a pattern to build on. Wiring a real modal to it would charge
  // ₹350 on a ₹550 bill. Make the endpoint tab-scoped first, then pass `tableId`.
  //
  // Once verify succeeds, do NOT reset the UI here — the `payment_updated` socket
  // listener above already handles it.
  async function handlePay() {
    setPaying(true);
    setError('');
    try {
      await paymentService.initiatePayment(orders[0]._id, 'card');
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Online payment is not set up yet. Please pay at the counter — the staff will confirm it.'
      );
    } finally {
      setPaying(false);
    }
  }

  if (loading) {
    return <div style={{ minHeight: '100vh', background: 'var(--bg, #FFFBF5)', padding: 24, color: 'var(--muted, #6B6259)' }}>Loading bill…</div>;
  }

  if (justPaid) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: '0 36px', textAlign: 'center', background: 'var(--bg, #FFFBF5)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
        <div style={{ width: 76, height: 76, borderRadius: 999, background: 'var(--green-bg, #DCFCE7)', color: 'var(--green, #15803D)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 36, fontWeight: 700 }}>
          ✓
        </div>
        <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 700, fontSize: 22, color: 'var(--text, #1F1A17)' }}>Thank you!</div>
        <div style={{ fontSize: 14, color: 'var(--muted, #6B6259)', lineHeight: 1.5 }}>
          Your bill has been paid.
          <br />
          See you again soon{restaurantName ? ` at ${restaurantName}` : ''}.
        </div>
        <div
          onClick={() => {
            localStorage.removeItem(`order:${tableId}`);
            navigate(`/menu/${tableId}`);
          }}
          style={{ marginTop: 10, padding: '13px 26px', background: 'var(--text, #1F1A17)', color: '#fff', borderRadius: 12, fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}
        >
          Back to menu
        </div>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg, #FFFBF5)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
        <CustomerHeader title="Your bill" onBack={() => navigate(`/menu/${tableId}`)} />
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 40, textAlign: 'center', color: 'var(--muted, #6B6259)', fontSize: 13 }}>
          You don't have an open bill yet. Order something from the menu to get started.
        </div>
      </div>
    );
  }

  const tableNumber = orders[0].table?.tableNumber;
  // Menu prices include GST, so the total never changes; the bill only shows the split.
  // ponytail: flat 5% (standard restaurant rate); add a per-restaurant rate if a client needs 18%.
  // Round each tax half to paise, so taxable + CGST + SGST adds up to the total exactly.
  const halfTax = Math.round(((grandTotal - grandTotal / 1.05) / 2) * 100) / 100;
  const taxable = grandTotal - 2 * halfTax;

  const upiLink = upiId && `upi://pay?pa=${upiId}&pn=${encodeURIComponent(restaurantName || 'Restaurant')}&am=${grandTotal.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Table ${tableNumber} bill`)}`;
  if (isNew) {
    const mut = 'var(--muted, #57534B)';
    const rule = '1px solid #DDD9D0';
    const row = (l, r, i) => (
      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '4px 0' }}><span>{l}</span><span style={{ whiteSpace: 'nowrap' }}>{r}</span></div>
    );
    return (
      <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: '#FFFFFF', color: 'var(--text, #1B1A17)' }}>
        <style>{'@media print { .no-print { display: none !important; } }'}</style>
        <CustomerHeader title="Bill" tableNumber={tableNumber} onBack={() => navigate(`/menu/${tableId}/status`)} />
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 18px 18px' }}>
          <div style={{ background: 'var(--soft, #F5F3EE)', borderRadius: 16, padding: '20px 18px' }}>
            <div style={{ textAlign: 'center', color: mut, fontSize: 16 }}>
              {info.logoUrl && <img src={info.logoUrl} alt="" style={{ maxHeight: 52, maxWidth: 140, objectFit: 'contain', display: 'block', margin: '0 auto 6px' }} onError={(e) => (e.currentTarget.style.display = 'none')} />}
              <strong style={{ display: 'block', fontWeight: 700, letterSpacing: '-.01em', fontSize: 23, lineHeight: 1.2, color: 'var(--text, #1B1A17)' }}>{restaurantName}</strong>
              {info.address && <div>{info.address}</div>}
              {info.gstin && <div>GSTIN {info.gstin}</div>}
              {info.fssai && <div>FSSAI {info.fssai}</div>}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, color: mut, fontSize: 16, padding: '14px 0 10px', borderBottom: rule }}>
              <span>Table {tableNumber}, not paid yet</span>
              <span>{new Date().toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
            </div>
            <div style={{ padding: '10px 0', borderBottom: rule }}>
              {orders.flatMap((o) => o.items).map((it, i) => row(`${it.quantity} × ${it.name}`, formatCurrency(it.price * it.quantity), i))}
            </div>
            <div style={{ padding: '10px 0', color: mut }}>
              {row('Taxable value (SAC 996331)', formatCurrency(taxable), 't')}
              {row('CGST 2.5%', formatCurrency(halfTax), 'c')}
              {row('SGST 2.5%', formatCurrency(halfTax), 's')}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontWeight: 600, fontSize: 18 }}>Total</span>
              <strong style={{ fontSize: 28, lineHeight: 1.2 }}>{formatCurrency(grandTotal)}</strong>
            </div>
          </div>
          <p style={{ margin: '14px 4px 0', color: mut }}>After paying, show the screen to the staff.</p>
          {error && <p style={{ margin: '10px 4px 0', color: '#A3341F', fontWeight: 600 }}>{error}</p>}
        </div>
        <div className="no-print" style={{ flexShrink: 0, padding: '12px 18px 16px', borderTop: '1px solid var(--border, #E9E6DF)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {upiId ? (
            <>
              <MainButton price={grandTotal} onClick={() => (window.location.href = upiLink)}>Pay with UPI</MainButton>
              <span style={{ textAlign: 'center', color: mut, fontSize: 16 }}>Opens GPay, PhonePe or Paytm</span>
            </>
          ) : (
            <MainButton price={paying ? null : grandTotal} disabled={paying} onClick={handlePay}>{paying ? 'Processing…' : 'Pay now'}</MainButton>
          )}
          <button onClick={() => window.print()} style={{ font: 'inherit', fontWeight: 600, minHeight: 44, border: 0, background: 'transparent', color: 'var(--text, #1B1A17)', cursor: 'pointer' }}>Print bill</button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg, #FFFBF5)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
      <CustomerHeader title="Your bill" onBack={() => navigate(`/menu/${tableId}/status`)} />

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px 12px', boxSizing: 'border-box' }}>
        <style>{'@media print { .no-print { display: none !important; } }'}</style>
        <div style={{ background: '#FFFFFF', border: '1px solid var(--border, #EDE6DC)', borderRadius: 16, padding: '22px 20px', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ textAlign: 'center', paddingBottom: 16, borderBottom: '1px dashed var(--border, #E2D9CD)', fontSize: 13.5, color: 'var(--muted, #57534E)', lineHeight: 1.55 }}>
            {info.logoUrl ? (
              <img src={info.logoUrl} alt="" style={{ maxHeight: 52, maxWidth: 140, objectFit: 'contain' }} onError={(e) => (e.currentTarget.style.display = 'none')} />
            ) : (
              <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--accent, #DC2626)', color: '#fff', display: 'grid', placeItems: 'center', margin: '0 auto', fontWeight: 700, fontSize: 15 }}>
                {initials(restaurantName || 'R')}
              </div>
            )}
            <div style={{ fontWeight: 600, fontSize: 19, color: 'var(--text, #1F1A17)', marginTop: 8 }}>{restaurantName}</div>
            {info.address && <div>{info.address}</div>}
            {info.gstin && <div style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12.5, color: 'var(--muted, #6B6259)' }}>GSTIN: {info.gstin}</div>}
            {info.fssai && <div style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12.5, color: 'var(--muted, #6B6259)' }}>FSSAI: {info.fssai}</div>}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '12px 0', borderBottom: '1px dashed var(--border, #E2D9CD)', fontSize: 14.5, color: 'var(--muted, #57534E)' }}>
            <span>Table {tableNumber}</span>
            {/* The bill number is given when the cashier settles; it is on the printed bill. */}
            <span>Not paid yet · {new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
          </div>

          <div style={{ padding: '6px 0', borderBottom: '1px dashed var(--border, #E2D9CD)' }}>
            {orders.map((order, orderIdx) => (
              <div key={order._id}>
                {orders.length > 1 && <div style={{ fontSize: 12.5, color: 'var(--faint, #A8A29E)', margin: '10px 0 2px' }}>Round {orderIdx + 1}</div>}
                {order.items.map((it, idx) => (
                  <div key={idx} style={{ padding: '8px 0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 15.5, color: 'var(--text, #1F1A17)' }}>
                      <span>{it.name}</span>
                      <span style={{ fontWeight: 500 }}>{formatCurrency(it.price * it.quantity)}</span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--muted, #6B6259)', marginTop: 2 }}>
                      {it.quantity} × {formatCurrency(it.price)}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Menu prices include GST, so the total never changes; the bill only shows the split. */}
          <div style={{ padding: '12px 0', borderBottom: '1px solid var(--border, #EDE6DC)', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14.5, color: 'var(--muted, #57534E)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><span>Taxable value (SAC 996331)</span><span>{formatCurrency(taxable)}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><span>CGST (2.5%)</span><span>{formatCurrency(halfTax)}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><span>SGST (2.5%)</span><span>{formatCurrency(halfTax)}</span></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline', paddingTop: 14, fontWeight: 700, color: 'var(--text, #1F1A17)' }}>
            <span style={{ fontSize: 20 }}>Total</span>
            <span style={{ fontSize: 24 }}>{formatCurrency(grandTotal)}</span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--muted, #6B6259)', marginTop: 4 }}>GST included in menu prices.</div>
        </div>

        <button className="no-print" onClick={() => window.print()} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, margin: '14px auto 0', height: 44, padding: '0 16px', border: 0, background: 'transparent', fontSize: 15.5, color: 'var(--muted, #57534E)', cursor: 'pointer', fontFamily: 'inherit' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--muted, #57534E)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z" /></svg>
          Print bill
        </button>

        {error && <div style={{ marginTop: 14, fontSize: 14, color: 'var(--accent-dark, #B91C1C)', fontWeight: 500 }}>{error}</div>}
      </div>

      <div className="no-print" style={{ flexShrink: 0, padding: '14px 20px 28px', boxSizing: 'border-box', background: 'var(--bg, #FFFBF5)', borderTop: '1px solid var(--border, #EDE6DC)' }}>
        {upiId ? (
          // Free UPI deep link: opens GPay / PhonePe / Paytm with the amount filled in.
          // ponytail: no auto-confirm — the cashier marks it paid after seeing the money arrive.
          <>
            <a
              href={`upi://pay?pa=${upiId}&pn=${encodeURIComponent(restaurantName || 'Restaurant')}&am=${grandTotal.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Table ${tableNumber} bill`)}`}
              style={{ display: 'block', textDecoration: 'none', background: 'var(--accent, #DC2626)', color: '#fff', textAlign: 'center', padding: 16, borderRadius: 12, fontWeight: 600, fontSize: 17 }}
            >
              Pay {formatCurrency(grandTotal)} with UPI
            </a>
            <div style={{ marginTop: 8, fontSize: 13, color: 'var(--muted, #6B6259)', textAlign: 'center', lineHeight: 1.5 }}>
              Opens GPay, PhonePe or Paytm. UPI ID: <b>{upiId}</b>
              <br />
              After paying, show it to the staff. They will confirm your bill.
            </div>
          </>
        ) : (
        <div
          onClick={paying ? undefined : handlePay}
          style={{
            background: paying ? 'var(--border, #EDE6DC)' : 'var(--accent, #DC2626)',
            color: paying ? 'var(--muted, #6B6259)' : '#fff',
            textAlign: 'center',
            padding: 16,
            borderRadius: 12,
            fontWeight: 600,
            fontSize: 17,
            cursor: paying ? 'default' : 'pointer',
          }}
        >
          {paying ? 'Processing…' : `Pay now · ${formatCurrency(grandTotal)}`}
        </div>
        )}
      </div>
    </div>
  );
}
