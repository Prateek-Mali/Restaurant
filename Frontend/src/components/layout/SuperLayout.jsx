import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { VerifyNotice } from '../VerifyNotice';
import { useAuth } from '../../hooks/useAuth';
import { applyTheme, themeName } from '../../utils/theme';
import { PageTabs, rowActive } from './PageTabs';
import { ThemeSwitch } from './ThemeSwitch';
import { useIsNew } from '../../hooks/useLook';
import { useNarrow } from '../../hooks/useNarrow';
import { BarLogo } from '../tmc/Staff';
import { TmcIcon } from '../tmc/TmcIcon';

const NAV_ITEMS = [
  { to: '/oracle', label: 'Restaurants', end: true, icon: 'restaurant' },
  { to: '/oracle/earnings', label: 'Earnings', icon: 'money' },
  { label: 'Settings', icon: 'note', tabs: [['/oracle/settings', 'Plans & settings'], ['/oracle/errors', 'Errors'], ['/oracle/account', 'My account']] },
];

// Shell for the platform owner's panel. Deliberately dark so it is never
// confused with a restaurant's own admin screens.
export function SuperLayout() {
  const { user, logout } = useAuth();
  // The super admin has no restaurant, so the look is kept on this device only.
  const [theme, setTheme] = useState(() => themeName(localStorage.getItem('theme')));
  const pick = (t) => { setTheme(t); applyTheme(t); };
  const isNew = useIsNew();
  const { pathname } = useLocation();
  const narrow = useNarrow(900); // phone: the menu sits on top of the page, not beside it

  return (
    <div style={{ minHeight: '100vh', width: '100%', fontFamily: 'var(--font, Inter), system-ui, sans-serif', background: 'var(--bg, #F7F7F7)', display: 'flex', flexDirection: narrow ? 'column' : 'row' }}>
      <div
        style={{
          width: 232,
          flexShrink: 0,
          background: 'var(--text, #111111)',
          padding: narrow ? '16px 16px 10px' : '24px 16px',
          boxSizing: 'border-box',
          ...(narrow ? { width: '100%' } : { position: 'sticky', top: 0, height: '100vh' }),
        }}
      >
        {isNew ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 4px 22px', color: '#FFFFFF' }}>
            <BarLogo name="Super Admin" />
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ fontFamily: 'var(--font-head, inherit)', fontWeight: 700, letterSpacing: '-.01em', fontSize: 17 }}>Super Admin</span>
              <span style={{ fontSize: 14, color: 'var(--side-muted, #C9C4B8)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</span>
            </span>
          </div>
        ) : (
          <>
            <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 17, color: '#FFFFFF', padding: '0 8px 4px' }}>
              Super Admin
            </div>
            <div style={{ fontSize: 12, color: 'var(--faint, #9CA3AF)', padding: '0 8px 24px' }}>{user?.name}</div>
          </>
        )}

        <nav style={narrow ? { display: 'flex', flexWrap: 'wrap', gap: 4 } : undefined}>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.label}
            to={item.to || item.tabs[0][0]}
            end={item.end}
            style={({ isActive: exact }, isActive = exact || rowActive(item, pathname)) => isNew ? ({
              display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, padding: '0 14px', borderRadius: 12, marginBottom: 4,
              fontWeight: isActive ? 700 : 500, fontSize: 15, textDecoration: 'none',
              background: isActive ? 'var(--side-on-bg, #F2A625)' : 'transparent', color: isActive ? 'var(--side-on-text, #1B1A17)' : '#FFFFFF',
            }) : ({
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
            {isNew && <TmcIcon name={item.icon} size={21} />}
            {item.label}
          </NavLink>
        ))}
        </nav>

        <div style={{ marginTop: narrow ? 8 : 24, maxWidth: 260 }}>
          <ThemeSwitch value={theme} onPick={pick} />
        </div>
        <button type="button" onClick={logout} style={{ border: 0, background: 'none', width: '100%', fontFamily: 'inherit', textAlign: 'left', marginTop: 8, padding: '11px 12px', fontWeight: 700, fontSize: 14, color: isNew ? 'var(--side-muted, #C9C4B8)' : '#D9D1C7', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
          {isNew && <TmcIcon name="sign-out" size={19} />}
          Sign out
        </button>
      </div>

      <div style={{ flex: 1, padding: narrow ? '24px 16px' : '36px 40px', boxSizing: 'border-box', minWidth: 0 }}>
        <VerifyNotice />
        <PageTabs rows={NAV_ITEMS} />
        <Outlet />
      </div>
    </div>
  );
}
