import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import orderService from '../../services/orderService';
import ingredientService, { byNeed, isLow, qtyText } from '../../services/ingredientService';
import restaurantService from '../../services/restaurantService';
import { formatCurrency } from '../../utils/formatCurrency';
import { LATE_MIN, formatElapsedLabel, getElapsedMinutes } from '../../utils/formatElapsedTime';
import { Problem } from '../Problem';
import { TmcIcon } from '../tmc/TmcIcon';
import { D } from '../tmc/Customer';
import { AMBER, GREEN, IconBox, Panel, RED, col, small } from '../tmc/Admin';

const oldest = (a, b) => new Date(a.createdAt) - new Date(b.createdAt);
const more = (list, words) => (list.length > 1 ? ` ${list.length - 1} more ${words}.` : '');

// At most one of each: the latest order, a served table that did not pay, the stock that is needed most.
// Last: safety switches that are open.
function todo([orders, { tabs }, stock, { safe = {}, discountLimit = 50 }]) {
  const late = orders.filter((o) => getElapsedMinutes(o.createdAt) >= LATE_MIN).sort(oldest);
  const unpaid = tabs.filter((t) => t.orders.every((o) => o.status === 'served')).sort((a, b) => oldest(a.orders[0], b.orders[0]));
  const low = stock.filter(isLow).sort(byNeed);
  const [o, t, i] = [late[0], unpaid[0], low[0]];
  const step = o && (o.status === 'ready' ? 'The food is ready. Serve it.' : o.status === 'preparing' ? 'Still cooking.' : o.acceptedAt ? 'Not cooking yet.' : 'Nobody confirmed it yet.');
  return [
    o && { key: 'late', icon: 'time', color: RED, title: `${o.token ? `Token ${o.token}` : `Table ${o.table?.tableNumber ?? '–'}`} is waiting ${formatElapsedLabel(getElapsedMinutes(o.createdAt))}`, text: step + more(late, 'late'), to: '/haiku' },
    t && { key: 'unpaid', icon: 'payments', color: AMBER, title: `Table ${t.table.tableNumber} has not paid ${formatCurrency(t.orders.reduce((s, x) => s + x.totalAmount, 0))}`, text: `All food is served.${more(unpaid, 'not paid')}`, to: `/sonnet/floor/${t.table.tableId}?bill=1` },
    i && { key: 'stock', icon: 'stock', color: AMBER, title: i.stock < 0 ? `Count ${i.name} again` : `Buy ${i.name}`, text: (i.stock < 0 ? 'The app shows less than zero.' : `${qtyText(i.stock)} ${i.unit} left.`) + more(low, 'to check'), to: '/sonnet/ingredients' },
    safe.location === false && { key: 'location', icon: 'location', color: AMBER, title: 'The location check is off', text: 'Anyone with a photo of the QR can order from home.', to: '/sonnet/tables' },
    safe.discountPin === false && { key: 'pin', icon: 'discount', color: AMBER, title: 'Set a payment PIN for the admin', text: `Without it nobody but the admin can give more than ${discountLimit}% off.`, to: '/sonnet/staff' },
  ].filter(Boolean);
}

export function DoNow() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = () => Promise.all([orderService.getKitchenOrders(), orderService.getFloor(), ingredientService.getAll(), restaurantService.getMine()]).then((d) => { setData(d); setFailed(false); }).catch(() => setFailed(true));
  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);
  const list = data ? todo(data) : [];
  return (
    <Panel title="Do this now" icon="new">
      {failed && <Problem onRetry={load} style={{ marginBottom: 0 }}>Could not check what needs you. Check the internet and try again.</Problem>}
      {!data && !failed && <span style={small}>Checking…</span>}
      {data && !failed && !list.length && <span style={{ display: 'flex', alignItems: 'center', gap: 10, color: GREEN, fontWeight: 700, fontSize: 19 }}><TmcIcon name="yes" size={24} stroke={2.4} />All good</span>}
      {list.map((x) => (
        <div key={x.key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <IconBox icon={x.icon} color={x.color} />
          <span style={{ ...col, flex: 1 }}><b>{x.title}</b><span style={small}>{x.text}</span></span>
          <Link to={x.to} aria-label={`Open: ${x.title}`} style={{ minHeight: 44, boxSizing: 'border-box', display: 'flex', alignItems: 'center', padding: '0 18px', borderRadius: 12, fontWeight: 600, textDecoration: 'none', background: D.a, color: '#FFFFFF' }}>Open</Link>
        </div>
      ))}
    </Panel>
  );
}
