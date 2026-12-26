import { Link } from 'react-router-dom';
import { D } from '../../components/tmc/Customer';
import { NumberCard, RankBar, StaffButton, StatusLabel } from '../../components/tmc/Staff';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { Empty, GREEN, IconBox, PageHead, Panel, Table, col, page, small, td } from '../../components/tmc/Admin';
import { QrOrderingSwitch } from '../../components/admin/QrOrderingSwitch';
import { WaveChart, ChartStyle, WAVE } from '../../components/admin/WaveChart';
import { useInk } from '../../hooks/useLook';
import { useSmooth } from '../../hooks/useSmooth';
import { qtyText, whatsappLink } from '../../services/ingredientService';
import { formatCurrency } from '../../utils/formatCurrency';

const asButton = { minHeight: 44, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', borderRadius: 12, fontWeight: 600, whiteSpace: 'nowrap', textDecoration: 'none' };
const row = { display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'stretch' };

function HourBars({ bars, peakHour, hourLabel, hourLong }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  const up = useSmooth(bars.map((b) => b.value / max), useInk());
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 230 }}>
      {bars.map((b, i) => (
        <div key={b.hour} title={`${hourLong(b.hour)}: ${formatCurrency(b.value)}`} style={{ ...col, flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 8 }}>
          <div style={{ width: '100%', height: `${Math.round(up[i] * 100)}%`, minHeight: 6, borderRadius: '6px 6px 0 0', background: !b.value ? D.soft : b.hour === peakHour ? D.brass : D.a }} />
          <span style={small}>{hourLabel(b.hour)}</span>
        </div>
      ))}
    </div>
  );
}

// Dashboard of the 2nd design. Dashboard.jsx works out the numbers.
export function DashboardTmc({ popular, thisWeek, thisMonth, onExcel, cards, hourBars, peakHour, peakValue, hourLabel, hourLong, chart, setChart, topDishes, photoOf, lowStock, orders, restaurantName }) {
  return (
    <div style={page}>
      <PageHead title="Dashboard" sub={`${new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}. This week ${formatCurrency(thisWeek)}, this month ${formatCurrency(thisMonth)}`}>
        <StaffButton kind="second" icon="download" onClick={onExcel}>Download Excel (30 days)</StaffButton>
        <Link to="/sonnet/reports" style={{ ...asButton, background: D.a, color: '#FFFFFF' }}><TmcIcon name="reports" size={19} stroke={2.1} />Open reports</Link>
      </PageHead>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14 }}>
        {cards.map((c) => <NumberCard key={c.label} {...c} />)}
      </div>

      {popular && (
        <Panel title="Most popular, last 30 days" icon="reports" right={<Link to="/sonnet/reports" style={{ ...asButton, background: 'var(--accent-light, #EFECE5)', color: D.ink }}>See all</Link>}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(230px, 100%), 1fr))', gap: 14 }}>
            {popular.map((c) => (
              <div key={c.label} style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <IconBox icon={c.icon} />
                <span style={{ ...col, overflowWrap: 'anywhere' }}><span style={small}>{c.label}</span><b style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2 }}>{c.value}</b><span style={small}>{c.delta}</span></span>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <div style={row}>
        <Panel title="Sales by hour" icon="time" style={{ flex: '3 1 480px', maxWidth: '100%' }} right={<ChartStyle value={chart} options={[['wave', 'Wave'], ['plain', 'Bars']]} onChange={setChart} />}>
          <span style={small}>{peakHour >= 0 ? `Busiest: ${hourLong(peakHour)}, ${formatCurrency(peakValue)}` : 'No sales yet today'}</span>
          {chart === 'wave' ? (
            <WaveChart title="Sales by hour" labels={hourBars.map((b) => hourLong(b.hour))} series={[{ name: 'Sales', colour: WAVE.main, values: hourBars.map((b) => b.value) }]} format={formatCurrency} />
          ) : (
            <HourBars bars={hourBars} {...{ peakHour, hourLabel, hourLong }} />
          )}
        </Panel>
        <Panel title="Top dishes today" icon="new" style={{ flex: '2 1 320px' }}>
          {!topDishes.length && <Empty>No orders yet today.</Empty>}
          {topDishes.map((d) => <RankBar key={d.name} photo={photoOf[d.name]} name={d.name} right={`${d.qty} sold, ${formatCurrency(d.sales)}`} share={(d.sales / topDishes[0].sales) * 100} />)}
        </Panel>
      </div>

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
            <Table bare min={540} cols={[['Table', '12%'], ['Items', '11%'], ['Distance', '16%'], ['Time', '16%'], ['Total', '17%'], ['Status', '28%']]}>
              {orders.map((o) => (
                <tr key={o._id}>
                  <td style={{ ...td, fontWeight: 700 }}><span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><TmcIcon name="table" size={18} />T{o.table?.tableNumber ?? '–'}</span></td>
                  <td style={td}>{o.items.length}</td>
                  <td style={{ ...td, color: D.mut }} title={o.gpsAccuracyM != null ? `GPS is right to about ${o.gpsAccuracyM} m` : undefined}>{o.distanceM != null ? `${o.distanceM} m` : '–'}</td>
                  <td style={{ ...td, color: D.mut }}>{new Date(o.createdAt).toDateString() === new Date().toDateString() ? new Date(o.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : new Date(o.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}</td>
                  <td style={{ ...td, fontWeight: 600 }}>{formatCurrency(o.totalAmount)}</td>
                  <td style={td}><StatusLabel status={['paid', 'cancelled'].includes(o.status) ? 'noshow' : o.status} icon={{ paid: 'yes', cancelled: 'close' }[o.status]}>{{ paid: 'Paid', cancelled: 'Cancelled' }[o.status]}</StatusLabel></td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      </div>
      <QrOrderingSwitch />
    </div>
  );
}
