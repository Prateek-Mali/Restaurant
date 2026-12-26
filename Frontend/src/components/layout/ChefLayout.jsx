import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { VerifyNotice } from '../VerifyNotice';
import { useIsNew } from '../../hooks/useLook';
import { TmcIcon } from '../tmc/TmcIcon';
import { useAuth } from '../../hooks/useAuth';
import { useNarrow } from '../../hooks/useNarrow';
import { PageTabs, rowActive } from './PageTabs';
import { HelpLink } from './HelpLink';
import { WorkClock } from '../chef/WorkClock';
import { WaiterCalls } from '../chef/WaiterCalls';
import { OfflineOrders } from '../chef/OfflineOrders';
import { CounterPrinter } from '../chef/CounterPrinter';

// Pages that belong together share one row; tabs = the switch on top of them (address, name, who sees it, icon).
const TABS = [
  { to: '/haiku', label: 'Kitchen Display', short: 'Kitchen', icon: 'kitchen', end: true, roles: ['admin', 'chef', 'waiter'] },
  { label: 'Bills', icon: 'payments', tabs: [['/haiku/payments', 'Payments', ['admin', 'chef', 'cashier', 'waiter'], 'payments'], ['/haiku/quick-bill', 'Quick bill', ['admin', 'chef', 'cashier'], 'quick-bill'], ['/haiku/printer', 'Printer', ['admin', 'chef', 'cashier'], 'print']] },
  { to: '/haiku/tables', label: 'Take order', short: 'Tables', icon: 'take-order', roles: ['admin', 'waiter', 'cashier'] },
  { label: 'Bookings & pickup', short: 'Bookings', icon: 'booking', tabs: [['/haiku/bookings', 'Bookings', ['admin', 'waiter', 'cashier'], 'booking'], ['/haiku/collect', 'Collect', ['admin', 'chef', 'waiter', 'cashier'], 'cart']] },
  { to: '/tokens', label: 'Token screen', short: 'Tokens', icon: 'token-screen', roles: ['admin', 'chef', 'cashier'] },
];

// The rows this login may use. A row with one page left is that page itself, without a switch.
function rowsFor(user) {
  const may = (roles) => roles.includes(user?.role);
  const noBills = user?.role === 'chef' && !user.restaurant?.chefBills; // the admin's switch in My restaurant
  return TABS.flatMap((row) => {
    if (!row.tabs) return may(row.roles) ? [row] : [];
    const tabs = row.tabs.filter(([to, , roles]) => may(roles) && (to !== '/haiku/collect' || user.restaurant?.collect !== false) && !(noBills && ['/haiku/payments', '/haiku/quick-bill'].includes(to))); // Collect: only when the admin has it on
    if (tabs.length > 1) return [{ ...row, tabs }];
    return tabs.map(([to, label, , icon]) => ({ to, label, icon }));
  });
}

