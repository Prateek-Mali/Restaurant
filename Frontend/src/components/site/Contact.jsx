import { useState } from 'react';
import reservationService from '../../services/reservationService';
import { apiMessage } from '../../utils/apiMessage';
import { hoursText } from '../../utils/bookingTime';

const EMPTY = { name: '', reach: '', text: '' };

// "Find us, or write to us". Shows only what the restaurant has saved. Messages go to the admin's Activity page.
export function Contact({ restaurantId, info: { name, address, phone, ...info } }) {
  const [f, setF] = useState(EMPTY);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setError(''); };

  async function send(e) {
    e.preventDefault();
    if (sending) return;
    if (!f.name.trim()) return setError('Enter your name.');
    if (!/^\+?[\d\s-]{8,16}$/.test(f.reach.trim()) && !/^\S+@\S+\.\S+$/.test(f.reach.trim())) return setError('Enter a phone number or email, so we can reply.');
    if (!f.text.trim()) return setError('Write your message.');
    setSending(true);
    try {
      await reservationService.publicMessage(restaurantId, f);
      setSent(true);
    } catch (err) {
      setError(apiMessage(err, 'Not sent. Check the internet and try again.'));
    }
    setSending(false);
  }

  const hours = hoursText(info).replace('open every day, ', '');
  const facts = hours || address || phone;
  return (
    <section className="contact band dark">
      <div className="wrap two">
        <div>
          <h2>{facts ? 'Find us, or write to us' : 'Write to us'}</h2>
          {facts && (
            <dl className="facts">
              {hours && <div><dt>Open every day</dt><dd>{hours}</dd></div>}
              {address && <div><dt>Address</dt><dd><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${address}`)}`} target="_blank" rel="noreferrer">{address}</a></dd></div>}
              {phone && <div><dt>Phone</dt><dd><a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a></dd></div>}
            </dl>
          )}
        </div>
        {sent ? (
          <div className="sheet" role="status">
            <h3>Message sent</h3>
            <p>We will reply on {f.reach}.</p>
            <button type="button" className="btn line" onClick={() => { setSent(false); setF(EMPTY); }}>Write another message</button>
          </div>
        ) : (
          <form className="sheet" onSubmit={send} noValidate>
            <div className="pair">
              <label>Your name<input className="tmc-own" autoComplete="name" maxLength={60} value={f.name} onChange={set('name')} /></label>
              <label>Phone or email<input className="tmc-own" maxLength={80} value={f.reach} onChange={set('reach')} /></label>
            </div>
            <label>Message<textarea maxLength={1000} placeholder="A party of 40, a food allergy, something you left behind" value={f.text} onChange={set('text')} /></label>
            {error && <div className="err" role="alert">{error}</div>}
            <button className="btn" aria-disabled={sending}>{sending ? 'Sending…' : 'Send message'}</button>
          </form>
        )}
      </div>
    </section>
  );
}
