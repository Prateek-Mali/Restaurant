import { D } from '../../components/tmc/Customer';
import { Person } from '../../components/tmc/Staff';
import { AMBER, BLUE, Empty, GREEN, IconBox, IconInput, PageHead, Panel, PURPLE, RED, col, line, page, plainInput, small } from '../../components/tmc/Admin';

// What each saved action is called. The first word of the tag picks the icon when a tag is not listed.
const ACTION = {
  'bill.paid': 'Bill paid', 'bill.quick': 'Quick bill', 'bill.cancel': 'Bill cancelled', 'order.cancel': 'Order cancelled', 'order.paid': 'Order marked paid',
  'menu.add': 'Dish added', 'menu.edit': 'Dish changed', 'menu.delete': 'Dish deleted', 'menu.happy': 'Happy hour', 'menu.availability': 'Menu switch',
  'cash.check': 'Cash counted', 'reward.set': 'Visit reward changed', 'day.close': 'Day closed', 'day.open': 'Day opened again', 'day.end': 'Day end time changed', 'expense.add': 'Expense added', 'expense.monthly': 'Monthly costs changed', 'expense.change': 'Expense changed', 'expense.delete': 'Expense deleted', 'stock.add': 'Ingredient added', 'stock.count': 'Stock counted', 'stock.cost': 'Cost changed', 'stock.waste': 'Stock wasted', 'stock.delete': 'Ingredient deleted',
  'table.add': 'Table added', 'table.move': 'Table moved', 'table.area': 'Area changed', 'table.newqr': 'New QR made', 'table.seats': 'Table type changed', 'table.plan': 'Floor plan changed', 'table.delete': 'Table deleted',
  'qr.ordering': 'QR ordering', 'qr.location': 'Location check', 'qr.phone': 'Mobile number check', 'booking.online': 'Online booking', 'booking.add': 'Booking added', 'booking.edit': 'Booking changed',
  'message.new': 'Customer message', login: 'Signed in', 'blocked.login': 'Login locked, wrong passwords', account: 'Login changed', 'staff.add': 'Staff added', 'staff.switch': 'Staff login', 'staff.remove': 'Staff removed', 'staff.shift': 'Work time corrected', 'staff.attendance': 'Attendance switch', 'report.weekly': 'Weekly report', 'stock.received': 'Stock received', theme: 'Colours changed',
};
const KIND = { bill: ['payments', GREEN], order: ['close', RED], blocked: ['location', RED], menu: ['menu', AMBER], stock: ['stock', AMBER], expense: ['money', AMBER], day: ['time', GREEN], table: ['table', D.ink], qr: ['qr-code', BLUE], booking: ['booking', PURPLE], message: ['email', BLUE], login: ['login', D.mut], staff: ['person', D.ink], account: ['password', D.ink], theme: ['colours', D.ink] };

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const PAID_BY = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' };

// The saved line turned into a title with the main fact, and a line below it.
// A line that does not match (older wording) keeps the plain name and its full text.
const READ = [
  [/^bill\.cancel/, /^Bill (\d+), (Table \S+): ₹([\d.]+) cancelled, (.*)$/, (m) => [`Bill ${m[1].padStart(4, '0')} cancelled, ${rupees(m[3])}`, `${m[2]}, ${m[4]}`]],
  [/^bill\./, /^(?:Quick bill|Bill) (\S+?)(?: \([^)]*\))?, (Table \S+|Takeaway): ₹([\d.]+) by (\w+)(.*)$/, (m) => [`Bill ${m[1].padStart(4, '0')} paid, ${rupees(m[3])}`, `${m[2]}, ${PAID_BY[m[4]] || m[4]}${m[5]}`]],
  [/^order\.cancel/, /^(Table \S+): (.*) \(₹([\d.]+)\), was \w+(?:\. Reason: (.*))?$/, (m) => [`Order cancelled, ${rupees(m[3])}${m[4] ? `: ${m[4]}` : ''}`, `${m[1]}, ${m[2]}`]],
  [/^blocked\./, /^(Table \S+): phone was (\d+) m away.*, limit (\d+) m$/, (m) => [`Customer order blocked, ${m[2]} m away`, `${m[1]}, outside the ${m[3]} m circle`]],
  [/^menu\.edit/, /^(.*): price ₹([\d.]+) → ₹([\d.]+)$/, (m) => [`Price changed, ${rupees(m[2])} to ${rupees(m[3])}`, m[1]]],
  [/^stock\.received/, /^(.*): (\S+ .*) received$/, (m) => [`${m[1]} received, ${m[2]}`, 'Stock']],
  [/^table\.newqr/, /^New QR for (Table \S+)/, (m) => [`New QR made for ${m[1]}`, 'The old QR stopped working']],
];
function readable({ action, details = '' }) {
  for (const [tag, text, make] of READ) {
    const m = tag.test(action) && details.match(text);
    if (m) return make(m);
  }
  return [ACTION[action] || (action.startsWith('blocked') ? 'Customer order blocked' : 'Change'), details];
}