export function ChefLayout() {
  const { user, logout } = useAuth();
  const narrow = useNarrow();
  const isNew = useIsNew();
  const { pathname } = useLocation();
  const tabs = rowsFor(user);

  const tabLinks = tabs.map((tab) => (
    <NavLink
      key={tab.label}
      to={tab.to || tab.tabs[0][0]}
      end={tab.end}
      style={({ isActive: exact }, isActive = exact || rowActive(tab, pathname)) =>
        isNew
          ? narrow
            ? { flex: 1, minWidth: 0, minHeight: 58, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, fontSize: 13, fontWeight: isActive ? 700 : 500, textDecoration: 'none', color: isActive ? 'var(--side-on-bg, #F2A625)' : '#FFFFFF' }
            : { display: 'flex', alignItems: 'center', gap: 8, minHeight: 46, padding: '0 14px', borderRadius: 12, fontWeight: isActive ? 700 : 500, whiteSpace: 'nowrap', textDecoration: 'none', background: isActive ? 'var(--side-on-bg, #F2A625)' : 'transparent', color: isActive ? 'var(--side-on-text, #1B1A17)' : '#FFFFFF' }
          : narrow
          ? { flex: 1, minWidth: 0, padding: '10px 2px', textAlign: 'center', fontSize: 13, fontWeight: isActive ? 700 : 500, textDecoration: 'none', color: isActive ? 'var(--accent, #DC2626)' : 'var(--muted, #6B7280)', borderTop: `2px solid ${isActive ? 'var(--accent, #DC2626)' : 'transparent'}` }
          : { padding: '8px 18px', borderRadius: 999, fontSize: 13, fontWeight: 700, textDecoration: 'none', background: isActive ? 'var(--text, #111111)' : 'transparent', color: isActive ? '#fff' : 'var(--muted, #6B7280)' }
      }
    >
      {isNew && <TmcIcon name={tab.icon} size={20} />}
      {(narrow && tab.short) || tab.label}
    </NavLink>
  ));

  if (isNew) {
    const role = user?.role ? user.role[0].toUpperCase() + user.role.slice(1) : '';
    const two = (user?.restaurant?.name || 'R').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    return (
      <div style={{ minHeight: '100vh', width: '100%', display: 'flex', flexDirection: 'column', background: 'var(--bg, #FAF9F6)', color: 'var(--text, #1B1A17)', fontSize: 17, paddingBottom: narrow ? 58 : 0, boxSizing: 'border-box' }}>
        <div style={{ background: 'var(--side-bg, #1B1A17)', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', color: '#FFFFFF', padding: narrow ? '10px 16px' : '12px 24px', position: 'sticky', top: 0, zIndex: 30 }}>
          <a className="home-link" title="Home" href="/haiku" style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: narrow ? 1 : '0 1 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxSizing: 'border-box', fontWeight: 700, width: 40, height: 40, border: '1.5px solid var(--brass, #F2A625)', borderRadius: 10, color: 'var(--brass, #F2A625)', fontSize: 17 }}>{two}</div>
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ fontWeight: 700, letterSpacing: '-.01em', fontSize: 19, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user?.restaurant?.name || 'Restaurant'}</span>
              <span style={{ fontSize: 16, color: 'var(--side-muted, #C9C4B8)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[user?.name, role].filter(Boolean).join(', ')}</span>
            </div>
          </a>
          {!narrow && <nav style={{ display: 'flex', gap: 6, flexWrap: 'wrap', flex: '1 1 300px', minWidth: 0 }}>{tabLinks}</nav>}
          <HelpLink style={{ fontWeight: 500, padding: '0 12px' }} />
          <button onClick={logout} aria-label="Sign out" style={{ border: 0, background: 'transparent', color: '#FFFFFF', font: 'inherit', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 8, borderRadius: 12, minHeight: 44, padding: '0 12px', cursor: 'pointer' }}>
            <TmcIcon name="sign-out" size={20} />
            {!narrow && 'Sign out'}
          </button>
        </div>
        <WorkClock />
      <WaiterCalls />
        <CounterPrinter />
        <OfflineOrders style={narrow ? { margin: '14px 14px 0' } : undefined} />
      <VerifyNotice style={{ margin: narrow ? '14px 14px 0' : '18px 24px 0' }} />
        <PageTabs rows={tabs} style={{ margin: narrow ? '14px 14px 0' : '18px 24px 0' }} />
        <Outlet />
        {narrow && (
          <nav style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 40, display: 'flex', background: 'var(--side-bg, #1B1A17)', paddingBottom: 'env(safe-area-inset-bottom)' }}>{tabLinks}</nav>
        )}
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', width: '100%', background: 'var(--bg, #F7F7F7)', fontFamily: 'var(--font, Inter), system-ui, sans-serif', paddingBottom: narrow ? 56 : 0, boxSizing: 'border-box' }}>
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
          <a className="home-link" title="Home" href="/haiku" style={{ lineHeight: '44px', fontWeight: 800, fontSize: narrow ? 16 : 17, color: 'var(--text, #111111)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {user?.restaurant?.name || 'Kitchen'}
            {!narrow && <span style={{ fontWeight: 600, color: 'var(--muted, #6B7280)', fontSize: 13, marginLeft: 6 }}>Staff Tools</span>}
          </a>
          {!narrow && <div style={{ display: 'flex', gap: 6, background: 'var(--soft, #F3F4F6)', padding: 4, borderRadius: 999, overflowX: 'auto' }}>{tabLinks}</div>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: narrow ? 12 : 16, flexShrink: 0 }}>
          <div style={{ fontSize: 13, color: 'var(--muted, #6B7280)', maxWidth: narrow ? 110 : 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{narrow ? user?.name?.split(' ')[0] : user?.name}</div>
          <button onClick={logout} style={{ border: 0, background: 'none', padding: '8px 0', fontSize: 13, fontWeight: 700, color: 'var(--accent-dark, #B91C1C)', cursor: 'pointer', fontFamily: 'inherit' }}>
            Sign out
          </button>
        </div>
      </div>

      <WorkClock />
      <WaiterCalls />
      <CounterPrinter />
      <OfflineOrders style={narrow ? { margin: '14px 14px 0' } : undefined} />
      <VerifyNotice style={{ margin: narrow ? '14px 14px 0' : '18px 24px 0' }} />
      <PageTabs rows={tabs} style={{ margin: narrow ? '14px 14px 0' : '18px 24px 0' }} />
      <Outlet />

      {narrow && (
        <nav style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 40, display: 'flex', background: '#FFFFFF', borderTop: '1px solid var(--border, #E5E7EB)', paddingBottom: 'env(safe-area-inset-bottom)' }}>{tabLinks}</nav>
      )}
    </div>
  );
}
