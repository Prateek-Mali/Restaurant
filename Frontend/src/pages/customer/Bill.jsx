import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import orderService from '../../services/orderService';
import paymentService from '../../services/paymentService';
import tableService from '../../services/tableService';
import { useSocket } from '../../hooks/useSocket';
import { CustomerHeader } from '../../components/layout/CustomerHeader';
import { formatCurrency } from '../../utils/formatCurrency';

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
    return <div style={{ minHeight: '100vh', background: '#FAF6F0', padding: 24, color: '#8C8073' }}>Loading bill…</div>;
  }

  if (justPaid) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: '0 36px', textAlign: 'center', background: '#FAF6F0', fontFamily: "'Public Sans', system-ui, sans-serif" }}>
        <div style={{ width: 76, height: 76, borderRadius: 999, background: '#DFF3E7', color: '#3F8F5F', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 36, fontWeight: 800 }}>
          ✓
        </div>
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 22, color: '#2B2420' }}>Thank you!</div>
        <div style={{ fontSize: 14, color: '#8C8073', lineHeight: 1.5 }}>
          Your bill has been paid.
          <br />
          See you again soon{restaurantName ? ` at ${restaurantName}` : ''}.
        </div>
        <div
          onClick={() => {
            localStorage.removeItem(`order:${tableId}`);
            navigate(`/menu/${tableId}`);
          }}
          style={{ marginTop: 10, padding: '13px 26px', background: '#2B2420', color: '#fff', borderRadius: 12, fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}
        >
          Back to menu
        </div>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#FAF6F0', fontFamily: "'Public Sans', system-ui, sans-serif" }}>
        <CustomerHeader title="Your bill" onBack={() => navigate(`/menu/${tableId}`)} />
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 40, textAlign: 'center', color: '#8C8073', fontSize: 13 }}>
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

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#FAF6F0', fontFamily: "'Public Sans', system-ui, sans-serif" }}>
      <CustomerHeader title="Your bill" onBack={() => navigate(`/menu/${tableId}/status`)} />

      <div style={{ flex: 1, overflowY: 'auto', padding: '0 20px 12px', boxSizing: 'border-box' }}>
        <style>{'@media print { .no-print { display: none !important; } }'}</style>
        <div style={{ textAlign: 'center', padding: '4px 0 12px', borderBottom: '1px dashed #E7DCCC', marginBottom: 10, fontSize: 12, color: '#5C5148', lineHeight: 1.5 }}>
          {info.logoUrl && <img src={info.logoUrl} alt="" style={{ maxHeight: 48, maxWidth: 140, objectFit: 'contain' }} onError={(e) => (e.currentTarget.style.display = 'none')} />}
          <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 16, color: '#2B2420' }}>{restaurantName}</div>
          {info.address && <div>{info.address}</div>}
          {info.gstin && <div>GSTIN: {info.gstin}</div>}
          {info.fssai && <div>FSSAI: {info.fssai}</div>}
          <div>
            {/* The bill number is given when the cashier settles; it is on the printed bill. */}
            Bill (not paid yet) · {new Date().toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
          </div>
        </div>
        <div style={{ fontSize: 12, color: '#8C8073', marginBottom: 8 }}>
          Table {tableNumber}{restaurantName ? ` · ${restaurantName}` : ''} · {orders.length} order{orders.length === 1 ? '' : 's'} this visit
        </div>

        {orders.map((order, orderIdx) => (
          <div key={order._id} style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#B3ABA1', textTransform: 'uppercase', letterSpacing: 0.4, margin: '10px 0 4px' }}>
              Round {orderIdx + 1}
            </div>
            {order.items.map((it, idx) => (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid #E7DCCC', fontSize: 13.5, color: '#2B2420' }}>
                <span>
                  {it.quantity}× {it.name}
                </span>
                <span style={{ color: '#8C8073' }}>{formatCurrency(it.price * it.quantity)}</span>
              </div>
            ))}
          </div>
        ))}

        <div style={{ marginTop: 16, padding: 16, background: '#F2EAE0', borderRadius: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#5C5148' }}>
              <div style={{ fontWeight: 700 }}>GST 5% on restaurant service (CGST 2.5% + SGST 2.5%), included in prices</div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Taxable value (SAC 996331)</span><span>{formatCurrency(taxable)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>CGST 2.5%</span><span>{formatCurrency(halfTax)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>SGST 2.5%</span><span>{formatCurrency(halfTax)}</span></div>
            </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 15, color: '#2B2420' }}>
            <span>Total (incl. GST)</span>
            <span>{formatCurrency(grandTotal)}</span>
          </div>
        </div>

        <div className="no-print" onClick={() => window.print()} style={{ marginTop: 12, textAlign: 'center', padding: 11, borderRadius: 12, border: '1px solid #E7DCCC', fontSize: 13, fontWeight: 700, color: '#2B2420', cursor: 'pointer' }}>
          Print / Save PDF
        </div>

        {error && <div style={{ marginTop: 14, fontSize: 13, color: '#C24A26', fontWeight: 600 }}>{error}</div>}
      </div>

      <div className="no-print" style={{ flexShrink: 0, padding: '14px 20px 28px', boxSizing: 'border-box', background: '#FAF6F0', borderTop: '1px solid #E7DCCC' }}>
        {upiId ? (
          // Free UPI deep link: opens GPay / PhonePe / Paytm with the amount filled in.
          // ponytail: no auto-confirm — the cashier marks it paid after seeing the money arrive.
          <>
            <a
              href={`upi://pay?pa=${upiId}&pn=${encodeURIComponent(restaurantName || 'Restaurant')}&am=${grandTotal.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Table ${tableNumber} bill`)}`}
              style={{ display: 'block', textDecoration: 'none', background: '#DE5B33', color: '#fff', textAlign: 'center', padding: 16, borderRadius: 14, fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 15 }}
            >
              Pay {formatCurrency(grandTotal)} with UPI
            </a>
            <div style={{ marginTop: 8, fontSize: 12, color: '#8C8073', textAlign: 'center', lineHeight: 1.45 }}>
              Opens GPay, PhonePe or Paytm. UPI ID: <b>{upiId}</b>
              <br />
              After paying, show it to the staff. They will confirm your bill.
            </div>
          </>
        ) : (
        <div
          onClick={paying ? undefined : handlePay}
          style={{
            background: paying ? '#E7DCCC' : '#DE5B33',
            color: paying ? '#8C8073' : '#fff',
            textAlign: 'center',
            padding: 16,
            borderRadius: 14,
            fontFamily: 'Manrope, sans-serif',
            fontWeight: 800,
            fontSize: 15,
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
