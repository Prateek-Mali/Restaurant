import { QrOrderingSwitch } from '../../components/admin/QrOrderingSwitch';
import { useEffect, useState } from 'react';
import paymentService from '../../services/paymentService';
import reportService from '../../services/reportService';
import orderService from '../../services/orderService';
import tableService from '../../services/tableService';
import { dayOfSale, daysAgo, downloadExcel, paidFor, soldAt, sortOrders, totalOf } from './Reports';
import { Link } from 'react-router-dom';
import ingredientService, { byNeed, qtyText, isLow, whatsappLink } from '../../services/ingredientService';
import { useAuth } from '../../hooks/useAuth';
import { Problem } from '../../components/Problem';
import { StatCard } from '../../components/admin/StatCard';
import { formatCurrency } from '../../utils/formatCurrency';
import { getElapsedMinutes } from '../../utils/formatElapsedTime';
import { useIsNew } from '../../hooks/useLook';
import { WaveChart, ChartStyle, useChartStyle, WAVE } from '../../components/admin/WaveChart';
import { DashboardTmc } from './DashboardTmc';
import menuService from '../../services/menuService';
import { thumb } from '../../components/customer/MenuItemCard';

const STATUS_META = {
  placed: ['var(--amber-bg, #FDF0DC)', 'var(--amber, #B8862C)'],
  preparing: ['var(--amber-bg, #FDF0DC)', 'var(--amber, #B8862C)'],
  ready: ['var(--green-bg, #DCFCE7)', 'var(--green, #15803D)'],
  served: ['var(--soft, #F3F4F6)', 'var(--muted, #6B7280)'],
  paid: ['var(--soft, #F3F4F6)', 'var(--muted, #6B7280)'],
  cancelled: ['var(--soft, #F3F4F6)', 'var(--muted, #6B7280)'],
};

// Money made in the last so many days, today included.
function sumRange(revenueByDate, days) {
  const keys = new Set(Array.from({ length: days }, (_, i) => daysAgo(i)));
  return revenueByDate.filter((d) => keys.has(d._id)).reduce((sum, d) => sum + d.revenue, 0);
}

