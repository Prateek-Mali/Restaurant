import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import orderService from '../../services/orderService';
import tableService from '../../services/tableService';
import { useSocket } from '../../hooks/useSocket';
import { CustomerHeader, initials } from '../../components/layout/CustomerHeader';
import { rateOf, taxLines, taxNote } from '../../utils/gst';
import { receiptText } from '../../utils/receipt';
import { formatCurrency } from '../../utils/formatCurrency';
import { PayByUpi } from '../../components/customer/PayByUpi';
import { useIsNew } from '../../hooks/useLook';
import { UNPAID_STATUSES } from '../../hooks/useActiveOrder';
import { Problem } from '../../components/Problem';
import { apiMessage } from '../../utils/apiMessage';
import { TapTips } from '../../components/customer/TapTips';
import { MainButton } from '../../components/tmc/Customer';

export function Bill() {
  const { tableId } = useParams();
  const navigate = useNavigate();
  const socket = useSocket();

  const [orders, setOrders] = useState([]);
  const [phone, setPhone] = useState(''); // this phone's own checked number
  const [loading, setLoading] = useState(true);
  const [justPaid, setJustPaid] = useState(false);
  const [receipt, setReceipt] = useState(null); // { billNo, payable, paidAt } from the server, for 10 minutes
  const [restaurantName, setRestaurantName] = useState('');
  const [upiId, setUpiId] = useState(null);
  const [info, setInfo] = useState({}); // address, gstin, fssai for the printed bill
  const [failed, setFailed] = useState(''); // the orders did not load
  const [noInfo, setNoInfo] = useState(false); // the restaurant's name and UPI ID did not load
  const cameRef = useRef(''); // still known after paying, when the orders are gone
  const missedPayment = useRef(false); // a payment came in, but loading after it failed
  const isNew = useIsNew();

  function loadInfo() {
    setNoInfo(false);
    tableService
      .resolveTable(tableId)
      .then((t) => {
        setRestaurantName(t.restaurantName);
        setUpiId(t.upiId);
        setInfo(t);
      })
      .catch(() => setNoInfo(true));
  }
  useEffect(loadInfo, [tableId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadOrders(payment) {
    const paid = payment === true || missedPayment.current;
    try {
      const { orders: all, me } = await orderService.getTableOrders(tableId);
      setPhone(me?.guestPhone || '');
      setReceipt(me?.paid || null);
      const open = all.filter((o) => UNPAID_STATUSES.has(o.status));
      setOrders(open);
      setFailed('');
      missedPayment.current = false;
      // A split bill settles only some orders: show "paid" only when nothing is left.
      if ((paid || me?.paid) && !open.length) {
        localStorage.removeItem(`order:${tableId}`);
        setJustPaid(true);
      }
    } catch (err) {
      missedPayment.current = paid;
      setFailed(apiMessage(err, 'Could not load your bill. Check the internet and try again, or ask at the counter.'));
    }
  }

  useEffect(() => {
    loadOrders().finally(() => setLoading(false));
  }, [tableId]);

  useEffect(() => {
    if (!socket) return;
    socket.emit('join_table', tableId);

    const handlePaymentUpdated = () => loadOrders(true);
    socket.on('order_status_updated', loadOrders);
    socket.on('new_order', loadOrders);
    socket.on('payment_updated', handlePaymentUpdated);
    return () => {
      socket.off('order_status_updated', loadOrders);
      socket.off('new_order', loadOrders);
      socket.off('payment_updated', handlePaymentUpdated);
    };
  }, [socket, tableId]);

  function retry() {
    if (failed) loadOrders();
    if (noInfo) loadInfo();
  }

  const came = orders.length ? new Date(Math.min(...orders.map((o) => new Date(o.offlineAt || o.createdAt)))).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : cameRef.current;
  cameRef.current = came;
  const grandTotal = orders.reduce((sum, o) => sum + o.totalAmount, 0);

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
          Your bill has been paid.{came && ` You came at ${came}.`}
          <br />
          See you again soon{restaurantName ? ` at ${restaurantName}` : ''}.
        </div>
        {receipt && (
          <div style={{ padding: '14px 20px', borderRadius: 12, border: '1px solid var(--border, #EDE6DC)', background: '#fff', color: 'var(--text, #1F1A17)', fontSize: 14, lineHeight: 1.6 }}>
            <strong style={{ fontSize: 17 }}>{receiptText(receipt)}</strong>
            <br />
            Paid at {new Date(receipt.paidAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Staff can check this number in Bills.
          </div>
        )}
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
          {failed ? <Problem onRetry={retry}>{failed}</Problem> : "You don't have an open bill yet. Order something from the menu to get started."}
        </div>
      </div>
    );
  }

  const problems = (
    <div className="no-print">
      {failed && <Problem onRetry={retry}>{failed} This bill may be old.</Problem>}
      {noInfo && <Problem onRetry={retry}>Could not load the restaurant&apos;s name and UPI. Try again, or pay at the counter.</Problem>}
    </div>
  );
  const tableNumber = orders[0].table?.tableNumber;
  // Menu prices include GST, so the total never changes; the bill only shows the split.
  const taxes = !info.tableId ? [] : taxLines(grandTotal, rateOf(info));
  const noTax = taxNote(info.gstin, rateOf(info));

  // Business UPI ID on a phone: one tap opens the UPI app. The QR code comes into view too, for when that does not work.
  function showPay() {
    const box = document.getElementById('pay');
    box?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const app = box?.querySelector('a[href^="upi:"]');
    if (app?.offsetParent) app.click(); // hidden on a laptop: it has no UPI app
  }
  const payBox = upiId && (
    <section id="pay" className="no-print" style={{ padding: '22px 4px 8px' }}>
      <h2 style={{ margin: '0 0 12px', fontSize: 22, fontWeight: 700, color: 'var(--text, #1B1A17)' }}>Pay {formatCurrency(grandTotal)} by UPI</h2>
      <PayByUpi tableId={tableId} upiId={upiId} amount={grandTotal} />
      <p style={{ margin: '14px 0 0', fontSize: 16, fontWeight: 600, color: 'var(--text, #1B1A17)' }}>After paying, show the payment to the staff. They confirm your bill.</p>
    </section>
  );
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
          {problems}
          <div style={{ background: 'var(--soft, #F5F3EE)', borderRadius: 16, padding: '20px 18px' }}>
            <div style={{ textAlign: 'center', color: mut, fontSize: 16 }}>
              {info.logoUrl && <img src={info.logoUrl} alt="" style={{ maxHeight: 52, maxWidth: 140, objectFit: 'contain', display: 'block', margin: '0 auto 6px' }} onError={(e) => (e.currentTarget.style.display = 'none')} />}
              <strong style={{ display: 'block', fontWeight: 700, letterSpacing: '-.01em', fontSize: 23, lineHeight: 1.2, color: 'var(--text, #1B1A17)' }}>{restaurantName}</strong>
              {info.address && <div>{info.address}</div>}
              {info.gstin && <div>GSTIN {info.gstin}</div>}
              {info.fssai && <div>FSSAI {info.fssai}</div>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 10px', color: mut, fontSize: 16, padding: '14px 0 10px', borderBottom: rule }}>
              <span>Table {tableNumber}, not paid yet</span>
              <span>{new Date().toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
              <span>Came {came}</span>
              {phone && <span>Mobile {phone}</span>}
            </div>
            <div style={{ padding: '10px 0', borderBottom: rule }}>
              {orders.flatMap((o) => o.items).map((it, i) => row(`${it.quantity} × ${it.name}`, formatCurrency(it.price * it.quantity), i))}
            </div>
            <div style={{ padding: '10px 0', color: mut }}>
              {taxes.map(([name, amount]) => row(name, formatCurrency(amount), name))}
              {noTax}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontWeight: 600, fontSize: 18 }}>Total</span>
              <strong style={{ fontSize: 28, lineHeight: 1.2 }}>{formatCurrency(grandTotal)}</strong>
            </div>
          </div>
          {payBox}
        </div>
        <div className="no-print" style={{ flexShrink: 0, padding: '12px 18px 16px', borderTop: '1px solid var(--border, #E9E6DF)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {upiId ? (
            <><MainButton tip="pay" price={grandTotal} onClick={showPay}>Pay by UPI</MainButton><TapTips tableId={tableId} tips={['pay']} /></>
          ) : (
            <p style={{ margin: 0, padding: '10px 0', textAlign: 'center', fontWeight: 600, fontSize: 18 }}>Please pay {formatCurrency(grandTotal)} at the counter</p>
          )}
          <button onClick={() => window.print()} style={{ font: 'inherit', fontWeight: 600, minHeight: 44, border: 0, background: 'transparent', color: 'var(--text, #1B1A17)', cursor: 'pointer' }}>Print bill</button>
        </div>
      </div>
    );
  }

  const mono = { fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12.5, color: 'var(--muted, #6B6259)' };
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg, #FFFBF5)', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
      <CustomerHeader title="Your bill" onBack={() => navigate(`/menu/${tableId}/status`)} />

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px 12px', boxSizing: 'border-box' }}>
        {problems}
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
            {info.gstin && <div style={mono}>GSTIN: {info.gstin}</div>}
            {info.fssai && <div style={mono}>FSSAI: {info.fssai}</div>}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 10px', padding: '12px 0', borderBottom: '1px dashed var(--border, #E2D9CD)', fontSize: 14.5, color: 'var(--muted, #57534E)' }}>
            <span>Table {tableNumber}</span>
            {/* The bill number is given when the cashier settles; it is on the printed bill. */}
            <span>Not paid yet · {new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
            <span>Came {came}</span>
            {phone && <span>Mobile {phone}</span>}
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
            {noTax}
            {taxes.map(([label, amount]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><span>{label}</span><span>{formatCurrency(amount)}</span></div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline', paddingTop: 14, fontWeight: 700, color: 'var(--text, #1F1A17)' }}>
            <span style={{ fontSize: 20 }}>Total</span>
            <span style={{ fontSize: 24 }}>{formatCurrency(grandTotal)}</span>
          </div>
          {taxes.length > 0 && <div style={{ fontSize: 12.5, color: 'var(--muted, #6B6259)', marginTop: 4 }}>GST included in menu prices.</div>}
        </div>

        <button className="no-print" onClick={() => window.print()} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, margin: '14px auto 0', height: 44, padding: '0 16px', border: 0, background: 'transparent', fontSize: 15.5, color: 'var(--muted, #57534E)', cursor: 'pointer', fontFamily: 'inherit' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--muted, #57534E)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z" /></svg>
          Print bill
        </button>
        {payBox}
      </div>

      <div className="no-print" style={{ flexShrink: 0, padding: '14px 20px 28px', boxSizing: 'border-box', background: 'var(--bg, #FFFBF5)', borderTop: '1px solid var(--border, #EDE6DC)' }}>
        {upiId ? (
          <button type="button" onClick={showPay} style={{ display: 'block', width: '100%', border: 0, cursor: 'pointer', fontFamily: 'inherit', background: 'var(--accent, #DC2626)', color: '#fff', padding: 16, borderRadius: 12, fontWeight: 600, fontSize: 17 }}>
            Pay {formatCurrency(grandTotal)} by UPI
          </button>
        ) : (
          <div style={{ textAlign: 'center', padding: '10px 0', fontWeight: 600, fontSize: 17, color: 'var(--text, #1F1A17)' }}>Please pay {formatCurrency(grandTotal)} at the counter</div>
        )}
      </div>
    </div>
  );
}
