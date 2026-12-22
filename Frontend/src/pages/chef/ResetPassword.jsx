import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import authService from '../../services/authService';

// Forgot password (no token in the link): ask for the email.
// Reset (opened from the email, ?token=…): set a new password.
const field = { width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 12, border: '1.5px solid #E7DCCC', background: '#fff', fontSize: 15, color: '#2B2420', fontFamily: 'inherit', marginTop: 6 };
const button = (busy) => ({ marginTop: 20, width: '100%', padding: 14, borderRadius: 12, border: 'none', background: busy ? '#E7DCCC' : '#2B2420', color: busy ? '#8C8073' : '#fff', fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 15, cursor: busy ? 'default' : 'pointer' });

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token');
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
      setDone(token ? await authService.resetPassword(token, password) : await authService.forgotPassword(email));
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong. Please try again.');
    }
    setBusy(false);
  }

  return (
    <div style={{ minHeight: '100vh', background: '#FAF6F0', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: "'Public Sans', system-ui, sans-serif", color: '#2B2420' }}>
      <form onSubmit={submit} style={{ width: '100%', maxWidth: 380, background: '#fff', border: '1px solid #EFE6DA', borderRadius: 18, padding: 28, boxSizing: 'border-box' }}>
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 22 }}>{token ? 'Set a new password' : 'Forgot password'}</div>
        <div style={{ fontSize: 13.5, color: '#8C8073', margin: '6px 0 18px' }}>
          {token ? 'At least 8 characters.' : "Enter your login email. We'll send a link to set a new password."}
        </div>
        {done ? (
          <div style={{ padding: 14, borderRadius: 12, background: '#E3F1E7', color: '#2F6B47', fontSize: 14, fontWeight: 600 }}>{done}</div>
        ) : token ? (
          <>
            <label style={{ fontSize: 13, fontWeight: 700 }}>
              New password
              <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} style={field} />
            </label>
            <div style={{ height: 12 }} />
            <label style={{ fontSize: 13, fontWeight: 700 }}>
              Type it again
              <input type="password" required minLength={8} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} style={field} />
            </label>
          </>
        ) : (
          <label style={{ fontSize: 13, fontWeight: 700 }}>
            Email
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} style={field} />
          </label>
        )}
        {error && <div style={{ color: '#C24A26', fontSize: 13.5, fontWeight: 600, marginTop: 12 }}>{error}</div>}
        {!done && (
          <button type="submit" disabled={busy} style={button(busy)}>
            {busy ? 'Please wait…' : token ? 'Save new password' : 'Send reset link'}
          </button>
        )}
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <Link to="/chef/login" style={{ color: '#DE5B33', fontWeight: 700, fontSize: 13.5 }}>Back to sign in</Link>
        </div>
      </form>
    </div>
  );
}