export function Dashboard() {
  const isNew = useIsNew();
  const [chart, setChart] = useChartStyle();
  const [revenue, setRevenue] = useState(null);
  const [allOrders, setAllOrders] = useState([]);
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lowStock, setLowStock] = useState([]);
  const [photoOf, setPhotoOf] = useState({}); // dish name -> photo, for the top dishes bars (New look)
  const { user } = useAuth();

  function load() {
    setLoading(true);
    ingredientService.getAll().then((list) => setLowStock(list.filter(isLow).sort(byNeed))).catch(() => {});
    menuService.getAllMenuItems().then((list) => setPhotoOf(Object.fromEntries(list.filter((m) => m.imageUrl).map((m) => [m.name, thumb(m.imageUrl)])))).catch(() => {});
    Promise.all([paymentService.getRevenueSummary(), orderService.getAllOrders(), tableService.getAllTables()])
      .then(([revenueData, all, tableList]) => {
        setRevenue(revenueData);
        setAllOrders(all);
        setTables(tableList);
      })
      .catch(() => {}) // revenue stays null, shown as a problem below
      .finally(() => setLoading(false));
  }
  useEffect(load, []);

  if (loading) {
    return <div style={{ color: 'var(--muted, #6B7280)', fontSize: 'var(--fs-14, 14px)' }}>Loading dashboard…</div>;
  }
  if (!revenue) return <Problem onRetry={load}>Could not load the dashboard. Check the internet and try again.</Problem>;

  const orders = allOrders.slice(0, 6);
  const thisWeek = sumRange(revenue.revenueByDate, 7);
  const thisMonth = sumRange(revenue.revenueByDate, 30);

  // Today vs yesterday. Sales are paid orders, on the day they were paid, like in Reports.
  // ponytail: counts all orders on the client; move to an API sum if a restaurant has many thousands.
  const dayOrders = (offset) => sortOrders(allOrders.filter((o) => dayOfSale(o) === daysAgo(offset))).paid;
  const todayOrders = dayOrders(0);
  const yOrders = dayOrders(1);
  const todaySales = totalOf(todayOrders);
  const ySales = totalOf(yOrders);
  const avg = (list, total) => (list.length ? Math.round(total / list.length) : 0);
  const vsYesterday = (now, before) => {
    if (!before) return { delta: now ? 'First sales vs yesterday' : 'No sales yet', tone: 'muted' };
    const pct = Math.round(((now - before) / before) * 100);
    return { delta: `${pct >= 0 ? '↑' : '↓'} ${Math.abs(pct)}% vs yesterday`, tone: pct >= 0 ? 'good' : 'bad' };
  };
  const busyTables = tables.filter((t) => t.status === 'occupied').length;
  const cards = [
    { icon: 'money', label: 'Today sales', value: formatCurrency(todaySales), ...vsYesterday(todaySales, ySales) },
    { icon: 'cart', label: 'Paid orders', value: String(todayOrders.length), ...vsYesterday(todayOrders.length, yOrders.length) },
    { icon: 'bill', label: 'Avg bill', value: formatCurrency(avg(todayOrders, todaySales)), ...vsYesterday(avg(todayOrders, todaySales), avg(yOrders, ySales)) },
    { icon: 'table', label: 'Tables busy', value: `${busyTables}/${tables.length}`, delta: 'Live occupancy', tone: 'good' },
    { icon: 'stock', label: 'Low stock', value: String(lowStock.length), delta: lowStock.length ? 'Needs reorder' : 'All stocked', tone: lowStock.length ? 'bad' : 'good' },
  ];

  // Sales by hour today, from the first to the last busy hour (at least 11 AM–10 PM). Peak hour in red.
  const byHour = Array(24).fill(0);
  todayOrders.forEach((o) => (byHour[soldAt(o).getHours()] += paidFor(o)));
  const busyHours = byHour.map((v, h) => (v ? h : null)).filter((h) => h !== null);
  const fromHour = Math.min(11, ...busyHours);
  const toHour = Math.max(22, ...busyHours);
  const maxHour = Math.max(1, ...byHour);
  const peakHour = busyHours.length ? byHour.indexOf(Math.max(...byHour)) : -1;
  const hourBars = byHour.slice(fromHour, toHour + 1).map((v, i) => ({ hour: fromHour + i, value: v, pct: `${Math.round((v / maxHour) * 100)}%` }));
  const hourLabel = (h) => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
  const hourLong = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

  // Top dishes today by sales (same name counted once).
  const dishMap = {};
  todayOrders.forEach((o) =>
    o.items.forEach((it) => {
      const d = (dishMap[it.name] ||= { name: it.name, qty: 0, sales: 0 });
      d.qty += it.quantity;
      d.sales += it.price * it.quantity;
    })
  );
  const topDishes = Object.values(dishMap).sort((a, b) => b.sales - a.sales).slice(0, 5);

  const recentOrders = orders.map((o) => {
    const [bg, color] = STATUS_META[o.status] || STATUS_META.placed;
    const elapsedMin = getElapsedMinutes(o.createdAt);
    return {
      id: o._id,
      tableLabel: `Table ${o.table?.tableNumber ?? '—'}`,
      summary: `${o.items.length} item${o.items.length === 1 ? '' : 's'}${o.distanceM != null ? ` · ${o.distanceM} m away${o.gpsAccuracyM != null ? ` (±${o.gpsAccuracyM} m)` : ''}` : ''}`,
      total: formatCurrency(o.totalAmount),
      statusLabel: o.status[0].toUpperCase() + o.status.slice(1),
      statusBg: bg,
      statusColor: color,
      timeLabel: elapsedMin < 1 ? 'Just now' : `${elapsedMin} min ago`,
    };
  });

  const excel30 = async () => {
    const [from, to] = [daysAgo(29), daysAgo(0)];
    const { paid, unpaid } = sortOrders(allOrders.filter((o) => dayOfSale(o) >= from));
    const { expenses: list = null, salary = 0 } = await reportService.getExpenses(from, to).catch(() => ({}));
    downloadExcel(paid, from, to, { list, salary, total: (list || []).reduce((s, e) => s + e.amount, salary) }, totalOf(unpaid));
  };

  // The most popular dish, hour and table of the last 30 days. One bill = one visit, at the time of its first order.
  const month = sortOrders(allOrders.filter((o) => dayOfSale(o) >= daysAgo(29))).paid;
  const most = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const count = (counts, k, n = 1) => { counts[k] = (counts[k] || 0) + n; };
  const [food, hours, seats, visits] = [{}, {}, {}, {}];
  month.forEach((o) => {
    o.items.forEach((i) => count(food, i.name, i.quantity));
    const v = (visits[o.billNo || o._id] ||= { at: o.createdAt, table: o.token ? null : o.table?.tableNumber });
    if (o.createdAt < v.at) v.at = o.createdAt;
  });
  Object.values(visits).forEach((v) => { count(hours, new Date(v.at).getHours()); if (v.table != null) count(seats, v.table); });
  const times = (n) => `${n} ${n === 1 ? 'visit' : 'visits'}`;
  const [f, h, t] = [food, hours, seats].map(most);
  const popular = f && [
    { icon: 'menu', label: 'Most ordered dish', value: f[0], delta: `${f[1]} sold` },
    { icon: 'time', label: 'Busiest time', value: `${hourLong(+h[0])} to ${hourLong((+h[0] + 1) % 24)}`, delta: times(h[1]) },
    t && { icon: 'table', label: 'Busiest table', value: `Table ${t[0]}`, delta: times(t[1]) },
  ].filter(Boolean);

  if (isNew)
    return <DashboardTmc {...{ popular, thisWeek, thisMonth, cards, hourBars, peakHour, hourLabel, hourLong, chart, setChart, topDishes, photoOf, lowStock, orders }} peakValue={byHour[peakHour]} onExcel={excel30} restaurantName={user?.restaurant?.name} />;

  const card = { background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 14, padding: '22px 24px', boxShadow: '0 1px 2px rgba(0,0,0,0.04)' };
  const cardTitle = { fontWeight: 600, fontSize: 19, color: 'var(--text, #1F2937)' };
  const outlineBtn = { display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 16px', border: '1px solid var(--border-strong, #D1D5DB)', borderRadius: 10, background: '#FFFFFF', color: 'var(--text, #1F2937)', fontWeight: 600, fontSize: 'var(--fs-14, 14px)', cursor: 'pointer', textDecoration: 'none', fontFamily: 'inherit' };
  const none = { fontSize: 'var(--fs-14, 14px)', color: 'var(--muted, #6B7280)', padding: '14px 0' };
  const row = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 0', borderBottom: '1px solid #F0F0F0' };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 26, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontFamily: 'var(--font-head, Inter), system-ui, sans-serif', fontWeight: 'var(--head-weight, 800)', fontSize: 32, letterSpacing: '-0.02em', color: 'var(--text, #1F2937)' }}>Dashboard</div>
          <div style={{ fontSize: 'var(--fs-15, 15px)', color: 'var(--muted, #4B5563)', marginTop: 4 }}>
            Today · {new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })} · This week {formatCurrency(thisWeek)} · This month {formatCurrency(thisMonth)}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button onClick={excel30} style={outlineBtn}>Download Excel (30 days)</button>
          <Link to="/sonnet/reports" style={outlineBtn}>Open reports</Link>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 16, marginBottom: 24 }}>
        {cards.map((c) => <StatCard key={c.label} {...c} />)}
      </div>

      <div style={{ ...card, marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
          <div style={{ ...cardTitle, flex: 1 }}>Sales by hour</div>
          <div style={{ fontSize: 'var(--fs-14, 14px)', color: 'var(--muted, #4B5563)' }}>{peakHour >= 0 ? `Peak: ${hourLong(peakHour)} (${formatCurrency(byHour[peakHour])})` : 'No sales yet today'}</div>
          <ChartStyle value={chart} options={[['wave', 'Wave'], ['plain', 'Bars']]} onChange={setChart} />
        </div>
        {chart === 'wave' ? (
          <WaveChart
            title="Sales by hour"
            labels={hourBars.map((b) => hourLong(b.hour))}
            series={[{ name: 'Sales', colour: WAVE.main, values: hourBars.map((b) => b.value) }]}
            format={formatCurrency}
          />
        ) : <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 200 }}>
          {hourBars.map((b) => (
            <div key={b.hour} title={`${hourLong(b.hour)}: ${formatCurrency(b.value)}`} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
              <div style={{ width: '100%', height: b.pct, minHeight: 6, background: b.hour === peakHour ? 'var(--accent, #DC2626)' : 'var(--border, #E5E7EB)', borderRadius: '6px 6px 2px 2px' }} />
              <div style={{ fontSize: 'var(--fs-12, 12px)', color: 'var(--muted, #6B7280)', marginTop: 8 }}>{hourLabel(b.hour)}</div>
            </div>
          ))}
        </div>}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 24, marginBottom: 24 }}>
        <div style={card}>
          <div style={{ ...cardTitle, marginBottom: 6 }}>Top dishes today</div>
          {topDishes.length === 0 ? (
            <div style={none}>No orders yet today</div>
          ) : (
            topDishes.map((d, i) => (
              <div key={d.name} style={row}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 18, minWidth: 0 }}>
                  <span style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 'var(--fs-14, 14px)', color: 'var(--muted, #6B7280)' }}>{i + 1}.</span>
                  <span style={{ fontSize: 'var(--fs-15-5, 15.5px)', fontWeight: 500 }}>{d.name}</span>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 600, fontSize: 16 }}>{formatCurrency(d.sales)}</div>
                  <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)' }}>{d.qty} sold</div>
                </div>
              </div>
            ))
          )}
        </div>

        <div style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
            <div style={cardTitle}>Low stock alerts</div>
            <Link to="/sonnet/ingredients" style={{ color: 'var(--accent, #DC2626)', fontWeight: 600, fontSize: 'var(--fs-14, 14px)', textDecoration: 'none' }}>Manage stock</Link>
          </div>
          {lowStock.length === 0 ? (
            <div style={none}>Everything is stocked.</div>
          ) : (
            lowStock.slice(0, 6).map((i) => (
              <div key={i._id} style={row}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 'var(--fs-15-5, 15.5px)', fontWeight: 500 }}>{i.name}</span>
                    <span style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 500, color: 'var(--accent, #DC2626)', border: '1px solid var(--border, #FCA5A5)', background: 'var(--accent-light, #FEF2F2)', borderRadius: 999, padding: '2px 9px' }}>⚠ Low</span>
                  </div>
                  <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)', marginTop: 3 }}>
                    {qtyText(i.stock)} {i.unit} left{i.alertAt > 0 && ` (min ${qtyText(i.alertAt)} ${i.unit})`}
                  </div>
                </div>
                {i.supplierPhone && (
                  <a href={whatsappLink(i.supplierPhone, i.supplierName, [i], user?.restaurant?.name)} target="_blank" rel="noreferrer" style={{ flexShrink: 0, padding: '9px 14px', borderRadius: 10, border: '1px solid #86EFAC', background: 'var(--green-bg, #F0FDF4)', color: 'var(--green, #15803D)', fontWeight: 600, fontSize: 'var(--fs-14, 14px)', textDecoration: 'none' }}>
                    WhatsApp
                  </a>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 24 }}>
        <div style={card}>
          <div style={{ ...cardTitle, marginBottom: 6 }}>Recent orders</div>
          {recentOrders.length === 0 ? (
            <div style={none}>No orders yet</div>
          ) : (
            recentOrders.map((ro) => (
              <div key={ro.id} style={row}>
                <div>
                  <div style={{ fontSize: 'var(--fs-15, 15px)', fontWeight: 600 }}>{ro.tableLabel}</div>
                  <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)' }}>{ro.summary} · {ro.timeLabel}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ fontSize: 'var(--fs-15, 15px)', fontWeight: 600 }}>{ro.total}</div>
                  <div style={{ fontSize: 'var(--fs-12, 12px)', fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: ro.statusBg, color: ro.statusColor }}>{ro.statusLabel}</div>
                </div>
              </div>
            ))
          )}
        </div>
        <div>
          <QrOrderingSwitch />
        </div>
      </div>
    </div>
  );
}
