import { useEffect, useState } from 'react';
import tableService from '../../services/tableService';
import { useCopy } from '../../hooks/useCopy';
import { formatCurrency } from '../../utils/formatCurrency';
import { D, SecondButton } from '../tmc/Customer';

// How a customer pays by UPI: scan the QR code, or pay to the UPI ID from their own UPI app.
// A business UPI ID also has a link: a button that opens the UPI app with the amount filled in.
// Give qr and link when they are known (a pickup order); for a table bill it is asked from the server for this amount.
export function PayByUpi({ tableId, upiId, amount, qr: given, link: givenLink }) {
  const [made, setMade] = useState({}); // { amount, qr, link }: never show the QR code of an older total
  const [failed, setFailed] = useState(false);
  const [copied, copy] = useCopy(upiId);

  function load() {
    if (given) return undefined;
    let old = false;
    setFailed(false);
    tableService.getPayQr(tableId, amount).then((pay) => !old && setMade({ ...pay, amount })).catch(() => !old && setFailed(true));
    return () => { old = true; };
  }
  useEffect(load, [tableId, upiId, amount, given]); // eslint-disable-line react-hooks/exhaustive-deps
  const { qr, link } = given ? { qr: given, link: givenLink } : made.amount === amount ? made : {};
  const mut = { margin: 0, color: 'var(--muted, #57534B)' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 16, lineHeight: 1.45, color: 'var(--text, #1B1A17)' }}>
      {link && (
        <>
          <a className="on-phone" href={link} style={{ display: 'grid', placeItems: 'center', minHeight: 56, borderRadius: 16, background: D.a, color: '#FFFFFF', fontSize: 18, fontWeight: 600, textDecoration: 'none' }}>Open UPI app</a>
          <p className="on-phone" style={mut}>Choose GPay, PhonePe or Paytm, then enter your PIN. If it does not work, use this QR code:</p>
        </>
      )}
      <div style={{ textAlign: 'center' }}>
        {qr ? <img className="upi" src={qr} width="200" height="200" alt={`QR code to pay ${formatCurrency(amount)} by UPI`} />
          : failed ? <p role="alert" style={mut}>Could not load the QR code. <button type="button" onClick={load} style={{ font: 'inherit', fontWeight: 600, minHeight: 44, border: 0, background: 'transparent', color: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}>Try again</button></p>
          : <p role="status" style={mut}>Loading the QR code…</p>}
      </div>
      <p className="on-laptop" style={mut}>Scan this QR code with GPay, PhonePe or Paytm on your phone. The amount is already filled in.</p>
      <ol className="on-phone" style={{ margin: 0, paddingLeft: 22 }}>
        <li>Take a screenshot of this QR code, or save it.</li>
        <li>Open GPay, PhonePe or Paytm and tap Scan.</li>
        <li>Pick the QR code from your gallery and pay.</li>
      </ol>
      {qr && <a className="on-phone" href={qr} download="pay-by-upi.png" style={{ display: 'grid', placeItems: 'center', minHeight: 52, borderRadius: 16, border: '1px solid var(--border-strong, #D6CCBF)', color: 'inherit', fontWeight: 600, textDecoration: 'none' }}>Save QR code</a>}
      <p style={mut}>Or pay {formatCurrency(amount)} to this UPI ID in your UPI app:</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
        <b style={{ overflowWrap: 'anywhere' }}>{upiId}</b>
        <SecondButton onClick={copy} style={{ width: 'auto', minHeight: 44, padding: '0 16px' }}>{copied ? 'Copied' : 'Copy UPI ID'}</SecondButton>
      </div>
    </div>
  );
}
