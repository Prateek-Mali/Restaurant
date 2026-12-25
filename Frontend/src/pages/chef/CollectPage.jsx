import { Link, useLocation } from 'react-router-dom';
import collectService from '../../services/collectService';
import { CollectOrders } from '../../components/chef/CollectOrders';
import { D } from '../../components/tmc/Customer';
import { StaffButton, Switch } from '../../components/tmc/Staff';
import { useAuth } from '../../hooks/useAuth';
import { useCopy } from '../../hooks/useCopy';
import { useSwitch } from '../../hooks/useSwitch';

// Admin: turns ordering on the public menu page on or off.
function OnlineCard({ restaurantId }) {
  const { on, flip, busy, problem } = useSwitch(collectService.getOnline, collectService.setOnline, 'order and collect');
  const [copied, copy] = useCopy(`${window.location.origin}/r/${restaurantId}/menu`);
  if (on === null) return problem;
  return (
    <div style={{ background: '#FFFFFF', border: `1px solid ${D.line}`, borderRadius: 16, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
      {problem}
      <div style={{ flex: '1 1 240px' }}>
        <strong>Order and collect: {on ? 'on' : 'off'}</strong>
        <div style={{ color: D.mut }}>{on ? 'Customers can order from your website menu and pay to your UPI ID.' : 'Turn on to take orders from your website menu.'} <Link to="/sonnet/details" style={{ color: 'inherit' }}>UPI ID, phone and opening hours</Link></div>
      </div>
      {on && <StaffButton kind="second" onClick={copy}>{copied ? 'Copied' : 'Copy menu link'}</StaffButton>}
      <Switch on={on} label="Order and collect" disabled={busy} onClick={flip} />
    </div>
  );
}

// Orders from the website menu: check the payment, call, confirm, cook, hand over.
export function CollectPage() {
  const { user } = useAuth();
  const inAdmin = useLocation().pathname.startsWith('/sonnet');
  return (
    <div style={{ padding: inAdmin ? 0 : '20px 16px 32px', display: 'flex', flexDirection: 'column', gap: 16, color: D.ink, fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontSize: 16, lineHeight: 1.45 }}>
      <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.15 }}>Orders to collect</h1>
      {user?.role === 'admin' && user.restaurant && <OnlineCard restaurantId={user.restaurant.id} />}
      <CollectOrders />
    </div>
  );
}
