import { useState } from 'react';
import { billText, isMobile, waUrl } from '../utils/whatsapp';

const box = { font: 'inherit', fontSize: 16, minHeight: 44, boxSizing: 'border-box', borderRadius: 10 };

// Under a finished bill: type the customer's number (filled in if they checked it with the OTP), WhatsApp opens with the bill written. The number is not saved.
export function SendBill({ bill }) {
  const [phone, setPhone] = useState(bill.guestPhone || '');
  const [wrong, setWrong] = useState(false);
  function send(e) {
    e.preventDefault();
    if (!isMobile(phone)) return setWrong(true);
    window.open(waUrl(phone, billText(bill)), '_blank', 'noopener');
  }
  return (
    <form onSubmit={send} noValidate style={{ marginTop: 16, color: 'var(--text, #111111)' }}>
      <label htmlFor="bill-phone" style={{ display: 'block', fontWeight: 600, fontSize: 15, marginBottom: 6 }}>Send bill on WhatsApp</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input id="bill-phone" type="tel" autoComplete="off" maxLength={20} placeholder="Customer's number" value={phone} aria-invalid={wrong} aria-describedby={wrong ? 'bill-phone-wrong' : undefined} onChange={(e) => { setPhone(e.target.value); setWrong(false); }} style={{ ...box, flex: 1, minWidth: 0, padding: '0 12px', border: '1px solid var(--border-strong, #C9C4B8)', background: '#FFFFFF' }} />
        <button type="submit" style={{ ...box, padding: '0 18px', border: 0, background: '#1E6B41', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}>Send</button>
      </div>
      {wrong && <div id="bill-phone-wrong" role="alert" style={{ marginTop: 6, fontSize: 15, fontWeight: 600, color: 'var(--accent-dark, #B91C1C)' }}>Enter a 10-digit mobile number</div>}
    </form>
  );
}
