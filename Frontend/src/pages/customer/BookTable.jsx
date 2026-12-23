import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import reservationService from '../../services/reservationService';
import { useIsNew } from '../../hooks/useLook';
import { MainButton } from '../../components/tmc/Customer';
import { Problem } from '../../components/Problem';
import { apiMessage, wrongLink } from '../../utils/apiMessage';

// Public "Book a table" page. The customer sends a request; staff confirm it on their Bookings screen.
const field = { width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 12, border: '1.5px solid var(--border, #EDE6DC)', background: '#fff', fontSize: 15, color: 'var(--text, #1F1A17)', fontFamily: 'inherit' };
const label = { fontSize: 12.5, fontWeight: 700, color: 'var(--muted, #6B6259)', margin: '14px 0 6px' };

export function BookTable() {
  const { restaurantId } = useParams();
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '', people: 2, date: new Date().toLocaleDateString('en-CA'), time: '20:00', note: '' });
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const isNew = useIsNew();

  function load() {
    setInfo(null);
    reservationService.publicInfo(restaurantId).then(setInfo).catch((err) => setInfo(wrongLink(err) ? { missing: true } : { failed: true }));
  }
  useEffect(load, [restaurantId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(e) {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      await reservationService.publicRequest(restaurantId, {
        name: form.name,
        phone: form.phone,
        people: Number(form.people),
        note: form.note,
        at: new Date(`${form.date}T${form.time}`).toISOString(),
      });
      setDone(true);
    } catch (err) {
      setError(apiMessage(err, 'Could not send. Please check your internet and try again.'));
    }
    setSending(false);
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const box = (children) => (
    <div style={{ minHeight: '100vh', background: 'var(--bg, #FFFBF5)', fontFamily: 'var(--font, Inter), system-ui, sans-serif', color: 'var(--text, #1F1A17)', display: 'flex', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: 460, padding: '28px 20px 40px', boxSizing: 'border-box' }}>{children}</div>
    </div>
  );

  if (!info) return box(<div style={{ color: 'var(--muted, #6B6259)' }}>Loading…</div>);
  if (info.failed) return box(<Problem onRetry={load}>Could not open the booking page. Check the internet and try again, or call the restaurant.</Problem>);
  if (info.missing) return box(<div style={{ color: 'var(--muted, #6B6259)' }}>This booking link is not valid.</div>);
  const title = (
    <>
      <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 700, fontSize: 24 }}>{info.name}</div>
      <div style={{ fontSize: 14, color: 'var(--muted, #6B6259)', marginTop: 4 }}>Book a table</div>
    </>
  );
  if (!info.on) return box(<>{title}<div style={{ marginTop: 24, padding: 16, borderRadius: 14, background: 'var(--accent-light, #FEF2F2)', color: 'var(--accent-dark, #B91C1C)', fontWeight: 600, fontSize: 14 }}>Online booking is not available right now. Please call the restaurant.</div></>);
  if (done)
    return box(
      <>
        {title}
        <div style={{ marginTop: 24, padding: 20, borderRadius: 16, background: 'var(--green-bg, #E3F1E7)', color: 'var(--green, #2F6B47)', textAlign: 'center' }}>
          <div style={{ fontSize: 34 }}>✓</div>
          <div style={{ fontWeight: 700, fontSize: 17, marginTop: 6 }}>Request sent</div>
          <div style={{ fontSize: 14, marginTop: 6 }}>
            {form.people} {Number(form.people) === 1 ? 'person' : 'people'} on {new Date(`${form.date}T${form.time}`).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.
            <br />
            The restaurant will call you on {form.phone} to confirm.
          </div>
        </div>
      </>
    );

  if (isNew) {
    const lab = { display: 'flex', flexDirection: 'column', gap: 5, fontWeight: 600, fontSize: 16, minWidth: 0 };
    const inp = { font: 'inherit', fontWeight: 500, fontSize: 17, height: 50, boxSizing: 'border-box', width: '100%', border: '1px solid var(--faint, #8C877B)', borderRadius: 12, background: '#FFFFFF', color: 'var(--text, #1B1A17)', padding: '0 13px' };
    const many = Number(form.people) >= 6;
    return (
      <div style={{ minHeight: '100vh', background: '#FFFFFF', color: 'var(--text, #1B1A17)', display: 'flex', justifyContent: 'center' }}>
        <form onSubmit={send} style={{ width: '100%', maxWidth: 460, padding: '18px 18px 24px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 13, minHeight: '100vh' }}>
          <div>
            <h1 style={{ margin: 0, fontWeight: 700, letterSpacing: '-.01em', fontSize: 28, lineHeight: 1.1 }}>Book a table</h1>
            <span style={{ color: 'var(--muted, #57534B)' }}>{info.name} confirms by phone</span>
          </div>
          <label style={lab}>Your name<input className="tmc-own" required maxLength={60} autoComplete="name" placeholder="Full name" value={form.name} onChange={set('name')} style={inp} /></label>
          <label style={lab}>Phone number<input className="tmc-own" required type="tel" maxLength={16} autoComplete="tel" placeholder="10-digit number" value={form.phone} onChange={set('phone')} style={inp} /></label>
          <div style={{ display: 'flex', gap: 10 }}>
            <label style={{ ...lab, flex: 1 }}>Date<input className="tmc-own" required type="date" min={new Date().toLocaleDateString('en-CA')} value={form.date} onChange={set('date')} style={inp} /></label>
            <label style={{ ...lab, flex: 1 }}>Time<input className="tmc-own" required type="time" step={900} value={form.time} onChange={set('time')} style={inp} /></label>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <span style={{ fontWeight: 600, fontSize: 16 }}>People</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 7 }}>
              {[1, 2, 3, 4, 5, 6].map((n) => {
                const on = n === 6 ? many : Number(form.people) === n;
                return (
                  <button key={n} type="button" aria-pressed={on} onClick={() => setForm({ ...form, people: n })} style={{ font: 'inherit', fontWeight: 600, fontSize: 17, height: 48, borderRadius: 12, padding: 0, cursor: 'pointer', border: on ? 0 : '1px solid var(--border-strong, #C9C4B8)', background: on ? 'var(--accent, #1B1A17)' : '#FFFFFF', color: on ? '#FFFFFF' : 'var(--text, #1B1A17)' }}>
                    {n === 6 ? '6+' : n}
                  </button>
                );
              })}
            </div>
            {many && <input className="tmc-own" type="number" min={6} max={50} aria-label="How many people" value={form.people} onChange={set('people')} style={{ ...inp, marginTop: 4 }} />}
          </div>
          <label style={lab}>Note (optional)<input className="tmc-own" maxLength={200} placeholder="Birthday, high chair" value={form.note} onChange={set('note')} style={inp} /></label>
          {error && <div style={{ color: '#A3341F', fontWeight: 600 }}>{error}</div>}
          <MainButton type="submit" disabled={sending} style={{ minHeight: 56, marginTop: 'auto' }}>{sending ? 'Sending…' : 'Request booking'}</MainButton>
        </form>
      </div>
    );
  }

  return box(
    <form onSubmit={send}>
      {title}
      <div style={label}>Your name</div>
      <input required maxLength={60} autoComplete="name" value={form.name} onChange={set('name')} style={field} />
      <div style={label}>Phone number</div>
      <input required type="tel" maxLength={16} autoComplete="tel" placeholder="98765 43210" value={form.phone} onChange={set('phone')} style={field} />
      <div style={{ display: 'flex', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={label}>Date</div>
          <input required type="date" min={new Date().toLocaleDateString('en-CA')} value={form.date} onChange={set('date')} style={field} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={label}>Time</div>
          <input required type="time" step={900} value={form.time} onChange={set('time')} style={field} />
        </div>
      </div>
      <div style={label}>People</div>
      <input required type="number" min={1} max={50} value={form.people} onChange={set('people')} style={field} />
      <div style={label}>Note (optional)</div>
      <input maxLength={200} placeholder="Birthday, high chair, window seat…" value={form.note} onChange={set('note')} style={field} />
      {error && <div style={{ color: 'var(--accent-dark, #B91C1C)', fontSize: 13.5, fontWeight: 600, marginTop: 12 }}>{error}</div>}
      <button type="submit" disabled={sending} style={{ ...field, marginTop: 20, background: 'var(--accent, #DC2626)', border: 0, color: '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer', opacity: sending ? 0.6 : 1 }}>
        {sending ? 'Sending…' : 'Request booking'}
      </button>
      <div style={{ fontSize: 12, color: 'var(--faint, #A8A29E)', textAlign: 'center', marginTop: 10 }}>The restaurant confirms your table by phone.</div>
    </form>
  );
}
