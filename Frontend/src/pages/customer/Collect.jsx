import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import collectService from '../../services/collectService';
import { SitePage } from '../../components/site/SitePage';
import { Problem } from '../../components/Problem';
import { useAction } from '../../hooks/useAction';
import { useCopy } from '../../hooks/useCopy';
import { wrongLink } from '../../utils/apiMessage';
import { clock, niceDay } from '../../utils/bookingTime';
import { formatCurrency } from '../../utils/formatCurrency';
import { DONE, rememberOrder, STEP } from '../../utils/myOrders';

// The customer's private page (/collect/<secret code>) of an order to collect: pay by UPI, then see how it stands.
export function Collect() {
  const { code } = useParams();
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
  const call = r?.phone && <a href={`tel:${r.phone}`}>{r.phone}</a>;

  return (
    <SitePage id={r?.id} name={r?.name}>
      {problem}
      <section className="page band">
        <div className="wrap">
          <h1>Your order</h1>
          {r && <p className="lead"><Link className="pill" to={`/r/${r.id}/orders`}>All your orders</Link></p>}
          {!data ? <p className="lead">Loading…</p>
            : data.failed ? <Problem onRetry={load} style={{ marginTop: 32 }}>Could not open your order. Check the internet and try again.</Problem>
            : data.missing ? <p className="lead">This order link is not valid. If you paid, please call the restaurant.</p>
            : (
              <div className="booking order">
                <div className="sheet">
                  <div role="status">
                    <h2>{title}</h2>
                    {line && <p style={{ marginTop: 12 }}>{line}</p>}
                    {status === 'cancelled' && <p style={{ marginTop: 12 }}>{o.cancelReason}. {o.paid && 'If your money was taken, the restaurant returns it.'}</p>}
                  </div>
                  {status === 'unpaid' && (
                    <>
                      {pay ? (
                        <>
                          <p className="amount">{formatCurrency(o.totalAmount)}</p>
                          <a className="btn on-phone" href={pay.link}>Pay with UPI</a>
                          <p className="on-phone">Or scan this with another phone, or pay to the UPI ID.</p>
                          <p className="on-laptop">Scan this QR code with GPay, PhonePe or Paytm on your phone. The amount is already filled in.</p>
                          <img className="upi" src={pay.qr} width="200" height="200" alt="QR code to pay by UPI" />
                          <div className="acts"><b>{pay.upiId}</b><button type="button" className="pill" onClick={copy}>{copied ? 'Copied' : 'Copy UPI ID'}</button></div>
                        </>
                      ) : <p className="err">It is too late to pay for this order. Please order again with a later time.</p>}
                      <form className="after" onSubmit={send} noValidate>
                        <h3>{pay ? 'After you have paid' : 'Already paid?'}</h3>
                        <label>UPI payment number (UTR), 12 digits<input className="tmc-own" inputMode="numeric" autoComplete="off" maxLength={16} value={utr} onChange={(e) => { setUtr(e.target.value); setError(''); }} /></label>
                        <p>Open the payment in GPay, PhonePe or Paytm to find it. The restaurant sees your order only after you send this.</p>
                        {error && <div className="err" role="alert">{error}</div>}
                        <button className="btn" disabled={busy()}>{busy() ? 'Sending…' : 'I have paid'}</button>
                      </form>
                    </>
                  )}
                  {status !== 'unpaid' && call && <p>Any question? Call {call}.</p>}
                  {!['unpaid', ...DONE].includes(status) && (
                    <div className="after">
                      <h3>Want something more?</h3>
                      <p>Order it as a new bill. You pay only for the new dishes, and the restaurant sees both orders are yours.</p>
                      <Link className="btn" to={`/r/${r.id}/menu`}>Add more dishes</Link>
                    </div>
                  )}
                  {DONE.includes(status) && <Link className="btn" to={`/r/${r.id}/menu`}>Order again</Link>}
                </div>
                <div className="sheet">
                  <h3>Collect {niceDay(o.collectAt)}, {clock(o.collectAt)}</h3>
                  {r.address && <p>{r.address}</p>}
                  <ul className="lines">
                    {o.items.map((i, n) => <li key={n}><span>{i.quantity} × {i.name}</span><b>{formatCurrency(i.price * i.quantity)}</b></li>)}
                    <li className="sum"><span>Total</span><b>{formatCurrency(o.totalAmount)}</b></li>
                  </ul>
                  {o.note && <p>Note: {o.note}</p>}
                  <p>{o.name}, {o.phone}{o.billNo ? `. Bill ${o.billNo}` : ''}</p>
                  {!DONE.includes(status) && <><p>Keep this page's link. It opens your order again, also on another phone.</p><button type="button" className="btn line" onClick={saveLink}>{saved ? 'Link copied' : 'Copy link'}</button></>}
                </div>
              </div>
            )}
        </div>
      </section>
    </SitePage>
  );
}
