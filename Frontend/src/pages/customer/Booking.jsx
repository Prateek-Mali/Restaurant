import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import reservationService from '../../services/reservationService';
import { Room } from '../../components/site/Room';
import { Petals, SitePage } from '../../components/site/SitePage';
import { Problem } from '../../components/Problem';
import { useAction } from '../../hooks/useAction';
import { wrongLink } from '../../utils/apiMessage';
import { clock, niceDay, people } from '../../utils/bookingTime';

const TITLE = {
  requested: ['Request sent', 'The restaurant will call you to confirm. This page shows when it is confirmed.'],
  booked: ['Booking confirmed', 'See you then.'],
  seated: ['You are seated', 'Enjoy your meal.'],
  cancelled: ['Booking cancelled', ''],
  noshow: ['Booking closed', 'Please call the restaurant if this is wrong.'],
};

// The customer's private page (/booking/<secret code>): see the booking and cancel it.
export function Booking() {
  const { code } = useParams();
  const justSent = useLocation().state?.sent;
  const [data, setData] = useState(null); // { restaurant, booking }, or { missing }, or { failed }
  const [plan, setPlan] = useState(null);
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState(false);
  const { run, busy, problem } = useAction();

  const get = () => reservationService.publicBooking(code);
  function load() {
    setData(null);
    get().then(setData).catch((err) => setData(wrongLink(err) ? { missing: true } : { failed: true }));
  }
  useEffect(load, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  const b = data?.booking;
  const status = b?.status;
  // While waiting, look every 30 s whether the restaurant has answered.
  useEffect(() => {
    if (status !== 'requested') return undefined;
    const timer = setInterval(() => get().then(setData).catch(() => {}), 30000);
    return () => clearInterval(timer);
  }, [status, code]); // eslint-disable-line react-hooks/exhaustive-deps

  // The map is an extra: without it the page still says everything.
  const table = b?.table;
  useEffect(() => {
    if (table) reservationService.publicTables(data.restaurant.id, b.at).then(setPlan).catch(() => {});
  }, [table?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = () => run(async () => {
    await reservationService.publicBookingCancel(code);
    setData({ ...data, booking: { ...b, status: 'cancelled' } });
  }, 'Not cancelled.');

  const copy = () => navigator.clipboard.writeText(window.location.href).then(() => setCopied(true), () => {});
  const live = ['requested', 'booked'].includes(status);
  const [title, line] = TITLE[status] || [];

  return (
    <SitePage id={data?.restaurant?.id} name={data?.restaurant?.name}>
      {problem}
      <section className="page band">
        <div className="wrap">
          <h1>Your booking</h1>
          {justSent && live && <Petals count={60} />}
          {!data ? <p className="lead">Loading…</p>
            : data.failed ? <Problem onRetry={load} style={{ marginTop: 32 }}>Could not open your booking. Check the internet and try again.</Problem>
            : data.missing ? <p className="lead">This booking link is not valid. Please call the restaurant.</p>
            : (
              <div className="booking">
                <div className="sheet when" role="status">
                  <h3>{title}, {b.name}</h3>
                  <p>{table && `Table ${table.tableNumber}, ${table.seats} seats. `}{niceDay(b.at)} at {clock(b.at)}, for {people(b.people)}.</p>
                  {line && <p>{line}</p>}
                  <div className="acts">
                    {!live ? <Link className="btn" to={`/book/${data.restaurant.id}`}>Book again</Link>
                      : sure ? <><button type="button" className="btn" disabled={busy()} onClick={cancel}>{busy() ? 'Cancelling…' : 'Yes, cancel booking'}</button><button type="button" className="btn line" onClick={() => setSure(false)}>Keep it</button></>
                      : <button type="button" className="btn line" onClick={() => setSure(true)}>Cancel booking</button>}
                  </div>
                </div>
                {live && (
                  <div className="sheet who">
                    <h3>Keep this link</h3>
                    <p>It opens this page again, to see or cancel your booking. Anyone who has it can cancel, so share it only with your group.</p>
                    <input className="tmc-own" readOnly aria-label="Your private link" value={window.location.href} onFocus={(e) => e.target.select()} />
                    <button type="button" className="btn line" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button>
                  </div>
                )}
                {plan && <div className="map"><Room room={plan.room} tables={plan.tables} stateOf={(t) => (live && t._id === table?._id ? 'mine' : t.booked && t._id !== table?._id ? 'booked' : 'free')} /></div>}
              </div>
            )}
        </div>
      </section>
    </SitePage>
  );
}
