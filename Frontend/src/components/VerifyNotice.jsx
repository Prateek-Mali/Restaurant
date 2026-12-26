import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import authService from '../services/authService';
import { apiMessage } from '../utils/apiMessage';

// Shown on every staff page until the link sent to the login email was opened. Nothing is blocked.
export function VerifyNotice({ style }) {
  const { user } = useAuth();
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  if (!user?.verify) return null;
  const to = user.newEmail || user.email;

  async function send() {
    setBusy(true);
    try {
      const out = await authService.askVerify();
      setSaid(out.sent ? `Link sent to ${out.to}. Open it there. Look in Spam too.` : out.reason || 'Could not send the link. Please try again.');
    } catch (err) {
      setSaid(apiMessage(err, 'Could not send the link. Check the internet and try again.'));
    }
    setBusy(false);
  }

  return (
    <div role="status" style={{ marginBottom: 18, padding: '10px 16px', borderRadius: 12, background: '#FFF4D6', color: '#6B4700', border: '1px solid #E9C43A', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 14px', ...style }}>
      <span style={{ flex: '1 1 220px', minWidth: 0, overflowWrap: 'anywhere' }}><b>Verify your email</b>{' '}{said || (user.newEmail ? `Open the link we sent to ${to}. Until then sign in with ${user.email}.` : `${to}. Without this, “Forgot password” cannot help you.`)}</span>
      <button type="button" onClick={send} disabled={busy} style={{ minHeight: 44, padding: '0 16px', borderRadius: 10, border: '1px solid #6B4700', background: '#FFFFFF', color: '#6B4700', font: 'inherit', fontWeight: 700, cursor: 'pointer' }}>{busy ? 'Sending…' : user.newEmail ? 'Send again' : 'Send link'}</button>
    </div>
  );
}
