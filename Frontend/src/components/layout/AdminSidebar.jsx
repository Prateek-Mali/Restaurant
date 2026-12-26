import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { PlanNotice } from '../admin/PlanNotice';
import { OfflineOrders } from '../chef/OfflineOrders';
import { CounterPrinter } from '../chef/CounterPrinter';
import tableService from '../../services/tableService';
import { applyTheme, themeName } from '../../utils/theme';
import { ThemeSwitch } from './ThemeSwitch';
import { useIsNew } from '../../hooks/useLook';
import { Segments } from '../tmc/Admin';
import { BarLogo } from '../tmc/Staff';
import { TmcIcon } from '../tmc/TmcIcon';

// Small line icons (24x24 paths), so the menu needs no icon library.
const ICONS = {
  dashboard: 'M3 3h7v7H3zM14 3h7v4h-7zM14 11h7v10h-7zM3 14h7v7H3z',
  floor: 'M4 10h16M6 10v9M18 10v9M8 6h8a2 2 0 0 1 2 2v2H6V8a2 2 0 0 1 2-2z',
  menu: 'M4 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M6 12v9M17 3c-1.7 0-3 2-3 5s1.3 4 3 4v9M17 3v18',
  bookings: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  customers: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  staff: 'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  stock: 'M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8',
  outlets: 'M3 21h18M5 21V8l7-5 7 5v13M10 21v-6h4v6',
  bills: 'M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21zM9 8h6M9 12h6',
  reports: 'M3 3v18h18M8 17v-5M13 17V8M18 17v-9',
  details: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
};

export function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d={ICONS[name]} />
    </svg>
  );
}

// Pages that belong together share one row; tabs = the switch on top of them. Every page keeps its own address,
// so a refresh, the back button and old links open the right one. At most 3 tabs: more do not fit on a phone.
const NAV_ITEMS = [
  { to: '/sonnet', label: 'Dashboard', icon: 'dashboard', end: true },
  { label: 'Tables', icon: 'floor', tabs: [['/sonnet/floor', 'Live'], ['/sonnet/floor-plan', 'Floor plan'], ['/sonnet/tables', 'QR & settings']] },
  { label: 'Bills', icon: 'bills', tabs: [['/sonnet/quick-bill', 'Quick bill'], ['/sonnet/bills', 'All bills'], ['/sonnet/bills?view=days', 'Day book']] },
  { label: 'Bookings & pickup', icon: 'bookings', tabs: [['/sonnet/bookings', 'Bookings'], ['/sonnet/collect', 'Orders to collect']] },
  { to: '/sonnet/menu', label: 'Menu', icon: 'menu' },
  { to: '/sonnet/ingredients', label: 'Stock', icon: 'stock' },
  { to: '/sonnet/customers', label: 'Customers', icon: 'customers' },
  { label: 'Staff', icon: 'staff', tabs: [['/sonnet/staff', 'Staff'], ['/sonnet/attendance', 'Attendance'], ['/sonnet/activity', 'Activity']] },
  { label: 'Money & reports', icon: 'reports', tabs: [['/sonnet/reports', 'Reports'], ['/sonnet/expenses', 'Expenses'], ['/sonnet/close-day', 'Close day']] },
  { label: 'Settings', icon: 'details', tabs: [['/sonnet/details', 'My restaurant'], ['/sonnet/printer', 'Printer'], ['/sonnet/account', 'My account']] },
];

// Only for an owner with more than one restaurant.
const OUTLETS = { to: '/sonnet/outlets', label: 'My outlets', icon: 'outlets' };

// The design's icon for each menu row (New look).
const NEW_ICON = { floor: 'table', bookings: 'booking', staff: 'people', customers: 'person', bills: 'bill', outlets: 'restaurant', details: 'note' };

const initials = (name = '') => { const w = name.split(/\s+/).filter(Boolean); return (w.length > 1 ? w.map((x) => x[0]).join('') : w[0] || 'R').slice(0, 3).toUpperCase(); };

