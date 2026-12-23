import { D } from '../../components/tmc/Customer';
import { Person } from '../../components/tmc/Staff';
import { AMBER, BLUE, Empty, GREEN, IconBox, IconInput, PageHead, Panel, PURPLE, RED, col, field, line, page, plainInput, small } from '../../components/tmc/Admin';

// What each saved action is called. The first word of the tag picks the icon when a tag is not listed.
const ACTION = {
  'bill.paid': 'Bill paid', 'bill.quick': 'Quick bill', 'order.cancel': 'Order cancelled', 'order.paid': 'Order marked paid',
  'menu.add': 'Dish added', 'menu.edit': 'Dish changed', 'menu.delete': 'Dish deleted', 'menu.availability': 'Menu switch',
  'stock.count': 'Stock counted', 'stock.cost': 'Cost changed', 'stock.waste': 'Stock wasted', 'stock.delete': 'Ingredient deleted',
  'table.add': 'Table added', 'table.move': 'Table moved', 'table.area': 'Area changed', 'table.newqr': 'New QR made', 'table.delete': 'Table deleted',
  'qr.ordering': 'QR ordering', 'qr.location': 'Location check', 'booking.online': 'Online booking', 'booking.add': 'Booking added', 'booking.edit': 'Booking changed',
  account: 'Login changed', theme: 'Colours changed',
};
const KIND = { bill: ['payments', GREEN], order: ['close', RED], blocked: ['location', RED], menu: ['menu', AMBER], stock: ['stock', BLUE], table: ['table', D.ink], qr: ['qr-code', D.ink], booking: ['booking', PURPLE], account: ['password', D.ink], theme: ['colours', D.ink] };

function dayName(d) {
  const x = new Date(d);
  const ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : x.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}

// Staff activity screen of the 2nd design. Activity.jsx holds the data and the filters.
export function ActivityTmc({ logs, shown, kinds, people, kind, setKind, who, setWho, q, setQ }) {
  const days = [];
  shown.forEach((l) => {
    const name = dayName(l.createdAt);
    if (days[days.length - 1]?.name !== name) days.push({ name, list: [] });
    days[days.length - 1].list.push(l);
  });

  return (
    <div style={page}>
      <PageHead title="Staff activity" sub="Who did what. Last 300 actions, kept for 1 year." />
      <div style={{ ...line, gap: 12 }}>
        <select aria-label="Action" value={kind} onChange={(e) => setKind(e.target.value)} style={{ ...field, flex: '1 1 180px', width: 'auto' }}>
          <option value="">All actions</option>
          {Object.entries(kinds).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <select aria-label="Person" value={who} onChange={(e) => setWho(e.target.value)} style={{ ...field, flex: '1 1 180px', width: 'auto' }}>
          <option value="">Everyone</option>
          {people.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <IconInput icon="search" style={{ flex: '2 1 240px' }}>
          <input className="tmc-bare" aria-label="Search activity" placeholder="Search table, dish, bill" value={q} onChange={(e) => setQ(e.target.value)} style={plainInput} />
        </IconInput>
      </div>

      {(logs === null || !shown.length) && <Panel><Empty>{logs === null ? 'Loading…' : 'Nothing here yet.'}</Empty></Panel>}
      {days.map((day) => (
        <Panel key={day.name} icon="booking" title={day.name} style={{ gap: 0 }}>
          {day.list.map((l) => {
            const first = l.action.split('.')[0];
            const [icon, color] = l.action === 'table.newqr' ? KIND.qr : l.action === 'qr.location' ? ['location', D.ink] : l.action === 'stock.cost' ? ['money', BLUE] : KIND[first] || ['note', D.ink];
            return (
              <div key={l._id} style={{ display: 'flex', alignItems: 'center', gap: '8px 14px', flexWrap: 'wrap', borderTop: `1px solid ${D.line}`, padding: '12px 0', marginTop: l === day.list[0] ? 14 : 0 }}>
                <span style={{ ...small, width: 86, fontVariantNumeric: 'tabular-nums' }}>{new Date(l.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                <IconBox icon={icon} color={color} />
                <span style={{ ...col, flex: '1 1 130px' }}>
                  <span style={{ fontWeight: 600 }}>{ACTION[l.action] || (first === 'blocked' ? 'Customer order blocked' : 'Change')}</span>
                  <span style={{ ...small, overflowWrap: 'anywhere' }}>{l.details}</span>
                </span>
                <span style={{ minWidth: 190 }}><Person size={36} name={l.name || 'System'} role={l.role ? l.role[0].toUpperCase() + l.role.slice(1) : 'Automatic'} /></span>
              </div>
            );
          })}
        </Panel>
      ))}
    </div>
  );
}
