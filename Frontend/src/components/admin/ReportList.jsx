import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import billService from '../../services/billService';
import { dayEndMs } from '../../utils/businessDay';
import { formatCurrency } from '../../utils/formatCurrency';
import { halfTaxOf, rateOf } from '../../utils/gst';
import { printReport } from '../../utils/printRecord';
import { dayOfSale, paidFor, partsOf, pct, saveCsv, soldAt } from '../../pages/admin/Reports';
import { Problem } from '../Problem';
import { D, bare } from '../tmc/Customer';
import { Panel } from '../tmc/Admin';
import { TmcIcon } from '../tmc/TmcIcon';

// "Report list" on the Reports page: every report by name. One opens at a time, with its own download and print.
// To add a report, add one entry to reportsOf(). A column is [heading, kind]: money, or empty for text and counts.
// An entry: [address, group, name, what it shows, columns, rows, total row].

const RS = 'money';
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MODES = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['online', 'Online'], ['other', 'Not recorded']];
const dateText = (iso, how = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', how);
const stamp = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const hour = (h) => `${h % 12 || 12} ${h % 24 < 12 ? 'am' : 'pm'}`;
const long = (m) => (m >= 60 ? `${Math.floor(Math.round(m) / 60)} h ${Math.round(m) % 60} min` : `${Math.round(m)} min`);
const middle = (l) => { const x = [...l].sort((a, b) => a - b); return (x[(x.length - 1) >> 1] + x[x.length >> 1]) / 2; };
const add = (list, get) => list.reduce((t, x) => t + get(x), 0);
const billOf = (o) => o.billNo || o._id;
const no = (n) => (n ? String(n).padStart(4, '0') : 'No number');

// The usual sales table: one row per name. sort: how to order the names, else the biggest sale first.
const SALES = [['Orders'], ['Sales', RS], ['Share of sales'], ['Discount', RS], ['Average order', RS]];
function salesBy(list, first, keyOf, sort, nameOf = (k) => k) {
  const by = new Map();
  list.forEach((o) => { const k = keyOf(o); by.set(k, [...(by.get(k) || []), o]); });
  const all = add(list, paidFor);
  const line = (l) => { const s = add(l, paidFor); return [l.length, s, `${pct(s, all)}%`, add(l, (o) => o.discount || 0), l.length ? s / l.length : 0]; };
  const keys = [...by.keys()].sort(sort || ((a, b) => add(by.get(b), paidFor) - add(by.get(a), paidFor)));
  return [[[first], ...SALES], keys.map((k) => [nameOf(k), ...line(by.get(k))]), ['Total', ...line(list)]];
}

function reportsOf({ list, cancelled, unsold, types, S }) {
  const down = (a, b) => b.localeCompare(a);
  const nightFirst = (h) => (h - dayEndMs() / 36e5 + 24) % 24; // a day that ends at 2 am starts at 2 am
  const table = (o) => o.table?.tableNumber ?? 'No table';
  const pickup = (o) => o.takenByName === 'Customer (online)';

  // GST is rounded on each bill, as it is printed, and then added up.
  const bills = {};
  list.forEach((o) => {
    const b = (bills[billOf(o)] ||= { day: dayOfSale(o), rate: rateOf(o), amount: 0, orders: [] });
    b.amount += paidFor(o);
    b.orders.push(o);
  });
  const billList = Object.values(bills);
  const gst = (first, keyOf, sort) => {
    const line = (l) => { const value = add(l, (b) => b.amount); const half = add(l, (b) => halfTaxOf(b.amount, b.rate)); return [l.length, value, value - 2 * half, half, half, 2 * half]; };
    const keys = [...new Set(billList.map(keyOf))].sort(sort);
    return [[[first], ['Bills'], ['Sales with GST', RS], ['Taxable value', RS], ['CGST', RS], ['SGST', RS], ['Total GST', RS]], keys.map((k) => [k, ...line(billList.filter((b) => keyOf(b) === k))]), ['Total', ...line(billList)]];
  };

  const used = MODES.filter(([k]) => S.pays.some(([, v]) => v[k]));
  const paysBy = (first, at) => {
    const by = {};
    S.pays.forEach(([k, v]) => { const r = (by[k.split('|')[at]] ||= { total: 0 }); [...used.map(([m]) => m), 'total'].forEach((m) => (r[m] = (r[m] || 0) + v[m])); });
    const line = (r) => [...used.map(([m]) => r[m] || 0), r.total];
    const rows = Object.entries(by).sort(at ? (a, b) => b[1].total - a[1].total : (a, b) => down(a[0], b[0]));
    return [[[first], ...used.map(([, name]) => [name, RS]), ['Total', RS]], rows.map(([k, r]) => [at ? k : dateText(k), ...line(r)]), ['Total', ...[...used.map(([m]) => m), 'total'].map((m) => add(rows, ([, r]) => r[m] || 0))]];
  };
  const modeBills = {};
  list.forEach((o) => partsOf(o).forEach((p) => (modeBills[MODES.some(([k]) => k === p.mode) ? p.mode : 'other'] ||= new Set()).add(billOf(o))));
  const modeRows = used.map(([k, name]) => { const got = add(S.pays, ([, v]) => v[k]); return [name, modeBills[k]?.size || 0, got, `${pct(got, S.sales)}%`]; });

  const dishes = S.dishes;
  const dishTotal = add(dishes, ([, v]) => v.amount);
  const typeRows = Object.entries(types).sort((a, b) => b[1] - a[1]);
  const offs = list.filter((o) => o.discount > 0);

  // From the first order to paying. A quick bill is ordered and paid at once, so it says nothing about a table.
  const stays = {};
  billList.forEach(({ orders }) => {
    const [o] = orders;
    if (o.token || pickup(o) || !o.paidAt || !o.table) return;
    const m = (new Date(o.paidAt) - Math.min(...orders.map((x) => new Date(x.offlineAt || x.createdAt)))) / 60000;
    if (m >= 1) (stays[table(o)] ||= []).push(m);
  });
  const everyStay = Object.values(stays).flat();
  const stay = (l) => [l.length, long(middle(l)), long(Math.max(...l))];

  return [
    ['days', 'Sales', 'Day by day', 'Sales of each day', ...salesBy(list, 'Day', dayOfSale, down, dateText)],
    ['months', 'Sales', 'Month by month', 'Sales of each month in your dates', ...salesBy(list, 'Month', (o) => dayOfSale(o).slice(0, 7), down, (k) => dateText(`${k}-01`, { month: 'long', year: 'numeric' }))],
    ['hours', 'Sales', 'Hour by hour', 'By the time the bill was paid', ...salesBy(list, 'Hour', (o) => soldAt(o).getHours(), (a, b) => nightFirst(a) - nightFirst(b), (h) => `${hour(h)} to ${hour(h + 1)}`)],
    ['weekdays', 'Sales', 'Day of the week', 'Which weekday sells the most', ...salesBy(list, 'Weekday', (o) => (new Date(`${dayOfSale(o)}T00:00:00`).getDay() + 6) % 7, (a, b) => a - b, (d) => WEEK[(d + 1) % 7])],
    ['types', 'Sales', 'Dine in or takeaway', 'Dine in, takeaway, and order and collect', ...salesBy(list, 'Type', (o) => (pickup(o) ? 'Order and collect' : o.token ? 'Takeaway' : 'Dine in'))],
    ['source', 'Sales', 'QR or staff orders', 'Who sent the order: the guest by QR, or your staff', ...salesBy(list, 'Ordered by', (o) => (pickup(o) ? 'Guest, on the website' : o.takenByName === 'Customer (QR)' ? 'Guest, by table QR' : o.takenByName ? 'Staff' : 'Not recorded'))],
    ['tables', 'Sales', 'Table by table', 'Sales of each table', ...salesBy(list, 'Table', table)],
    ['areas', 'Sales', 'Area by area', 'Like hall, garden or roof', ...salesBy(list, 'Area', (o) => (pickup(o) ? 'Order and collect' : o.token ? 'Takeaway' : o.table?.area || 'Main hall'))],

    ['dishes', 'Dishes', 'Dish by dish', 'How many were sold and the profit. Amounts are before discounts', [['Dish'], ['Sold'], ['Sales', RS], ['Share of sales'], ['Raw cost', RS], ['Profit', RS]],
      dishes.map(([name, v]) => [name, v.qty, v.amount, `${pct(v.amount, dishTotal)}%`, v.cost, v.profit]), ['Total', add(dishes, ([, v]) => v.qty), dishTotal, '100%', add(dishes, ([, v]) => v.cost), add(dishes, ([, v]) => v.profit)]],
    ['food', 'Dishes', 'Food type', 'Starters, main course, drinks and so on. Amounts are before discounts', [['Food type'], ['Sales', RS], ['Share of sales']], typeRows.map(([k, v]) => [k, v, `${pct(v, dishTotal)}%`]), ['Total', dishTotal, '100%']],
    ['unsold', 'Dishes', 'Dishes not ordered', 'On the menu, but nobody ordered them', [['Dish'], ['Price', RS]], unsold.map((m) => [m.name, m.price])],

    ['payments', 'Money and GST', 'Cash, UPI and card', 'How guests paid. A bill paid in two ways counts in both', [['Paid by'], ['Bills'], ['Amount', RS], ['Share of sales']], modeRows, ['Total', billList.length, S.sales, '100%']],
    ['paydays', 'Money and GST', 'Payments day by day', 'Cash, UPI and card of each day', ...paysBy('Day', 0)],
    ['gst', 'Money and GST', 'GST day by day', 'Taxable value, CGST and SGST of each day', ...gst('Day', (b) => b.day, down).map((x, i) => (i === 1 ? x.map(([d, ...r]) => [dateText(d), ...r]) : x))],
    ['gst-rates', 'Money and GST', 'GST by rate', 'Taxable value, CGST and SGST for each GST rate', ...gst('GST rate', (b) => `${b.rate}%`)],

    ['waiters', 'Staff', 'Sales by waiter', 'Who took the order', ...salesBy(list, 'Taken by', (o) => o.takenByName || 'Not recorded')],
    ['cashiers', 'Staff', 'Money by cashier', 'Who took the payment, and how it was paid', ...paysBy('Cashier', 1)],

    ['discounts', 'Checks', 'Discounts given', 'Every discount and who gave it', [['Bill'], ['When'], ['Given by'], ['Bill amount', RS], ['Discount', RS]],
      offs.map((o) => { const b = bills[billOf(o)]; return [no(o.billNo), stamp(soldAt(o)), o.settledByName || 'Not recorded', add(b.orders, (x) => x.totalAmount), o.discount]; }), ['Total', '', '', add(offs, (o) => add(bills[billOf(o)].orders, (x) => x.totalAmount)), add(offs, (o) => o.discount)]],
    ['cancelled-orders', 'Checks', 'Cancelled orders', 'Who cancelled the order and why', [['When'], ['Table'], ['Dishes'], ['Why'], ['By'], ['Amount', RS]],
      cancelled.map((o) => [stamp(o.createdAt), table(o), o.items.map((i) => `${i.quantity} × ${i.name}`).join(', '), o.cancel?.reason || 'Not recorded', o.cancel?.byName || 'Not recorded', o.totalAmount]), ['Total', '', '', '', '', add(cancelled, (o) => o.totalAmount)]],
    ['cancelled-bills', 'Checks', 'Cancelled bills', 'Who cancelled the bill and why', null], // loaded when opened
    ['stay', 'Checks', 'Time at the table', 'From the first order to paying. Quick bills are not counted', [['Table'], ['Bills'], ['Usual time'], ['Longest']],
      Object.entries(stays).sort((a, b) => middle(b[1]) - middle(a[1])).map(([t, l]) => [t, ...stay(l)]), everyStay.length ? ['All tables', ...stay(everyStay)] : undefined],
  ];
}

// Cancelled bills are not in the orders, so they come from the bill book, all pages of it.
async function cancelledBills(from, to) {
  const all = [];
  for (let more = true; more;) {
    const page = await billService.list({ from, to, show: 'cancelled' }, all.at(-1));
    all.push(...page.bills);
    more = page.more;
  }
  return [[['Bill'], ['Cancelled'], ['By'], ['Reason'], ['After'], ['Amount', RS]],
    all.map((b) => [no(b.billNo), stamp(b.cancelled.at), b.cancelled.byName, b.cancelled.reason, b.cancelled.after === 'again' ? 'Billed again' : 'Money returned', b.payable]),
    ['Total', '', '', '', '', add(all, (b) => b.payable)]];
}

const tool = { ...bare, minHeight: 46, padding: '0 16px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, whiteSpace: 'nowrap', background: '#FFFFFF', border: `1.5px solid ${D.line}`, borderRadius: 12, color: D.ink };

export function ReportList({ open, onOpen, from, to, data }) {
  const { user } = useAuth();
  const [late, setLate] = useState(null); // the cancelled bills: a table, or 'failed'
  const reports = reportsOf(data);
  const found = reports.find(([id]) => id === open);
  const wait = found && !found[4];

  function load() {
    setLate(null);
    let on = true;
    cancelledBills(from, to).then((t) => on && setLate(t), () => on && setLate('failed'));
    return () => { on = false; };
  }
  useEffect(() => (wait ? load() : undefined), [wait, from, to]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!found) {
    return ['Sales', 'Dishes', 'Money and GST', 'Staff', 'Checks'].map((group) => (
      <Panel key={group} title={group}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: 10 }}>
          {reports.filter((r) => r[1] === group).map(([id, , name, about]) => (
            <button key={id} type="button" onClick={() => onOpen(id)} style={{ ...bare, display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', padding: '12px 14px', minHeight: 64, borderRadius: 14, background: D.soft, color: D.ink }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 700 }}>{name}</span>
                <span style={{ display: 'block', color: D.mut, fontSize: 16 }}>{about}</span>
              </span>
              <TmcIcon name="next" size={18} />
            </button>
          ))}
        </div>
      </Panel>
    ));
  }

  const [id, , name, about, ...own] = found;
  const [cols, rows, foot] = (wait ? late !== 'failed' && late : own) || [];
  const show = (row) => row.map((v, i) => (cols[i][1] === RS && typeof v === 'number' ? formatCurrency(v) : v));
  const plain = (row) => row.map((v, i) => (cols[i][1] === RS && typeof v === 'number' ? v.toFixed(2) : v));
  const dates = from === to ? dateText(from) : `${dateText(from)} to ${dateText(to)}`;
  const right = (i) => (i && cols[i][1] === RS ? 'right' : 'left');
  const cell = { padding: '11px 12px', borderBottom: `1px solid ${D.line}`, verticalAlign: 'top', fontVariantNumeric: 'tabular-nums' };
  const total = { ...cell, fontWeight: 700, background: D.soft };
  return (
    <>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={() => onOpen('')} style={{ ...tool, marginRight: 'auto' }}><TmcIcon name="back" size={19} />All reports</button>
        {rows?.length > 0 && (
          <>
            <button type="button" onClick={() => printReport({ restaurant: user?.restaurant?.name, title: name, about, dates, heads: cols.map(([h]) => h), rows: rows.map(show), foot: foot && show(foot) })} style={tool}><TmcIcon name="print" size={19} />Print</button>
            <button type="button" onClick={() => saveCsv([[name, dates], [], cols.map(([h]) => h), ...rows.map(plain), ...(foot ? [plain(foot)] : [])], `${id}-${from}-to-${to}.csv`)} style={{ ...tool, background: D.a, borderColor: D.a, color: '#FFFFFF' }}><TmcIcon name="download" size={19} />Download Excel</button>
          </>
        )}
      </div>
      <Panel title={name}>
        <span style={{ color: D.mut, marginTop: -6 }}>{about}</span>
        {late === 'failed' && wait ? <Problem onRetry={load} style={{ marginBottom: 0 }}>Could not load the cancelled bills. Check the internet and try again.</Problem>
          : !rows ? <span style={{ color: D.mut }}>Loading…</span>
            : !rows.length ? <span style={{ fontWeight: 600 }}>Nothing in these dates</span>
              : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 17 }}>
                    <thead><tr>{cols.map(([h], i) => <th key={h} scope="col" style={{ ...cell, textAlign: right(i), color: D.mut, fontWeight: 600, fontSize: 16, whiteSpace: 'nowrap', background: D.soft }}>{h}</th>)}</tr></thead>
                    <tbody>{rows.map((r, k) => <tr key={k}>{show(r).map((v, i) => <td key={i} style={{ ...cell, textAlign: right(i), fontWeight: i ? 500 : 600, whiteSpace: right(i) === 'right' ? 'nowrap' : 'normal' }}>{v}</td>)}</tr>)}</tbody>
                    {foot && <tfoot><tr>{show(foot).map((v, i) => <td key={i} style={{ ...total, textAlign: right(i), whiteSpace: 'nowrap' }}>{v}</td>)}</tr></tfoot>}
                  </table>
                </div>
              )}
      </Panel>
    </>
  );
}
