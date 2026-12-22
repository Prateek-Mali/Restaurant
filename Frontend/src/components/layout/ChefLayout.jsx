import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useNarrow } from '../../hooks/useNarrow';
import { WaiterCalls } from '../chef/WaiterCalls';

const TABS = [
  { to: '/chef', label: 'Kitchen Display', short: 'Kitchen', end: true, roles: ['admin', 'chef', 'waiter'] },
  { to: '/chef/payments', label: 'Payments', short: 'Payments', end: false, roles: ['admin', 'chef', 'cashier'] },
  { to: '/chef/quick-bill', label: 'Quick bill', short: 'Quick bill', end: false, roles: ['admin', 'chef', 'cashier'] },
  { to: '/chef/tables', label: 'Take order', short: 'Tables', end: false, roles: ['admin', 'waiter', 'cashier'] },
  { to: '/chef/bookings', label: 'Bookings', short: 'Bookings', end: false, roles: ['admin', 'waiter', 'cashier'] },
  { to: '/tokens', label: 'Token screen', short: 'Tokens', end: false, roles: ['admin', 'chef', 'cashier'] },
];

export function ChefLayout() {
  const { user, logout } = useAuth();
  const narrow = useNarrow();
  const tabs = TABS.filter((tab) => tab.roles.includes(user?.role));

  const tabLinks = tabs.map((tab) => (
    <NavLink
      key={tab.to}
      to={tab.to}
      end={tab.end}
      style={({ isActive }) =>
        narrow
          ? { flex: 1, minWidth: 0, padding: '10px 2px', textAlign: 'center', fontSize: 13, fontWeight: isActive ? 700 : 500, textDecoration: 'none', color: isActive ? 'var(--accent, #DC2626)' : 'var(--muted, #6B7280)', borderTop: `2px solid ${isActive ? 'var(--accent, #DC2626)' : 'transparent'}` }
          : { padding: '8px 18px', borderRadius: 999, fontSize: 13, fontWeight: 700, textDecoration: 'none', background: isActive ? 'var(--text, #111111)' : 'transparent', color: isActive ? '#fff' : 'var(--muted, #6B7280)' }
      }
    >
      {narrow ? tab.short : tab.label}
    </NavLink>
  ));

  return (
    <div style={{ minHeight: '100vh', width: '100%', fontFamily: 'var(--font, Inter), system-ui, sans-serif', paddingBottom: narrow ? 56 : 0, boxSizing: 'border-box' }}>
      <div
        style={{
          height: narrow ? 50 : 60,
          background: '#FFFFFF',
          borderBottom: '1px solid var(--border, #E5E7EB)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: narrow ? '0 16px' : '0 24px',
          boxSizing: 'border-box',
          position: 'sticky',
          top: 0,
          zIndex: 30,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: narrow ? 16 : 17, color: 'var(--text, #111111)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {user?.restaurant?.name || 'Kitchen'}
            {!narrow && <span style={{ fontWeight: 600, color: 'var(--muted, #6B7280)', fontSize: 13, marginLeft: 6 }}>Staff Tools</span>}
          </div>
          {!narrow && <div style={{ display: 'flex', gap: 6, background: 'var(--soft, #F3F4F6)', padding: 4, borderRadius: 999 }}>{tabLinks}</div>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: narrow ? 12 : 16, flexShrink: 0 }}>
          <div style={{ fontSize: 13, color: 'var(--muted, #6B7280)', maxWidth: narrow ? 110 : 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{narrow ? user?.name?.split(' ')[0] : user?.name}</div>
          <button onClick={logout} style={{ border: 0, background: 'none', padding: '8px 0', fontSize: 13, fontWeight: 700, color: 'var(--accent-dark, #B91C1C)', cursor: 'pointer', fontFamily: 'inherit' }}>
            Sign out
          </button>
        </div>
      </div>

      <WaiterCalls />
      <Outlet />

      {narrow && (
        <nav style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 40, display: 'flex', background: '#FFFFFF', borderTop: '1px solid var(--border, #E5E7EB)', paddingBottom: 'env(safe-area-inset-bottom)' }}>{tabLinks}</nav>
      )}
    </div>
  );
}
