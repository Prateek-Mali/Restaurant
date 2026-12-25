import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import collectService from '../../services/collectService';
import { apiMessage } from '../../utils/apiMessage';
import { clock, collectTimes, niceDay } from '../../utils/bookingTime';
import { formatCurrency } from '../../utils/formatCurrency';
import { DONE, myOrders } from '../../utils/myOrders';
import { DishNote } from '../customer/DishNote';
import { Steps } from './DishCard';

// The customer's dishes, name, mobile, collection time and the terms. Then their private page opens to pay (pages/customer/Collect.jsx).
export function CollectForm({ restaurantId, info, cart, onBack, onStale }) {
  const navigate = useNavigate();
  const [f, setF] = useState({ name: '', phone: '', at: '', note: '', agree: false });
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [last, setLast] = useState(null); // this device's last order, when it is paid and not collected yet
  const times = collectTimes(info);
  // Ordered here before: no need to type the name and number again. An order still coming also gives its time.
  useEffect(() => {
    const [code] = myOrders(restaurantId);
    if (code) collectService.getMine(code).then(({ order: o }) => {
      const coming = o.status !== 'unpaid' && !DONE.includes(o.status);
      const at = new Date(o.collectAt).getTime();
      if (coming) setLast(o);
      setF((now) => ({ ...now, name: now.name || o.name, phone: now.phone || o.phone, at: now.at || (coming && collectTimes(info).includes(at) ? String(at) : '') }));
    }).catch(() => {}); // then they type it
  }, [restaurantId]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => { setF({ ...f, [k]: k === 'agree' ? e.target.checked : e.target.value }); setError(''); };

  async function send(e) {
    e.preventDefault();
    if (sending) return;
    if (!f.name.trim()) return setError('Enter your name.');
    if (!/^(\+?91|0)?[6-9]\d{9}$/.test(f.phone.replace(/[\s-]/g, ''))) return setError('Enter your 10-digit mobile number. The restaurant calls it to confirm.');
    if (!times.includes(Number(f.at))) return setError('Pick when you will collect.');
    if (!f.agree) return setError('Tick the box to accept the terms.');
    setSending(true);
    try {
      const items = cart.lineList.map((l) => ({ menuItem: l.menuItem._id, quantity: l.quantity, variant: l.variant, addons: l.addons, note: l.note, price: l.price }));
      const code = await collectService.place(restaurantId, { name: f.name, phone: f.phone, collectAt: new Date(Number(f.at)).toISOString(), note: f.note, agree: true, items });
      cart.clearCart(); // it is saved: the next order starts empty, so nothing is paid twice
      navigate(`/collect/${code}`, { replace: true });
    } catch (err) {
      setError(apiMessage(err, 'Not sent. Check the internet and try again.'));
      if (err.response?.data?.code === 'PRICE_CHANGED') onStale();
      setSending(false);
    }
  }

  return (
    <form className="booking order" onSubmit={send} noValidate>
      <div className="sheet">
        <h2>Your order</h2>
        <ul className="lines">
          {cart.lineList.map((l) => (
            <li key={l.key}>
              <span>{l.label}<DishNote dish={l.label} value={l.note} onChange={(text) => cart.setNote(l.key, text)} /></span>
              <Steps name={l.label} n={l.quantity} onLess={() => cart.decItem(l.key)} onMore={() => cart.incItem(l.key)} />
              <b>{formatCurrency(l.price * l.quantity)}</b>
            </li>
          ))}
          <li className="sum"><span>Total to pay</span><b>{formatCurrency(cart.subtotal)}</b></li>
        </ul>
        {last && <p className="new">You already paid {formatCurrency(last.totalAmount)} for your order at {clock(last.collectAt)}. This is a new bill: pay only {formatCurrency(cart.subtotal)} now.</p>}
        <button type="button" className="btn line" onClick={onBack}>Add more dishes</button>
      </div>
      <div className="sheet">
        <h2>Your details</h2>
        <label>Your name<input className="tmc-own" autoComplete="name" maxLength={60} value={f.name} onChange={set('name')} /></label>
        <label>Mobile number<input className="tmc-own" type="tel" autoComplete="tel" maxLength={16} value={f.phone} onChange={set('phone')} /></label>
        {times.length > 0 ? (
          <label>When will you collect?
            <select value={f.at} onChange={set('at')}>
              <option value="">Pick a time</option>
              {times.map((t) => <option key={t} value={t}>{niceDay(t) === niceDay(Date.now()) ? 'Today' : 'Tomorrow'}, {clock(t)}</option>)}
            </select>
          </label>
        ) : <p className="err">The restaurant is closed for the next 12 hours. Please order later.</p>}
        <label>Note (optional)<input className="tmc-own" maxLength={200} placeholder="Less spicy, I may be 10 minutes late" value={f.note} onChange={set('note')} /></label>
        <div>
          <h3>Terms</h3>
          <ol className="terms">
            <li>You pay the full amount by UPI first.</li>
            <li>The restaurant checks your payment and calls you. Your order is confirmed only after that, so please answer the call.</li>
            <li>If the restaurant cannot make your order, it returns your money.</li>
            <li>To change or cancel, call the restaurant before cooking starts.</li>
          </ol>
        </div>
        <label className="tick"><input type="checkbox" checked={f.agree} onChange={set('agree')} />I accept these terms</label>
        {error && <div className="err" role="alert">{error}</div>}
        <button className="btn" aria-disabled={sending || !times.length} disabled={!times.length}>{sending ? 'Sending…' : `Go to payment, ${formatCurrency(cart.subtotal)}`}</button>
      </div>
    </form>
  );
}
