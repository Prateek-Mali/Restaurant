import { useEffect, useState } from 'react';
import tableService from '../../services/tableService';
import { apiMessage } from '../../utils/apiMessage';
import { MainButton, SecondButton } from '../tmc/Customer';

const box = { width: '100%', boxSizing: 'border-box', minHeight: 56, padding: '0 16px', border: '1.5px solid var(--border-strong, #D6CCBF)', borderRadius: 14, font: 'inherit', fontSize: 20, background: '#FFFFFF', color: 'var(--text, #1F1A17)' };

// Sheet over the cart: the customer's mobile number, then the code sent to it. onDone gets the proof for the order.
export function PhoneCheck({ tableId, onDone, onClose }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(null); // { test } once a code was made
  const [wait, setWait] = useState(0); // seconds until a new code can be asked
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!wait) return undefined;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function run(job, words) {
    setBusy(true);
    setError('');
    try {
      await job();
    } catch (err) {
      setError(apiMessage(err, words));
    } finally {
      setBusy(false);
    }
  }
  const send = () => run(async () => {
    const r = await tableService.sendOtp(tableId, phone);
    setCode('');
    setSent(r);
    if (r.test) sessionStorage.setItem('otpDemo', '1');
    else sessionStorage.removeItem('otpDemo');
    setWait(30);
  }, 'Could not send the code. Check the internet and try again.');
  const check = () => run(async () => onDone(await tableService.checkOtp(tableId, phone, code)), 'Could not check the code. Check the internet and try again.');

  const ready = sent ? code.length === 6 : phone.replace(/\D/g, '').length >= 10;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="phone-title" onKeyDown={(e) => e.key === 'Escape' && onClose()} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(27,26,23,.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <form
        onSubmit={(e) => { e.preventDefault(); if (ready && !busy) (sent ? check : send)(); }}
        style={{ width: '100%', maxWidth: 480, boxSizing: 'border-box', background: '#FFFFFF', color: 'var(--text, #1F1A17)', borderRadius: '22px 22px 0 0', padding: '24px 18px', display: 'flex', flexDirection: 'column', gap: 14, fontSize: 16 }}
      >
        <div id="phone-title" style={{ fontWeight: 700, fontSize: 22 }}>{sent ? 'Enter the code' : 'Your mobile number'}</div>
        <label htmlFor={sent ? 'otp-code' : 'otp-phone'} style={{ color: 'var(--muted, #57534B)' }}>
          {sent ? `6-digit code for +91 ${phone}${sent.test ? ' (demo, no SMS)' : ''}` : 'We send a code to check it. Then your order is placed.'}
        </label>
        {sent ? (
          <input key="code" id="otp-code" autoFocus inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} style={{ ...box, letterSpacing: 10, textAlign: 'center', fontWeight: 700 }} />
        ) : (
          <input key="phone" id="otp-phone" autoFocus type="tel" inputMode="tel" autoComplete="tel-national" placeholder="10 digits" value={phone} onChange={(e) => setPhone(e.target.value.slice(0, 16))} style={box} />
        )}
        {!sent && <div style={{ color: 'var(--muted, #57534B)', fontSize: 14 }}>Used only for this order, your bill and visit rewards at this restaurant. To see or remove it, ask the restaurant.</div>}
        {error && <div role="alert" style={{ color: 'var(--accent-dark, #B91C1C)', fontWeight: 500 }}>{error}</div>}
        <MainButton type="submit" disabled={busy || !ready}>{busy ? 'Please wait…' : sent ? 'Check and place order' : 'Send code'}</MainButton>
        {sent && (
          <div style={{ display: 'flex', gap: 10 }}>
            <SecondButton onClick={() => { setSent(null); setError(''); }}>Change number</SecondButton>
            <SecondButton onClick={() => !wait && !busy && send()} style={wait ? { opacity: 0.6 } : undefined}>{wait ? `New code in ${wait}s` : 'Send a new code'}</SecondButton>
          </div>
        )}
        <SecondButton onClick={onClose}>Back to cart</SecondButton>
      </form>
    </div>
  );
}
