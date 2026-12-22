import { useEffect, useState } from 'react';
import orderService from '../../services/orderService';
import { StatCard } from '../../components/admin/StatCard';
import { formatCurrency } from '../../utils/formatCurrency';

const day = (d) => d.toLocaleDateString('en-CA'); // local YYYY-MM-DD (IST, not UTC)
const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return day(d);
};
const PRESETS = [
  ['Today', 0],
  ['Last 7 days', 6],
  ['Last 30 days', 29],
];
const card = { background: '#FFFFFF', border: '1px solid #E7DCCC', borderRadius: 16, padding: 20 };
const title = { fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: 15, color: '#2B2420', marginBottom: 12 };
const row = { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid #F2EAE0', fontSize: 13.5, color: '#2B2420' };
const input = { padding: '8px 10px', border: '1px solid #E7DCCC', borderRadius: 10, fontSize: 13.5, background: '#FFFFFF' };

function downloadCsv(orders, from, to) {
  const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [['Date', 'Time', 'Table', 'Items', 'Amount', 'Status']];
  orders.forEach((o) => {
    const t = new Date(o.createdAt);
    lines.push([
      day(t),
      t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      o.table?.tableNumber ?? '',
      o.items.map((i) => `${i.quantity}x ${i.name}`).join('; '),
      o.totalAmount.toFixed(2),
      o.status,
    ]);
  });
  const blob = new Blob(['\uFEFF' + lines.map((l) => l.map(cell).join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `sales-${from}-to-${to}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function Reports() {
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(daysAgo(0));
  const [orders, setOrders] = useState(null);

  useEffect(() => {
    setOrders(null);
    // ponytail: totals worked out in the browser; move to a server sum if a range has many thousands of orders.
    orderService
      .getAllOrders({ startDate: new Date(`${from}T00:00:00`).toISOString(), endDate: new Date(`${to}T23:59:59.999`).toISOString() })
      .then((all) => setOrders(all.filter((o) => o.status !== 'cancelled')))
      .catch(() => setOrders([]));
  }, [from, to]);

  const list = orders || [];
  const sales = list.reduce((s, o) => s + o.totalAmount, 0);
  const paid = list.filter((o) => o.status === 'paid').reduce((s, o) => s + o.totalAmount, 0);
  const gst = sales - sales / 1.05; // menu prices include 5% GST

  const byDay = {};
  const byDish = {};
  const byTable = {};
  list.forEach((o) => {
    const d = day(new Date(o.createdAt));
    byDay[d] = byDay[d] || { orders: 0, amount: 0 };
    byDay[d].orders += 1;
    byDay[d].amount += o.totalAmount;
    const t = o.table?.tableNumber ?? '—';
    byTable[t] = (byTable[t] || 0) + o.totalAmount;
    o.items.forEach((i) => {
      byDish[i.name] = byDish[i.name] || { qty: 0, amount: 0 };
      byDish[i.name].qty += i.quantity;
      byDish[i.name].amount += i.price * i.quantity;
    });
  });
  const days = Object.entries(byDay).sort((a, b) => b[0].localeCompare(a[0]));
  const dishes = Object.entries(byDish).sort((a, b) => b[1].amount - a[1].amount);
  const tables = Object.entries(byTable).sort((a, b) => b[1] - a[1]);

  const cards = [
    { label: 'Total sales', value: formatCurrency(sales) },
    { label: 'Orders', value: String(list.length) },
    { label: 'Average order', value: formatCurrency(list.length ? sales / list.length : 0) },
    { label: 'Paid', value: formatCurrency(paid) },
    { label: 'Not paid yet', value: formatCurrency(sales - paid) },
    { label: 'GST in sales (5%)', value: formatCurrency(gst) },
  ];

  return (
    <div>
      <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 24, color: '#2B2420', marginBottom: 4 }}>Reports</div>
      <div style={{ fontSize: 13, color: '#8C8073', marginBottom: 18 }}>Sales for any dates. Cancelled orders are left out.</div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 20 }}>
        {PRESETS.map(([label, n]) => {
          const on = from === daysAgo(n) && to === daysAgo(0);
          return (
            <button
              key={label}
              onClick={() => {
                setFrom(daysAgo(n));
                setTo(daysAgo(0));
              }}
              style={{ ...input, cursor: 'pointer', fontWeight: 700, background: on ? '#2B2420' : '#FFFFFF', color: on ? '#FFFFFF' : '#2B2420' }}
            >
              {label}
            </button>
          );
        })}
        <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} style={input} />
        <span style={{ color: '#8C8073', fontSize: 13 }}>to</span>
        <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} style={input} />
        <button
          onClick={() => downloadCsv(list, from, to)}
          disabled={!list.length}
          style={{ ...input, marginLeft: 'auto', cursor: list.length ? 'pointer' : 'default', fontWeight: 700, background: '#DE5B33', color: '#FFFFFF', border: 0, opacity: list.length ? 1 : 0.5 }}
        >
          Download Excel (CSV)
        </button>
      </div>

      {orders === null ? (
        <div style={{ color: '#8C8073', fontSize: 14 }}>Loading report…</div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 16, marginBottom: 20 }}>
            {cards.map((c) => (
              <StatCard key={c.label} {...c} />
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
            <div style={card}>
              <div style={title}>Day by day</div>
              {days.length === 0 && <div style={{ fontSize: 13, color: '#8C8073' }}>No orders in these dates</div>}
              {days.map(([d, v]) => (
                <div key={d} style={row}>
                  <span>{new Date(`${d}T00:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  <span style={{ color: '#8C8073' }}>{v.orders} order{v.orders === 1 ? '' : 's'}</span>
                  <b>{formatCurrency(v.amount)}</b>
                </div>
              ))}
            </div>

            <div style={card}>
              <div style={title}>Dish-wise sales</div>
              {dishes.length === 0 && <div style={{ fontSize: 13, color: '#8C8073' }}>No orders in these dates</div>}
              {dishes.map(([name, v]) => (
                <div key={name} style={row}>
                  <span style={{ flex: 1 }}>{name}</span>
                  <span style={{ color: '#8C8073' }}>{v.qty} sold</span>
                  <b>{formatCurrency(v.amount)}</b>
                </div>
              ))}
            </div>

            <div style={card}>
              <div style={title}>Table-wise sales</div>
              {tables.length === 0 && <div style={{ fontSize: 13, color: '#8C8073' }}>No orders in these dates</div>}
              {tables.map(([t, amount]) => (
                <div key={t} style={row}>
                  <span>Table {t}</span>
                  <b>{formatCurrency(amount)}</b>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
