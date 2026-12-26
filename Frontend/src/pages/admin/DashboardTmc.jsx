import { Link } from 'react-router-dom';
import { D } from '../../components/tmc/Customer';
import { NumberCard, StaffButton, StatusLabel } from '../../components/tmc/Staff';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { AMBER, Empty, GREEN, IconBox, PageHead, Panel, Table, col, page, small, td } from '../../components/tmc/Admin';
import { DoNow } from '../../components/admin/DoNow';
import { useInk } from '../../hooks/useLook';
import { useSmooth } from '../../hooks/useSmooth';
import { qtyText, whatsappLink } from '../../services/ingredientService';
import { formatCurrency } from '../../utils/formatCurrency';

const asButton = { minHeight: 44, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', borderRadius: 12, fontWeight: 600, whiteSpace: 'nowrap', textDecoration: 'none' };
const row = { display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'stretch' };

function HourBars({ bars, peakHour, hourLabel, hourLong }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  const up = useSmooth(bars.map((b) => b.value / max), useInk());
  const every = window.innerWidth < 700 ? Math.ceil(bars.length / 6) : 1; // a phone has room for about 6 hour names
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 230 }}>
      {bars.map((b, i) => (
        <div key={b.hour} title={`${hourLong(b.hour)}: ${formatCurrency(b.value)}`} style={{ ...col, flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 8 }}>
          <div style={{ width: '100%', height: `${Math.round(up[i] * 100)}%`, minHeight: 6, borderRadius: '6px 6px 0 0', background: !b.value ? D.soft : b.hour === peakHour ? D.brass : D.a }} />
          <span style={{ ...small, whiteSpace: 'nowrap' }}>{i % every ? '\u00a0' : hourLabel(b.hour)}</span>
        </div>
      ))}
    </div>
  );
}

// Dashboard of the 2nd design. Dashboard.jsx works out the numbers.
export function DashboardTmc({ thisWeek, thisMonth, onExcel, cards, hourBars, peakHour, peakValue, hourLabel, hourLong, lowStock, orders, allowedM, restaurantName }) {
  return (
    <div style={page}>
      <PageHead title="Dashboard" sub={`${new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}. This week ${formatCurrency(thisWeek)}, this month ${formatCurrency(thisMonth)}`}>
        <StaffButton kind="second" icon="download" onClick={onExcel}>Download Excel (30 days)</StaffButton>
        <Link to="/sonnet/reports" style={{ ...asButton, background: D.a, color: '#FFFFFF' }}><TmcIcon name="reports" size={19} stroke={2.1} />Open reports</Link>
      </PageHead>

      <DoNow />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14 }}>
        {cards.map((c) => <NumberCard key={c.label} {...c} />)}
      </div>

      <Panel title="Sales by hour" icon="time">
        <span style={small}>{peakHour >= 0 ? `Busiest: ${hourLong(peakHour)}, ${formatCurrency(peakValue)}` : 'No sales yet today'}</span>
        <HourBars bars={hourBars} {...{ peakHour, hourLabel, hourLong }} />
      </Panel>

      <div style={row}>
        <Panel title="Low stock" icon="problem" style={{ flex: '2 1 340px' }} right={<Link to="/sonnet/ingredients" style={{ ...asButton, background: 'var(--accent-light, #EFECE5)', color: D.ink }}><TmcIcon name="stock" size={19} />Manage stock</Link>}>
          {!lowStock.length && <Empty>Everything is stocked.</Empty>}
          {lowStock.slice(0, 6).map((i) => (
            <div key={i._id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <IconBox icon="stock" />
              <span style={{ ...col, flex: 1 }}>
                <span style={{ fontWeight: 600 }}>{i.name}</span>
                <span style={small}>{qtyText(i.stock)} {i.unit} left</span>
              </span>
              {i.supplierPhone && <a href={whatsappLink(i.supplierPhone, i.supplierName, [i], restaurantName)} target="_blank" rel="noreferrer" style={{ ...asButton, color: GREEN, border: `1.5px solid ${D.line}` }}><TmcIcon name="whatsapp" size={19} />WhatsApp</a>}
            </div>
          ))}
        </Panel>
        <Panel title="Recent orders" icon="cart" style={{ flex: '3 1 500px', maxWidth: '100%' }}>
          {!orders.length ? (
            <Empty>No orders yet.</Empty>
          ) : (
            <Table bare min={460} cols={[['Table', '16%'], ['Items', '14%'], ['Time', '20%'], ['Total', '20%'], ['Status', '30%']]}>
              {orders.map((o) => (
                <tr key={o._id}>
                  <td style={{ ...td, fontWeight: 700 }}><span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><TmcIcon name="table" size={18} />T{o.table?.tableNumber ?? '–'}</span></td>
                  <td style={td}>{o.items.length}</td>
                  <td style={{ ...td, color: D.mut }}>{new Date(o.createdAt).toDateString() === new Date().toDateString() ? new Date(o.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : new Date(o.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}</td>
                  <td style={{ ...td, fontWeight: 600 }}>{formatCurrency(o.totalAmount)}</td>
                  <td style={td}><StatusLabel status={['paid', 'cancelled'].includes(o.status) ? 'noshow' : o.status} icon={{ paid: 'yes', cancelled: 'close' }[o.status]}>{{ paid: 'Paid', cancelled: 'Cancelled' }[o.status]}</StatusLabel>{o.distanceM > allowedM && <div style={{ color: AMBER, fontWeight: 600, marginTop: 4 }}>Far away</div>}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      </div>
    </div>
  );
}
