import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { applyTheme, themeName } from '../../utils/theme';
import { ThemeSwitch } from './ThemeSwitch';

const NAV_ITEMS = [
  { to: '/super', label: 'Restaurants', end: true },
  { to: '/super/earnings', label: 'Earnings' },
  { to: '/super/errors', label: 'Errors' },
  { to: '/super/account', label: 'My account' },
];

// Shell for the platform owner's panel. Deliberately dark so it is never
// confused with a restaurant's own admin screens.
export function SuperLayout() {
  const { user, logout } = useAuth();
  // The super admin has no restaurant, so the look is kept on this device only.
  const [theme, setTheme] = useState(() => themeName(localStorage.getItem('theme')));
  const pick = (t) => { setTheme(t); applyTheme(t); };

  return (
    <div style={{ minHeight: '100vh', width: '100%', fontFamily: 'var(--font, Inter), system-ui, sans-serif', background: 'var(--bg, #F7F7F7)', display: 'flex' }}>
      <div
        style={{
          width: 232,
          flexShrink: 0,
          background: 'var(--text, #111111)',
          padding: '24px 16px',
          boxSizing: 'border-box',
          position: 'sticky',
          top: 0,
          height: '100vh',
        }}
      >
        <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 17, color: '#FFFFFF', padding: '0 8px 4px' }}>
          Super Admin
        </div>
        <div style={{ fontSize: 12, color: 'var(--faint, #9CA3AF)', padding: '0 8px 24px' }}>{user?.name}</div>

        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            style={({ isActive }) => ({
              display: 'block',
              padding: '11px 12px',
              borderRadius: 10,
              marginBottom: 4,
              fontWeight: 700,
              fontSize: 14,
              textDecoration: 'none',
              background: isActive ? 'var(--side-on-bg, var(--accent, #DC2626))' : 'transparent',
              color: isActive ? 'var(--side-on-text, #FFFFFF)' : '#D9D1C7',
            })}
          >
            {item.label}
          </NavLink>
        ))}

        <div style={{ marginTop: 24 }}>
          <ThemeSwitch value={theme} onPick={pick} />
        </div>
        <div onClick={logout} style={{ marginTop: 8, padding: '11px 12px', fontWeight: 700, fontSize: 14, color: 'var(--muted, #6B7280)', cursor: 'pointer' }}>
          Sign out
        </div>
      </div>

      <div style={{ flex: 1, padding: '36px 40px', boxSizing: 'border-box', minWidth: 0 }}>
        <Outlet />
      </div>
    </div>
  );
}
