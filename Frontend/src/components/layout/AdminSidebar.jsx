import { NavLink, Outlet } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import tableService from '../../services/tableService';
import { applyTheme } from '../../utils/theme';

// Small line icons (24x24 paths), so the menu needs no icon library.
const ICONS = {
  dashboard: 'M3 3h7v7H3zM14 3h7v4h-7zM14 11h7v10h-7zM3 14h7v7H3z',
  floor: 'M4 10h16M6 10v9M18 10v9M8 6h8a2 2 0 0 1 2 2v2H6V8a2 2 0 0 1 2-2z',
  menu: 'M4 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M6 12v9M17 3c-1.7 0-3 2-3 5s1.3 4 3 4v9M17 3v18',
  tables: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM19 19h2v2h-2zM14 19h2',
  bookings: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  staff: 'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  stock: 'M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8',
  reports: 'M3 3v18h18M8 17v-5M13 17V8M18 17v-9',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
};

export function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d={ICONS[name]} />
    </svg>
  );
}

const NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/admin/floor', label: 'Live tables', icon: 'floor' },
  { to: '/admin/menu', label: 'Menu', icon: 'menu' },
  { to: '/admin/tables', label: 'Tables & QR', icon: 'tables' },
  { to: '/admin/bookings', label: 'Bookings', icon: 'bookings' },
  { to: '/admin/staff', label: 'Staff', icon: 'staff' },
  { to: '/admin/ingredients', label: 'Stock', icon: 'stock' },
  { to: '/admin/reports', label: 'Reports', icon: 'reports' },
  { to: '/admin/activity', label: 'Activity', icon: 'activity' },
];

const initials = (name = '') => { const w = name.split(/\s+/).filter(Boolean); return (w.length > 1 ? w.map((x) => x[0]).join('') : w[0] || 'R').slice(0, 3).toUpperCase(); };

export function AdminLayout() {
  const { user, logout } = useAuth();
  const [theme, setThemeState] = useState(() => localStorage.getItem('theme') || 'classic');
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

  return (
    <div style={{ minHeight: '100vh', width: '100%', fontFamily: 'Inter, system-ui, sans-serif', background: 'var(--bg, #F7F7F7)', display: 'flex', color: 'var(--text, #1F2937)' }}>
      <aside style={{ width: 268, flexShrink: 0, background: '#FFFFFF', borderRight: '1px solid var(--border, #E5E7EB)', boxSizing: 'border-box', position: 'sticky', top: 0, height: '100vh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 18px', borderBottom: '1px solid var(--border, #EEEEEE)' }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--accent, #DC2626)', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>{initials(name)}</div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 15.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</div>
            <div style={{ fontSize: 12.5, color: 'var(--muted, #6B7280)' }}>Admin console</div>
          </div>
        </div>

        <nav style={{ padding: '12px', flex: 1, overflowY: 'auto' }}>
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '11px 14px',
                borderRadius: 10,
                marginBottom: 4,
                fontWeight: isActive ? 600 : 400,
                fontSize: 15,
                textDecoration: 'none',
                background: isActive ? 'var(--accent-light, #FEF2F2)' : 'transparent',
                color: isActive ? 'var(--accent-dark, #B91C1C)' : 'var(--muted, #4B5563)',
              })}
            >
              <Icon name={item.icon} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div style={{ padding: 12, borderTop: '1px solid var(--border, #EEEEEE)' }}>
          {/* Colours for every screen of this restaurant (admin, staff, customer phones). */}
          <div style={{ fontSize: 12.5, color: 'var(--muted, #6B7280)', margin: '0 2px 6px' }}>Colours</div>
          <div style={{ display: 'flex', gap: 4, padding: 3, borderRadius: 10, background: 'var(--soft, #F3F4F6)', marginBottom: 10 }}>
            {[['classic', 'Classic'], ['chilli', 'Chilli']].map(([key, label]) => {
              const on = theme === key;
              return (
                <button key={key} onClick={() => pickTheme(key)} style={{ flex: 1, padding: '7px 0', border: 0, borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13.5, fontWeight: on ? 600 : 400, background: on ? '#FFFFFF' : 'transparent', color: on ? 'var(--text, #1F2937)' : 'var(--muted, #6B7280)', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none' }}>
                  {label}
                </button>
              );
            })}
          </div>
          <button onClick={logout} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '11px', border: 0, borderRadius: 10, background: 'var(--soft, #F3F4F6)', color: 'var(--text, #1F2937)', fontWeight: 600, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </div>
      </aside>

      <main style={{ flex: 1, padding: '44px 48px', boxSizing: 'border-box', minWidth: 0 }}>
        <div style={{ maxWidth: 1280, margin: '0 auto' }}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