function dayName(d) {
  const ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : new Date(d).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}

// Staff activity screen of the 2nd design. Activity.jsx holds the data and the filters.
export function ActivityTmc({ logs, shown, kinds, people, kind, setKind, who, setWho, q, setQ }) {
  const days = [];
  shown.forEach((l) => {
    const name = dayName(l.createdAt);
    if (days.at(-1)?.name !== name) days.push({ name, list: [] });
    days.at(-1).list.push(l);
  });

  return (
    <div style={page}>
      <PageHead title="Staff activity" sub="Who did what" />
      <div style={{ ...line, gap: 12 }}>
        <IconInput icon="time" style={{ flex: '1 1 200px' }}>
          <select className="tmc-bare" aria-label="Action" value={kind} onChange={(e) => setKind(e.target.value)} style={{ ...plainInput, fontWeight: 600 }}>
            <option value="">All actions</option>
            {Object.entries(kinds).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </IconInput>
        <IconInput icon="people" style={{ flex: '1 1 200px' }}>
          <select className="tmc-bare" aria-label="Person" value={who} onChange={(e) => setWho(e.target.value)} style={{ ...plainInput, fontWeight: 600 }}>
            <option value="">Everyone</option>
            {people.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </IconInput>
        <IconInput icon="search" style={{ flex: '2 1 240px' }}>
          <input className="tmc-bare" aria-label="Search activity" placeholder="Search table, dish, bill" value={q} onChange={(e) => setQ(e.target.value)} style={plainInput} />
        </IconInput>
      </div>

      {(logs === null || !shown.length) && <Panel><Empty>{logs === null ? 'Loading…' : 'Nothing here yet.'}</Empty></Panel>}
      {days.map((day) => (
        <Panel key={day.name} icon="booking" title={day.name} style={{ gap: 0 }}>
          {day.list.map((l) => {
            const first = l.action.split('.')[0];
            const [icon, color] = l.action === 'table.newqr' ? KIND.qr : l.action === 'qr.location' ? ['location', D.ink] : l.action === 'stock.cost' ? ['money', AMBER] : KIND[first] || ['note', D.ink];
            const [title, below] = readable(l);
            const price = title.startsWith('Price changed');
            const auto = first === 'blocked' || !l.name; // the app did it, not a person
            return (
              <div key={l._id} style={{ display: 'flex', alignItems: 'center', gap: '8px 14px', flexWrap: 'wrap', borderTop: `1px solid ${D.line}`, padding: '12px 0', marginTop: l === day.list[0] ? 14 : 0 }}>
                <span style={{ ...small, width: 86, fontVariantNumeric: 'tabular-nums' }}>{new Date(l.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })}</span>
                <IconBox icon={price ? 'money' : icon} color={price ? D.ink : color} background={price ? 'var(--brass-light, #F9E7C3)' : undefined} />
                <span style={{ ...col, flex: '1 1 130px' }}>
                  <span style={{ fontWeight: 600 }}>{title}</span>
                  <span style={{ ...small, overflowWrap: 'anywhere' }}>{below}</span>
                </span>
                <span style={{ minWidth: 190 }}><Person size={36} name={auto ? 'System' : l.name} role={auto ? 'Automatic' : l.role && l.role[0].toUpperCase() + l.role.slice(1)} /></span>
              </div>
            );
          })}
        </Panel>
      ))}
      {logs?.length > 0 && <span style={small}>Shows the last 300 actions. Each one is kept for 8 years.</span>}
    </div>
  );
}
