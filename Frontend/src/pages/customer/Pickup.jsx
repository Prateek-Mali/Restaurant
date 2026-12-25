import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import collectService from '../../services/collectService';
import menuService from '../../services/menuService';
import reservationService from '../../services/reservationService';
import { CustomerHeader } from '../../components/layout/CustomerHeader';
import { Problem } from '../../components/Problem';
import { D, MainButton } from '../../components/tmc/Customer';
import { useCart } from '../../hooks/useCart';
import { apiMessage } from '../../utils/apiMessage';
import { clock, collectTimes, niceDay } from '../../utils/bookingTime';
import { formatCurrency } from '../../utils/formatCurrency';
import { withHappy } from '../../utils/happyHour';
import { DONE, myOrders } from '../../utils/myOrders';
import { usePlace } from '../../utils/outside';

export const shell = { minHeight: '100vh', background: 'var(--bg, #FFFBF5)', color: D.ink, fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontSize: 16, lineHeight: 1.45 };
export const body = { maxWidth: 560, margin: '0 auto', padding: '14px 18px 40px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 };
export const card = { background: '#FFFFFF', border: `1px solid ${D.line}`, borderRadius: 16, padding: 18, display: 'flex', flexDirection: 'column', gap: 14 };
export const field = { display: 'block', width: '100%', boxSizing: 'border-box', minHeight: 52, marginTop: 6, padding: '0 14px', border: `1.5px solid ${D.bd}`, borderRadius: 14, font: 'inherit', fontSize: 17, fontWeight: 500, background: '#FFFFFF', color: D.ink };
export const h2 = { margin: 0, fontSize: 20, fontWeight: 700 };
export const row = { display: 'flex', justifyContent: 'space-between', gap: 14 };
const label = { fontWeight: 600 };

// Ordering from outside, after the cart: who picks it up and when. Then the order's private page opens to pay (Collect.jsx).
export function Pickup() {
  const { id, restaurantId, cart: cartPage, menu } = usePlace();
  const navigate = useNavigate();
  const { lineList, subtotal, totalQuantity, reprice, clearCart } = useCart();
  const [info, setInfo] = useState(null);
  const [failed, setFailed] = useState(false);
  const [f, setF] = useState({ name: '', phone: '', at: '', note: '', agree: false });
  const [last, setLast] = useState(null); // this device's last order, when it is paid and not picked up yet
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: k === 'agree' ? e.target.checked : e.target.value }); setError(''); };

  function load() {
    setFailed(false);
    reservationService.publicInfo(restaurantId).then((i) => {
      setInfo(i);
      // Ordered here before: no need to type the name and number again. An order still coming also gives its time.
      const [code] = myOrders(restaurantId);
      if (code) collectService.getMine(code).then(({ order: o }) => {
        const coming = o.status !== 'unpaid' && !DONE.includes(o.status);
        const at = new Date(o.collectAt).getTime();
        if (coming) setLast(o);
        setF((now) => ({ ...now, name: now.name || o.name, phone: now.phone || o.phone, at: now.at || (coming && collectTimes(i).includes(at) ? String(at) : '') }));
      }).catch(() => {}); // then they type it
    }).catch(() => setFailed(true));
  }
  useEffect(load, [restaurantId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!lineList.length && !sending) return <Navigate to={menu} replace />;
  const times = info ? collectTimes(info) : [];

  async function send(e) {
    e.preventDefault();
    if (sending) return;
    if (!f.name.trim()) return setError('Enter your name.');
    if (!/^(\+?91|0)?[6-9]\d{9}$/.test(f.phone.replace(/[\s-]/g, ''))) return setError('Enter your 10-digit mobile number. The restaurant calls it to confirm.');
    if (!times.includes(Number(f.at))) return setError('Pick your pickup time.');
    if (!f.agree) return setError('Tick the box to accept the terms.');
    setSending(true);
    try {
      const items = lineList.map((l) => ({ menuItem: l.menuItem._id, quantity: l.quantity, variant: l.variant, addons: l.addons, note: l.note, price: l.price }));
      const code = await collectService.place(restaurantId, { name: f.name, phone: f.phone, collectAt: new Date(Number(f.at)).toISOString(), note: f.note, agree: true, items });
      clearCart(); // it is saved: the next order starts empty, so nothing is paid twice
      navigate(`/collect/${code}`, { replace: true });
    } catch (err) {
      if (err.response?.data?.code === 'PRICE_CHANGED') await menuService.getMenu(id).then((m) => reprice(withHappy(m))).catch(() => {}); // the total on screen becomes the real one
      setError(apiMessage(err, 'Not sent. Check the internet and try again.'));
      setSending(false);
    }
  }

  return (
    <div style={shell}>
      <CustomerHeader title="Pickup and payment" onBack={() => navigate(cartPage)} />
      <form style={body} onSubmit={send} noValidate>
        {failed && <Problem onRetry={load} style={{ margin: 0 }}>Could not load the pickup times. Check the internet and try again.</Problem>}
        {last && <div style={{ background: 'var(--amber-bg, #FEF3C7)', borderRadius: 14, padding: '12px 16px', fontWeight: 600 }}>You already paid {formatCurrency(last.totalAmount)} for your order at {clock(last.collectAt)}. This is a new bill: pay only {formatCurrency(subtotal)} now.</div>}
        <div style={card}>
          <h2 style={h2}>When will you pick it up?</h2>
          {info && !times.length ? <div role="alert" style={{ color: 'var(--accent-dark, #B91C1C)', fontWeight: 600 }}>The restaurant is closed for the next 12 hours. Please order later.</div> : (
            <label style={label}>Pickup time
              <select value={f.at} onChange={set('at')} disabled={!info} style={field}>
                <option value="">{info ? 'Pick a time' : 'Loading…'}</option>
                {times.map((t) => <option key={t} value={t}>{niceDay(t) === niceDay(Date.now()) ? 'Today' : 'Tomorrow'}, {clock(t)}</option>)}
              </select>
            </label>
          )}
          <label style={label}>Your name<input className="tmc-own" autoComplete="name" maxLength={60} value={f.name} onChange={set('name')} style={field} /></label>
          <label style={label}>Mobile number<input className="tmc-own" type="tel" autoComplete="tel" maxLength={16} value={f.phone} onChange={set('phone')} style={field} /></label>
          <div style={{ color: 'var(--muted, #57534B)', fontSize: 14 }}>Your name and number are used only for this order, your bill and visit rewards at this restaurant. To see or remove them, ask the restaurant.</div>
          <label style={label}>Note (optional)<input className="tmc-own" maxLength={200} placeholder="I may be 10 minutes late" value={f.note} onChange={set('note')} style={field} /></label>
        </div>
        <div style={card}>
          <h2 style={h2}>Before you pay</h2>
          <ul style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
            <li>You pay the full amount by UPI first.</li>
            <li>The restaurant checks your payment and calls you to confirm. Please answer the call.</li>
            <li>To cancel, call the restaurant before cooking starts. If your order is cancelled, the restaurant returns your money.</li>
          </ul>
          <label style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, fontWeight: 600, cursor: 'pointer' }}>
            <input type="checkbox" checked={f.agree} onChange={set('agree')} style={{ width: 24, height: 24, flexShrink: 0, accentColor: D.a }} />I accept these terms
          </label>
        </div>
        <div style={{ ...row, fontSize: 18, fontWeight: 700 }}><span>{totalQuantity} {totalQuantity === 1 ? 'item' : 'items'}, to pay</span><span>{formatCurrency(subtotal)}</span></div>
        {error && <div role="alert" style={{ color: 'var(--accent-dark, #B91C1C)', fontWeight: 600 }}>{error}</div>}
        <MainButton type="submit" disabled={sending || !times.length}>{sending ? 'Sending…' : `Go to payment, ${formatCurrency(subtotal)}`}</MainButton>
      </form>
    </div>
  );
}
