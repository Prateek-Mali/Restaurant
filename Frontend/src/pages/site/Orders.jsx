import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Problem } from '../../components/Problem';
import { SitePage } from '../../components/site/SitePage';
import collectService from '../../services/collectService';
import reservationService from '../../services/reservationService';
import { clock, niceDay } from '../../utils/bookingTime';
import { formatCurrency } from '../../utils/formatCurrency';
import { DONE, forgetOrders, myOrders, STEP } from '../../utils/myOrders';

// The customer's orders to collect made in this browser (/r/<restaurant id>/orders): now, then past ones.
export function Orders() {
  const { restaurantId: id } = useParams();
  const [orders, setOrders] = useState(null); // [{ code, restaurant, order, pay }]
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState('');
  useEffect(() => { reservationService.publicInfo(id).then((i) => setName(i.name)).catch(() => {}); }, [id]);

  async function load() {
    const all = await Promise.all(myOrders(id).map((code) => collectService.getMine(code)
      .then((d) => ({ code, ...d }))
      .catch((err) => (err.response?.status === 404 ? null : 'failed')))); // 404: never paid, removed after a week
    setFailed(all.includes('failed'));
    if (!all.includes('failed')) setOrders(all.filter(Boolean));
  }
  useEffect(() => { setOrders(null); load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const late = (o) => o.order.status === 'unpaid' && !o.pay; // too late to pay for it
  const past = (orders || []).filter((o) => DONE.includes(o.order.status) || late(o));
  const now = (orders || []).filter((o) => !past.includes(o));
  const waiting = now.length > 0;
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, [waiting, id]); // eslint-disable-line react-hooks/exhaustive-deps

  function clear() {
    if (!window.confirm('Remove your past orders from this device? You cannot open them here again.')) return;
    forgetOrders(id, past.map((o) => o.code));
    setOrders(now);
  }

  const cards = (list) => (
    <ul className="mine">
      {list.map((o) => (
        <li key={o.code}>
          <Link className="sheet" to={`/collect/${o.code}`}>
            <h3>{late(o) ? 'Not paid' : STEP[o.order.status][0]}</h3>
            <p>{o.order.items.map((i) => `${i.quantity} × ${i.name}`).join(', ')}</p>
            <p>Collect {niceDay(o.order.collectAt)}, {clock(o.order.collectAt)}</p>
            <p><b>{formatCurrency(o.order.totalAmount)}</b>{o.order.billNo ? `, bill ${o.order.billNo}` : ''}</p>
            <span className="open">{o.order.status === 'unpaid' && !late(o) ? 'Pay now' : 'Open order'}</span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <SitePage id={id} name={name || orders?.[0]?.restaurant.name}>
      <section className="page band">
        <div className="wrap">
          <h1>Your orders</h1>
          {failed && <Problem onRetry={load} style={{ marginTop: 32 }}>Could not load your orders. Check the internet and try again.</Problem>}
          {!orders ? !failed && <p className="lead" role="status">Loading…</p> : (
            <>
              {now.length > 0 && <><h2 className="part">Now</h2>{cards(now)}</>}
              {past.length > 0 && <><h2 className="part">Past orders</h2>{cards(past)}</>}
              {!orders.length && <p className="lead">No orders on this device yet.</p>}
              <div className="acts part">
                <Link className="btn" to={`/r/${id}/menu`}>{orders.length ? 'New order' : 'See the menu'}</Link>
                {past.length > 0 && <button type="button" className="btn line" onClick={clear}>Clear past orders</button>}
              </div>
              {orders.length > 0 && <p className="note">Only orders made on this device show here.</p>}
            </>
          )}
        </div>
      </section>
    </SitePage>
  );
}