export function AdminLayout() {
  const { user, logout } = useAuth();
  const [theme, setThemeState] = useState(() => themeName(localStorage.getItem('theme')));
  async function pickTheme(next) {
    if (next === theme) return;
    const before = theme;
    setThemeState(next);
    applyTheme(next);
    try {
      await tableService.setTheme(next);
    } catch {
      // Not saved: go back so this screen never shows colours the restaurant doesn't have.
      setThemeState(before);
      applyTheme(before);
      alert('Could not change the colours. Please try again.');
    }
  }
  const name = user?.restaurant?.name || 'Restaurant';
  const isNew = useIsNew();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const here = pathname + search;
  const group = NAV_ITEMS.find((item) => item.tabs?.some(([to]) => to === here));
  const [menuOpen, setMenuOpen] = useState(false); // phones only: the side menu slides in

  return (
    <div className="admin-shell" onKeyDown={(e) => e.key === 'Escape' && setMenuOpen(false)} style={{ minHeight: '100vh', width: '100%', fontFamily: 'var(--font, Inter), system-ui, sans-serif', background: 'var(--bg, #F7F7F7)', display: 'flex', color: 'var(--text, #1F2937)' }}>
      {/* Top bar and backdrop show only on phones (styles/tmc.css, .admin-*). */}
      <div className="admin-topbar">
        <button type="button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <a className="home-link" title="Home" href="/sonnet">{name}</a>
      </div>
      {menuOpen && <div className="admin-backdrop" onClick={() => setMenuOpen(false)} />}
      <aside className={`admin-side${menuOpen ? ' open' : ''}`} style={{ width: isNew ? 236 : 268, flexShrink: 0, background: 'var(--side-bg, #FFFFFF)', color: 'var(--side-text, inherit)', borderRight: '1px solid var(--side-line, var(--border, #E5E7EB))', boxSizing: 'border-box', position: 'sticky', top: 0, height: '100vh', display: 'flex', flexDirection: 'column' }}>
        <a className="home-link" title="Home" href="/sonnet" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 18px', borderBottom: '1px solid var(--side-line, var(--border, #EEEEEE))' }}>
          {isNew ? <BarLogo name={name} /> : <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--side-on-bg, var(--accent, #DC2626))', color: 'var(--side-on-text, #fff)', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>{initials(name)}</div>}
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: isNew ? 700 : 600, fontFamily: isNew ? 'var(--font-head, serif)' : 'inherit', fontSize: isNew ? 17 : 15.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</div>
            <div style={{ fontSize: isNew ? 16 : 12.5, color: 'var(--side-muted, var(--muted, #6B7280))' }}>Admin console</div>
          </div>
        </a>

        <nav onClick={() => setMenuOpen(false)} style={{ padding: '12px', flex: 1, overflowY: 'auto' }}>
          {(user?.outlets ? [OUTLETS, ...NAV_ITEMS] : NAV_ITEMS).map((item) => (
            <NavLink
              key={item.label}
              to={item.to || item.tabs[0][0]}
              end={item.end}
              style={({ isActive: exact }, isActive = exact || item.tabs?.some(([to]) => to === pathname)) => ({
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '11px 14px',
                borderRadius: 10,
                marginBottom: 4,
                fontWeight: isActive ? 600 : 400,
                fontSize: 15,
                textDecoration: 'none',
                background: isActive ? 'var(--side-on-bg, var(--accent-light, #FEF2F2))' : 'transparent',
                color: isActive ? 'var(--side-on-text, var(--accent-dark, #B91C1C))' : 'var(--side-muted, var(--muted, #4B5563))',
                ...(isNew && { minHeight: 44, boxSizing: 'border-box', padding: '0 14px', borderRadius: 12, fontSize: 17, fontWeight: isActive ? 700 : 500, ...(!isActive && { color: '#FFFFFF' }) }),
              })}
            >
              {isNew ? <TmcIcon name={NEW_ICON[item.icon] || item.icon} size={21} /> : <Icon name={item.icon} />}
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div style={{ padding: 12, borderTop: '1px solid var(--side-line, var(--border, #EEEEEE))' }}>
          {/* Look for every screen of this restaurant (admin, staff, customer phones). */}
          <ThemeSwitch value={theme} onPick={pickTheme} />
          <button onClick={logout} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '11px', border: 0, borderRadius: 10, background: 'var(--side-soft, var(--soft, #F3F4F6))', color: 'var(--side-text, var(--text, #1F2937))', fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </div>
      </aside>

      <main className="admin-main" style={{ flex: 1, padding: '44px 48px', boxSizing: 'border-box', minWidth: 0 }}>
        <div style={{ maxWidth: 1280, margin: '0 auto' }}>
          <PlanNotice />
          <OfflineOrders style={{ margin: '0 0 18px' }} />
          <CounterPrinter />
          {group && (
            <div role="group" aria-label={`${group.label} pages`} style={{ maxWidth: 520, marginBottom: 20, fontSize: 17 }}>
              <Segments pad={4} value={here} onChange={(to) => to !== here && navigate(to)} options={group.tabs} />
            </div>
          )}
          <Outlet />
        </div>
      </main>
    </div>
  );
}
