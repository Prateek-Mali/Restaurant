import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import collectService from '../../services/collectService';
import { CustomerHeader } from '../../components/layout/CustomerHeader';
import { D, MainButton, Progress, SecondButton, WaitPicture } from '../../components/tmc/Customer';
import { useIsNew } from '../../hooks/useLook';
import { body, card, field, h2, row, shell } from './Pickup';
import { Problem } from '../../components/Problem';
import { useAction } from '../../hooks/useAction';
import { useCopy } from '../../hooks/useCopy';
import { wrongLink } from '../../utils/apiMessage';
import { clock, niceDay } from '../../utils/bookingTime';
import { formatCurrency } from '../../utils/formatCurrency';
import { DONE, rememberOrder, STEP } from '../../utils/myOrders';

const STAGE = { sent: 0, confirmed: 0, cooking: 1, ready: 2, collected: 3 };

// The customer's private page (/collect/<secret code>) of an order to collect: pay by UPI, then see how it stands.
export function Collect() {
  const { code } = useParams();
  const navigate = useNavigate();
  const isNew = useIsNew();
  const [data, setData] = useState(null); // { restaurant, order, pay }, or { missing }, or { failed }
  const [utr, setUtr] = useState('');
  const [error, setError] = useState('');
  const { run, busy, problem } = useAction();
  const [copied, copy] = useCopy(data?.pay?.upiId);
  const [saved, saveLink] = useCopy(window.location.href);

  const get = () => collectService.getMine(code);
  function load() {
    setData(null);
    get().then(setData).catch((err) => setData(wrongLink(err) ? { missing: true } : { failed: true }));
  }
  useEffect(load, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  const restaurantId = data?.restaurant?.id;
  useEffect(() => { if (restaurantId) rememberOrder(restaurantId, code); }, [restaurantId, code]);

  const status = data?.order?.status;
  useEffect(() => {
    if (!status || DONE.includes(status)) return undefined;
    const timer = setInterval(() => get().then(setData).catch(() => {}), 20000);
    return () => clearInterval(timer);
  }, [status, code]); // eslint-disable-line react-hooks/exhaustive-deps

  function send(e) {
    e.preventDefault();
    if (!/^\d{12}$/.test(utr.replace(/\s/g, ''))) return setError('Enter the 12-digit number. It is in the payment details of your UPI app.');
    setError('');
    run(async () => { setData(await collectService.paid(code, utr)); window.scrollTo(0, 0); }, 'Not sent.');
  }

  const { restaurant: r, order: o, pay } = data || {};
  const [title, line] = STEP[status] || [];
  const menu = r && `/r/${r.id}/menu`;
  const paid = r && !['unpaid', 'cancelled'].includes(status);
  const p = { margin: 0 };
  const mut = { margin: 0, color: D.mut };

  return (
    <div style={shell}>
      {problem}
      {paid && isNew ? <WaitPicture stage={STAGE[status]} onBack={() => navigate(menu)} /> : <CustomerHeader title="Your order" onBack={() => navigate(menu || '/')} />}
      <div style={body}>
        {!data ? <p role="status" style={mut}>Loading order…</p>
          : data.failed ? <Problem onRetry={load} style={p}>Could not open your order. Check the internet and try again.</Problem>
          : data.missing ? <p style={p}>This order link is not valid. If you paid, please call the restaurant.</p>
          : (
            <>
              <div role="status">
                <h1 style={{ margin: 0, fontWeight: 700, letterSpacing: '-.01em', fontSize: 28, lineHeight: 1.15 }}>{title}</h1>
                {line && <p style={{ ...mut, marginTop: 6 }}>{line}</p>}
                {status === 'cancelled' && <p style={{ ...p, marginTop: 6 }}>{o.cancelReason}. {o.paid && 'If your money was taken, the restaurant returns it.'}</p>}
              </div>
              {paid && <Progress stage={STAGE[status]} accepted={status === 'confirmed'} last="Picked up" />}
              <div style={{ ...card, gap: 4 }}>
                <span style={mut}>Pickup</span>
                <strong style={{ fontSize: 22 }}>{clock(o.collectAt)}, {niceDay(o.collectAt)}</strong>
                {r.address && <span>{r.name}, {r.address}</span>}
              </div>
              {status === 'unpaid' && (
                <div style={card}>
                  {pay ? (
                    <>
                      <div style={{ ...row, alignItems: 'baseline' }}><h2 style={h2}>Pay by UPI</h2><strong className="amount" style={{ fontSize: 30 }}>{formatCurrency(o.totalAmount)}</strong></div>
                      <a className="on-phone" href={pay.link} style={{ display: 'grid', placeItems: 'center', minHeight: 56, borderRadius: 16, background: D.a, color: '#FFFFFF', fontSize: 18, fontWeight: 600, textDecoration: 'none' }}>Pay with UPI</a>
                      <p className="on-phone" style={mut}>Or scan this with another phone, or pay to the UPI ID.</p>
                      <p className="on-laptop" style={mut}>Scan this QR code with GPay, PhonePe or Paytm on your phone. The amount is already filled in.</p>
                      <img className="upi" src={pay.qr} width="200" height="200" alt="QR code to pay by UPI" />
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}><b style={{ overflowWrap: 'anywhere' }}>{pay.upiId}</b><SecondButton onClick={copy} style={{ width: 'auto', minHeight: 44, padding: '0 16px' }}>{copied ? 'Copied' : 'Copy UPI ID'}</SecondButton></div>
                    </>
                  ) : <p style={{ ...p, color: 'var(--accent-dark, #B91C1C)', fontWeight: 600 }}>It is too late to pay for this order. Please order again with a later time.</p>}
                  <form onSubmit={send} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12, borderTop: `1px solid ${D.line}`, paddingTop: 16 }}>
                    <h2 style={h2}>{pay ? 'After you have paid' : 'Already paid?'}</h2>
                    <label style={{ fontWeight: 600 }}>UPI payment number (UTR), 12 digits<input className="tmc-own" inputMode="numeric" autoComplete="off" maxLength={16} value={utr} onChange={(e) => { setUtr(e.target.value); setError(''); }} style={field} /></label>
                    <p style={mut}>Open the payment in GPay, PhonePe or Paytm to find it. The restaurant sees your order only after you send this.</p>
                    {error && <div role="alert" style={{ color: 'var(--accent-dark, #B91C1C)', fontWeight: 600 }}>{error}</div>}
                    <MainButton type="submit" disabled={busy()}>{busy() ? 'Sending…' : 'I have paid'}</MainButton>
                  </form>
                </div>
              )}
              <div style={{ ...card, gap: 0 }}>
                <h2 style={{ ...h2, paddingBottom: 6 }}>Dishes</h2>
                {o.items.map((i, n) => <div key={n} style={{ ...row, padding: '9px 0', borderBottom: `1px solid ${D.line}` }}><span style={{ overflowWrap: 'anywhere' }}>{i.quantity} × {i.name}</span><span>{formatCurrency(i.price * i.quantity)}</span></div>)}
                <div style={{ ...row, paddingTop: 12, fontSize: 18, fontWeight: 700 }}><span>Total</span><span>{formatCurrency(o.totalAmount)}</span></div>
                {o.note && <p style={{ ...p, marginTop: 10, overflowWrap: 'anywhere' }}>Note: {o.note}</p>}
                <p style={{ ...mut, marginTop: 10 }}>{o.name}, {o.phone}{o.billNo ? `. Bill ${o.billNo}` : ''}</p>
              </div>
              {['sent', 'confirmed'].includes(status) && (
                <div style={card}>
                  <h2 style={h2}>Need to cancel?</h2>
                  <p style={p}>Call the restaurant before cooking starts.</p>
                  {r.phone && <a href={`tel:${r.phone}`} style={{ display: 'grid', placeItems: 'center', minHeight: 52, borderRadius: 16, border: `1px solid ${D.bd}`, color: D.ink, fontSize: 17, fontWeight: 600, textDecoration: 'none' }}>Call {r.phone}</a>}
                </div>
              )}
              {status !== 'unpaid' && <MainButton onClick={() => navigate(menu)}>{DONE.includes(status) ? 'Order again' : 'Add more dishes'}</MainButton>}
              {!['unpaid', ...DONE].includes(status) && <p style={mut}>More dishes are a new bill: you pay only for the new ones.</p>}
              <div style={{ display: 'flex', gap: 10 }}>
                <SecondButton onClick={() => navigate(`/r/${r.id}/orders`)}>Your orders</SecondButton>
                {!DONE.includes(status) && <SecondButton onClick={saveLink}>{saved ? 'Link copied' : 'Copy order link'}</SecondButton>}
              </div>
            </>
          )}
      </div>
    </div>
  );
}
