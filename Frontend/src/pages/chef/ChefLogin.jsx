import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { homeFor } from '../../utils/roles';

export function ChefLogin() {
  const { login } = useAuth();
  const navigate = useNavigate();
  // A shared owner link (?email=) fills the email in for them.
  const [email, setEmail] = useState(() => new URLSearchParams(window.location.search).get('email') || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(() => {
    const notice = sessionStorage.getItem('loginNotice') || '';
    sessionStorage.removeItem('loginNotice');
    return notice;
  });
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedInUser = await login(email, password);
      navigate(homeFor(loggedInUser.role));
    } catch (err) {
      // Only trust the message when it came from our own API. A response without
      // one means we hit something else entirely (a misconfigured API URL landing
      // on the static host, a proxy, etc.) — reporting that as a bad password
      // sends you hunting for the wrong bug.
      if (err.response?.data?.message) {
        setError(err.response.data.message);
      } else if (err.response) {
        setError(`Unexpected response from the server (HTTP ${err.response.status}). Check the API URL configuration.`);
      } else {
        setError('Could not reach the server. Check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg, #F7F7F7)',
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: 340,
          background: '#FFFFFF',
          border: '1px solid var(--border, #E5E7EB)',
          borderRadius: 16,
          padding: 32,
        }}
      >
        <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 20, color: 'var(--text, #111111)' }}>
          Sign in
        </div>
        <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)', marginBottom: 24 }}>Restaurant staff and owners</div>

        <label htmlFor="email" style={{ display: 'block', fontSize: 'var(--fs-13, 13px)', fontWeight: 600, color: 'var(--muted, #374151)', marginBottom: 6 }}>
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          style={inputStyle}
        />

        <label htmlFor="password" style={{ display: 'block', fontSize: 'var(--fs-13, 13px)', fontWeight: 600, color: 'var(--muted, #374151)', margin: '16px 0 6px' }}>
          Password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          style={inputStyle}
        />

        {error && (
          <div style={{ marginTop: 14, fontSize: 'var(--fs-13, 13px)', color: 'var(--accent-dark, #B91C1C)', fontWeight: 600 }}>{error}</div>
        )}

        <button
          type="submit"
          disabled={submitting}
          style={{
            marginTop: 22,
            width: '100%',
            padding: 14,
            borderRadius: 12,
            border: 'none',
            background: submitting ? 'var(--border, #E5E7EB)' : 'var(--text, #111111)',
            color: submitting ? 'var(--muted, #6B7280)' : '#FFFFFF',
            fontFamily: 'var(--font, Inter), system-ui, sans-serif',
            fontWeight: 800,
            fontSize: 'var(--fs-15, 15px)',
            cursor: submitting ? 'default' : 'pointer',
          }}
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
        <div style={{ textAlign: 'center', marginTop: 14 }}>
          <Link to="/forgot-password" style={{ color: 'var(--accent, #DC2626)', fontWeight: 700, fontSize: 'var(--fs-13-5, 13.5px)' }}>Forgot password?</Link>
        </div>
      </form>
    </div>
  );
}

const inputStyle = {
  width: '100%',
  padding: '11px 12px',
  borderRadius: 10,
  border: '1.5px solid var(--border, #E5E7EB)',
  fontSize: 'var(--fs-14, 14px)',
  color: 'var(--text, #111111)',
  outline: 'none',
};
