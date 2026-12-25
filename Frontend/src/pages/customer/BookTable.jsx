import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import reservationService from '../../services/reservationService';
import { Contact } from '../../components/site/Contact';
import { Key, Room } from '../../components/site/Room';
import { SitePage } from '../../components/site/SitePage';
import { Problem } from '../../components/Problem';
import { apiMessage, wrongLink } from '../../utils/apiMessage';
import { clock, dayIn, isOpen, moment, niceDay, people } from '../../utils/bookingTime';
import { place } from '../../utils/floorPlan';

const HOURS = Array.from({ length: 48 }, (_, i) => i / 2);
const late = (at) => at < Date.now() + 30 * 60 * 1000;

// Public "Book a table" page. The customer picks a table on the floor plan and sends a request;
// staff confirm it on their Bookings screen. Then the private page (Booking.jsx) opens.
export function BookTable() {
  const { restaurantId } = useParams();
  const [info, setInfo] = useState(null);

  function load() {
    setInfo(null);
    reservationService.publicInfo(restaurantId).then(setInfo).catch((err) => setInfo(wrongLink(err) ? { missing: true } : { failed: true }));
  }
  useEffect(load, [restaurantId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SitePage id={info?.name && restaurantId} name={info?.name}>
      <section className="page band">
        <div className="wrap">
          <h1>Book a table</h1>
          {!info ? <p className="lead">Loading…</p>
            : info.failed ? <Problem onRetry={load} style={{ marginTop: 32 }}>Could not open the booking page. Check the internet and try again, or call the restaurant.</Problem>
            : info.missing ? <p className="lead">This booking page is not available.</p>
            : !info.on ? <p className="lead">Online booking is not available right now. Please call the restaurant.</p>
            : <BookForm restaurantId={restaurantId} info={info} />}
        </div>
      </section>
      {info?.name && <Contact restaurantId={restaurantId} info={info} />}
    </SitePage>
  );
}

function BookForm({ restaurantId, info }) {
  const navigate = useNavigate();
  const hours = HOURS.filter((h) => isOpen(info, h));
  const first = hours.includes(20) || !hours.length ? 20 : hours[0];
  const [f, setF] = useState(() => ({ day: dayIn(late(moment(dayIn(0), first)) ? 1 : 0), hour: first, people: 2, name: '', phone: '', note: '' }));
  const [plan, setPlan] = useState(null); // { room, tables, key: the day and hour it is for }
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0); // +1 = load the plan again
  const [pick, setPick] = useState(null); // id of the chosen table
  const [hint, setHint] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const key = `${f.day} ${f.hour}`;
  const at = f.day ? moment(f.day, f.hour) : null;
  useEffect(() => {
    if (!f.day) return undefined;
    let current = true; // an answer for an older time must not win
    setFailed(false);
    reservationService.publicTables(restaurantId, moment(f.day, f.hour).toISOString())
      .then((p) => current && setPlan({ ...p, key }))
      .catch(() => current && setFailed(true));
    return () => { current = false; };
  }, [restaurantId, key, again]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = plan?.key === key && !failed;
  const tables = plan ? plan.tables.filter((t) => t.x !== null) : [];
  const status = (t) => (t.booked ? 'booked' : t.seats < f.people ? 'small' : 'free');
  const free = ready ? tables.filter((t) => status(t) === 'free') : [];
  const table = free.find((t) => t._id === pick); // forgotten if a new day, time or party size rules it out
  // No table choice: big groups get joined tables; a restaurant without tables on the plan chooses itself.
  const noChoice = f.people > 6 || (ready && !tables.length);
  const time = at ? clock(at) : '';

  const set = (k) => (e) => {
    setF({ ...f, [k]: ['hour', 'people'].includes(k) ? Number(e.target.value) : e.target.value });
    setError('');
    setHint('');
  };
  function tap(t) {
    setError('');
    const s = status(t);
    if (!ready) return;
    if (s === 'free') { setPick(t._id); setHint(''); }
    else setHint(s === 'booked' ? `Table ${t.tableNumber} is booked at ${time}. Tap a yellow table, or try another time.` : `Table ${t.tableNumber} has only ${t.seats} seats. Tap a yellow table.`);
  }

  async function send(e) {
    e.preventDefault();
    if (sending) return;
    if (!f.day || f.day < dayIn(0) || f.day > dayIn(60)) return setError('Pick a day in the next 60 days.');
    if (late(at)) return setError('Pick a time at least 30 minutes from now.');
    if (!noChoice && !ready) return setError('Wait until the tables have loaded.');
    if (!noChoice && !table) return setError(free.length ? 'Tap a yellow table on the plan.' : 'No table is available then. Try another time or day.');
    if (!f.name.trim()) return setError('Enter your name.');
    if (!/^\+?[\d\s-]{8,16}$/.test(f.phone.trim())) return setError('Enter a phone number with 8 to 16 digits, so we can call you.');
    setError('');
    setSending(true);
    try {
      const code = await reservationService.publicRequest(restaurantId, { name: f.name, phone: f.phone, people: f.people, note: f.note, at: at.toISOString(), table: noChoice ? undefined : table._id });
      navigate(`/booking/${code}`, { state: { sent: true } });
      window.scrollTo(0, 0);
    } catch (err) {
      setError(apiMessage(err, 'Not sent. Check the internet and try again.'));
      setSending(false);
      setAgain((n) => n + 1); // the table may be taken now: show the fresh plan
    }
  }

  return (
    <form className="booking" onSubmit={send} noValidate>
      <div className="sheet when">
        <div className="pair">
          <label>Day<input className="tmc-own" type="date" min={dayIn(0)} max={dayIn(60)} value={f.day} onChange={set('day')} /></label>
          <label>Time<select value={f.hour} onChange={set('hour')}>{hours.map((h) => <option key={h} value={h} disabled={!!f.day && late(moment(f.day, h))}>{clock(moment(dayIn(0), h))}</option>)}</select></label>
        </div>
        <label>How many people<select value={f.people} onChange={set('people')}>{Array.from({ length: 50 }, (_, i) => <option key={i} value={i + 1}>{people(i + 1)}</option>)}</select></label>
      </div>
      <div className="map">
        {failed ? <Problem onRetry={() => setAgain((n) => n + 1)} style={{ marginBottom: 0 }}>Could not load the tables. Check the internet and try again.</Problem> : (
          <p role="status">
            {f.people > 6 ? 'For more than 6 people we join tables for you. Send the request and we will call you.'
              : !f.day ? 'Pick a day to see the tables.'
              : !ready ? 'Checking the tables…'
              : hint ? <span className="err">{hint}</span>
              : noChoice ? 'Send the request and we will choose a table for you.'
              : free.length ? `Tap a table. ${free.length} of ${tables.length} are available at ${time}.`
              : `No table is available at ${time}. Try another time or day.`}
          </p>
        )}
        {tables.length > 0 && (
          <>
            <Room room={plan.room} tables={tables} dim={!ready} stateOf={(t) => (table?._id === t._id ? 'mine' : status(t))} onPick={noChoice ? undefined : tap} />
            <Key />
          </>
        )}
      </div>
      <div className="sheet who">
        {!noChoice && <div className="chosen" aria-live="polite">{table ? <><h3>Table {table.tableNumber}</h3><p>{table.seats} seats, {place(table, plan.room)}. {niceDay(at)} at {time}.</p></> : <><h3>No table chosen yet</h3><p>Tap a yellow table on the plan.</p></>}</div>}
        <div className="pair">
          <label>Your name<input className="tmc-own" autoComplete="name" maxLength={60} value={f.name} onChange={set('name')} /></label>
          <label>Phone number<input className="tmc-own" type="tel" autoComplete="tel" maxLength={16} value={f.phone} onChange={set('phone')} /></label>
        </div>
        <p style={{ margin: 0, fontSize: 14 }}>Your name and number are used only for this booking. To see or remove them, ask the restaurant.</p>
        <label>Note (optional)<input className="tmc-own" maxLength={200} placeholder="Birthday, high chair" value={f.note} onChange={set('note')} /></label>
        {error && <div className="err" role="alert">{error}</div>}
        <button className="btn" aria-disabled={sending}>{sending ? 'Sending…' : noChoice ? 'Send request' : table ? `Request table ${table.tableNumber}` : 'Request booking'}</button>
      </div>
    </form>
  );
}
