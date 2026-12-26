import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import authService from '../../services/authService';
import { apiMessage } from '../../utils/apiMessage';

// Forgot password (no token in the link): ask for the email.
// Reset (opened from the email, ?token=…): set a new password.
// Confirm a login email (?verify=…): one tap, because mail programs open links by themselves to check them.
const field = { width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 12, border: '1.5px solid var(--border, #E5E7EB)', background: '#fff', fontSize: 'var(--fs-15, 15px)', color: 'var(--text, #111111)', fontFamily: 'inherit', marginTop: 6 };
const button = (busy) => ({ marginTop: 20, width: '100%', padding: 14, borderRadius: 12, border: 'none', background: busy ? 'var(--border, #E5E7EB)' : 'var(--text, #111111)', color: busy ? 'var(--muted, #6B7280)' : '#fff', fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 'var(--fs-15, 15px)', cursor: busy ? 'default' : 'pointer' });

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const verify = params.get('verify');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (token && password !== again) return setError('The two passwords are not the same');
    setBusy(true);
    try {
      setDone(verify ? await authService.verifyEmail(verify) : token ? await authService.resetPassword(token, password) : await authService.forgotPassword(email));
    } catch (err) {
      setError(apiMessage(err, 'Something went wrong. Please try again.'));
    }
    setBusy(false);
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg, #F7F7F7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: 'var(--font, Inter), system-ui, sans-serif', color: 'var(--text, #111111)' }}>
      <form onSubmit={submit} style={{ width: '100%', maxWidth: 380, background: '#fff', border: '1px solid var(--soft, #F3F4F6)', borderRadius: 18, padding: 28, boxSizing: 'border-box' }}>
        <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 22 }}>{verify ? 'Confirm your email' : token ? 'Set a new password' : 'Forgot password'}</div>
        <div style={{ fontSize: 'var(--fs-13-5, 13.5px)', color: 'var(--muted, #6B7280)', margin: '6px 0 18px' }}>
          {verify ? 'Tap the button to use this email for your login.' : token ? 'At least 8 characters.' : "Enter your login email. We'll send a link to set a new password."}
        </div>
        {done ? (
          <div style={{ padding: 14, borderRadius: 12, background: 'var(--green-bg, #E3F1E7)', color: 'var(--green, #2F6B47)', fontSize: 'var(--fs-14, 14px)', fontWeight: 600 }}>{done}</div>
        ) : verify ? null : token ? (
          <>
            <label style={{ fontSize: 'var(--fs-13, 13px)', fontWeight: 700 }}>
              New password
              <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} style={field} />
            </label>
            <div style={{ height: 12 }} />
            <label style={{ fontSize: 'var(--fs-13, 13px)', fontWeight: 700 }}>
              Type it again
              <input type="password" required minLength={8} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} style={field} />
            </label>
          </>
        ) : (
          <label style={{ fontSize: 'var(--fs-13, 13px)', fontWeight: 700 }}>
            Email
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} style={field} />
          </label>
        )}
        {error && <div style={{ color: 'var(--accent-dark, #B91C1C)', fontSize: 'var(--fs-13-5, 13.5px)', fontWeight: 600, marginTop: 12 }}>{error}</div>}
        {!done && (
          <button type="submit" disabled={busy} style={button(busy)}>
            {busy ? 'Please wait…' : verify ? 'Confirm my email' : token ? 'Save new password' : 'Send reset link'}
          </button>
        )}
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <Link to="/login" style={{ color: 'var(--accent, #DC2626)', fontWeight: 700, fontSize: 'var(--fs-13-5, 13.5px)' }}>Back to sign in</Link>
        </div>
      </form>
    </div>
  );
}
