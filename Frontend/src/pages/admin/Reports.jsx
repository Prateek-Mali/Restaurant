import { useEffect, useState } from 'react';
import orderService from '../../services/orderService';
import menuService from '../../services/menuService';
import ingredientService from '../../services/ingredientService';
import reportService from '../../services/reportService';
import { StatCard } from '../../components/admin/StatCard';
import { ReportCharts } from '../../components/admin/ReportCharts';
import { Problem } from '../../components/Problem';
import { saveFile } from '../../utils/saveFile';
import { paidByText } from '../../utils/payment';
import { businessNow, dayEndMs } from '../../utils/businessDay';
import { halfTaxOf, rateOf, withoutGst } from '../../utils/gst';
import { formatCurrency } from '../../utils/formatCurrency';
import { STAFF, WASTED, profitName, useExpenses, noRecipe } from '../../hooks/useExpenses';
import { useIsNew } from '../../hooks/useLook';
import { ReportsTmc } from './ReportsTmc';

export const day = (d) => d.toLocaleDateString('en-CA'); // local YYYY-MM-DD (IST, not UTC)
export const daysAgo = (n) => {
  const d = businessNow();
  d.setDate(d.getDate() - n);
  return day(d);
};
export const PRESETS = [
  ['Today', () => [daysAgo(0), daysAgo(0)]],
  ['Last 7 days', () => [daysAgo(6), daysAgo(0)]],
  ['Last 30 days', () => [daysAgo(29), daysAgo(0)]],
  // Calendar months, for GST filing.
  ['This month', () => { const d = businessNow(); return [day(new Date(d.getFullYear(), d.getMonth(), 1)), daysAgo(0)]; }],
  ['Last month', () => { const d = businessNow(); return [day(new Date(d.getFullYear(), d.getMonth() - 1, 1)), day(new Date(d.getFullYear(), d.getMonth(), 0))]; }],
];
const MODES = ['cash', 'upi', 'card', 'online'];
const card = { background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 16, padding: 20 };
const title = { fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 600, fontSize: 'var(--fs-15, 15px)', color: 'var(--text, #1F2937)', marginBottom: 12 };
const row = { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--soft, #F3F4F6)', fontSize: 'var(--fs-13-5, 13.5px)', color: 'var(--text, #1F2937)' };
const muted = { color: 'var(--muted, #6B7280)' };
const input = { padding: '8px 10px', border: '1px solid var(--border, #E5E7EB)', borderRadius: 10, fontSize: 'var(--fs-13-5, 13.5px)', background: '#FFFFFF' };

// A sale counts on the day the bill was paid, like on the Bills page. Not paid yet: the time of the order.
export const soldAt = (o) => new Date(o.paidAt || o.createdAt);
export const dayOfSale = (o) => day(new Date(soldAt(o) - dayEndMs()));
const isPaid = (o) => o.status === 'paid';
// The orders of a report: { paid, unpaid, cancelled }. Only paid ones are sales.
export const sortOrders = (all) => ({ paid: all.filter(isPaid), unpaid: all.filter((o) => !isPaid(o) && o.status !== 'cancelled'), cancelled: all.filter((o) => o.status === 'cancelled') });
export const totalOf = (list) => list.reduce((s, o) => s + paidFor(o), 0);

// Both days in full, as the start and end times the server expects.
const isoAt = (t) => new Date(new Date(t).getTime() + dayEndMs()).toISOString();
export const isoRange = (from, to) => ({ startDate: isoAt(`${from}T00:00:00`), endDate: isoAt(`${to}T23:59:59.999`) });

// Raw cost of 1 plate of each dish (menu item id → ₹), from its recipe and today's ingredient costs.
// ponytail: uses today's costs for old orders too; save the cost on each order if prices swing a lot.
export async function loadPlateCost() {
  const [menu, ingredients] = await Promise.all([menuService.getAllMenuItems(), ingredientService.getAll()]);
  const cost = Object.fromEntries(ingredients.map((i) => [i._id, i.cost || 0]));
  return Object.fromEntries(menu.map((d) => [d._id, (d.recipe || []).reduce((s, r) => s + r.qty * (cost[r.ingredient] || 0), 0)]));
}

// Half plate = half the recipe. A combo costs what the dishes inside it cost.
export const plateCostOf = (line, plateCost) =>
  line.quantity * [{ ...line, qty: 1 }, ...(line.parts || [])].reduce((sum, d) => sum + (plateCost[d.menuItem] || 0) * (d.portion ?? 1) * d.qty, 0);

export const paidFor = (o) => o.totalAmount - (o.discount || 0); // what the customer really paid
// How it was paid: [{ mode, amount }]. Parts of a mixed payment are for the whole bill, on its first order.
export const partsOf = (o) => (o.payMode === 'mixed' ? o.payments || [] : [{ mode: o.payMode, amount: paidFor(o) }]);
export const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

// Totals used by the Reports page and the Excel file. list: paid orders only.
// plateCost (from loadPlateCost) adds raw cost and profit; profit = sales without GST − raw cost.
export function summarize(list, plateCost = {}) {
  const sales = totalOf(list);
  const discounts = list.reduce((s, o) => s + (o.discount || 0), 0);
  let rawCost = 0;
  const byDay = {};
  const byDish = {};
  const byTable = {};
  const byPay = {}; // "day|who settled" → ₹ per payment type
  const bills = {}; // bill number (or the order, when it has none) → ₹
  list.forEach((o) => {
    const d = dayOfSale(o);
    const amount = paidFor(o);
    const k = `${d}|${o.settledByName || (o.payMode === 'online' ? 'Online payment' : 'Not recorded')}`;
    const pay = (byPay[k] ||= { cash: 0, upi: 0, card: 0, online: 0, other: 0, total: 0 });
    partsOf(o).forEach((p) => (pay[MODES.includes(p.mode) ? p.mode : 'other'] += p.amount));
    pay.total += amount;
    const bill = o.billNo || o._id;
    const rate = rateOf(o);
    (bills[bill] ||= { amount: 0, rate }).amount += amount;
    const onDay = (byDay[d] ||= { orders: 0, amount: 0, cost: 0, gst: 0 });
    onDay.gst += amount - withoutGst(amount, rate);
    onDay.orders += 1;
    onDay.amount += amount;
    const atTable = (byTable[o.table?.tableNumber ?? '—'] ||= { orders: 0, amount: 0 });
    atTable.orders += 1;
    atTable.amount += amount;
    o.items.forEach((i) => {
      const c = plateCostOf(i, plateCost);
      rawCost += c;
      onDay.cost += c;
      const dish = (byDish[i.name] ||= { qty: 0, amount: 0, cost: 0, gst: 0 });
      dish.qty += i.quantity;
      dish.amount += i.price * i.quantity;
      dish.gst += i.price * i.quantity - withoutGst(i.price * i.quantity, rate);
      dish.cost += c;
    });
  });
  // GST is rounded on each bill, as it is printed, and then added up.
  const rates = {}; // GST rate → { value, half }
  Object.values(bills).forEach(({ amount, rate }) => {
    const r = (rates[rate] ||= { value: 0, half: 0 });
    r.value += amount;
    r.half += halfTaxOf(amount, rate);
  });
  const halfTax = Object.values(rates).reduce((s, r) => s + r.half, 0);
  const at = (rate) => (Object.keys(rates).length > 1 ? ` at ${rate}%` : '');
  const numbers = list.map((o) => o.billNo).filter(Boolean);
  Object.values(byDish).forEach((v) => (v.profit = v.amount - v.gst - v.cost));
  const newest = (a, b) => b[0].localeCompare(a[0]);
  const biggest = (a, b) => b[1].amount - a[1].amount;
  return {
    sales,
    discounts,
    gst: halfTax * 2,
    rawCost,
    profit: sales - halfTax * 2 - rawCost,
    days: Object.entries(byDay).sort(newest),
    dishes: Object.entries(byDish).sort(biggest),
    tables: Object.entries(byTable).sort(biggest),
    pays: Object.entries(byPay).sort(newest),
    // GST for filing: paid bills only, SAC 996331. lines: [[name, amount]], for each rate that was used.
    filing: {
      invoices: new Set(numbers).size,
      first: numbers.reduce((a, b) => Math.min(a, b), Infinity),
      last: numbers.reduce((a, b) => Math.max(a, b), 0),
      value: sales,
      lines: Object.entries(rates).flatMap(([rate, r]) => (Number(rate) ? [[`Taxable value${at(rate)}`, r.value - r.half * 2], [`CGST ${rate / 2}%`, r.half], [`SGST ${rate / 2}%`, r.half]] : [['Sales without GST (0%)', r.value]])),
      halfTax,
    },
  };
}

// Rows → a file that opens in Excel. A text starting with = + - @ would run as a formula there, so it gets a ' in front.
export function saveCsv(lines, name) {
  const cell = (v) => `"${String(typeof v === 'string' && /^[=+\-@\t\r]/.test(v) && Number.isNaN(Number(v)) ? `'${v}` : v ?? '').replace(/"/g, '""')}"`;
  saveFile(new Blob(['\uFEFF' + lines.map((l) => l.map(cell).join(',')).join('\n')], { type: 'text/csv' }), name);
}

// Shown when recipe costs did not load: without them every plate costs ₹0 and profit looks too high.
export const COST_WARNING = 'Recipe costs did not load, so raw material cost shows ₹0 and profit looks too high.';

// Costs that are not in the profit: what the server says, and sold dishes without a recipe cost.
export function missingOf(expenses, dishes) {
  const none = dishes.filter(([, d]) => !d.cost).length;
  return [...expenses.missing, ...(none ? [noRecipe(none)] : [])];
}

// One file that opens in Excel: summary, table-wise, dish-wise, day-wise, then every order.
// ponytail: CSV, so one sheet and no formulas; switch to real .xlsx if owners need tabs.
export async function downloadExcel(list, from, to, expenses, unpaid) {
  const plateCost = await loadPlateCost().catch(() => null);
  if (!plateCost && !window.confirm(`${COST_WARNING} Download the file anyway?`)) return;
  if (!expenses.list && !window.confirm('Expenses did not load, so the file will not have them. Download it anyway?')) return;
  const { sales, discounts, gst, rawCost, profit, days, dishes, tables, pays, filing } = summarize(list, plateCost || {});
  const money = (n) => n.toFixed(2);
  const lines = [
    [`Sales report ${from} to ${to}`],
    ...(plateCost ? [] : [[`WARNING: ${COST_WARNING}`]]),
    [],
    ['SUMMARY'],
    ['Total sales (incl. GST, after discounts)', money(sales)],
    ['Discounts given', money(discounts)],
    ['GST inside sales', money(gst)],
    ['Sales without GST', money(sales - gst)],
    ['Orders', list.length],
    ['Average order', money(list.length ? sales / list.length : 0)],
    ['Not paid yet (not in the sales)', money(unpaid)],
    ['Raw material cost (from recipes)', money(rawCost)],
    ['Profit before expenses (sales without GST - raw cost)', money(profit)],
    ...(expenses.list ? [['Expenses, salary, monthly costs and food wasted', money(expenses.total)], [profitName(missingOf(expenses, dishes)), money(profit - expenses.total)]] : [['Expenses', 'did not load']]),
    ['Food cost %', pct(rawCost, sales - gst)],
    [],
    ...(expenses.list && expenses.total ? [['EXPENSES', 'What for', 'Amount', 'Note'], ...expenses.list.map((e) => [e.day, e.kind, money(e.amount), e.note]), ...(expenses.salary ? [['', STAFF, money(expenses.salary), 'From the Staff page, for these days']] : []), ...Object.entries(expenses.fixed).map(([k, n]) => ['', k, money(n), 'Monthly cost, for these days']), ...(expenses.wasted ? [['', WASTED, money(expenses.wasted), 'From the Stock page']] : []), []] : []),
    ['GST SUMMARY FOR FILING (paid bills)'],
    ['Period', `${from} to ${to}`],
    ['SAC code', '996331 (restaurant service)'],
    ['Bills (invoices)', filing.invoices],
    ['Bill numbers', filing.invoices ? `${filing.first} to ${filing.last}` : '-'],
    ['Total invoice value (incl. GST)', money(filing.value)],
    ...filing.lines.map(([name, amount]) => [name, money(amount)]),
    ['Total GST', money(filing.halfTax * 2)],
    [],
    ['PAYMENTS BY CASHIER', 'Cashier', 'Cash', 'UPI', 'Card', 'Online', 'Total'],
    ...pays.map(([k, v]) => [...k.split('|'), money(v.cash), money(v.upi), money(v.card), money(v.online), money(v.total)]),
    [],
    ['TABLE-WISE', 'Orders', 'Amount'],
    ...tables.map(([t, v]) => [`Table ${t}`, v.orders, money(v.amount)]),
    [],
    ['DISH-WISE', 'Qty sold', 'Amount', 'Raw cost', 'Profit', 'Food cost %'],
    ...dishes.map(([name, v]) => [name, v.qty, money(v.amount), money(v.cost), money(v.profit), pct(v.cost, v.amount - v.gst)]),
    [],
    ['DAY BY DAY', 'Orders', 'Amount'],
    ...days.map(([d, v]) => [d, v.orders, money(v.amount)]),
    [],
    ['ALL PAID ORDERS (date and time of payment)'],
    ['Date', 'Time', 'Table', 'Bill no', 'Items', 'Amount', 'Discount', 'Status', 'Paid by', 'Settled by'],
    ...list.map((o) => {
      const t = soldAt(o);
      return [
        day(t),
        t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        o.table?.tableNumber ?? '',
        o.billNo ?? '',
        o.items.map((i) => `${i.quantity}x ${i.name}`).join('; '),
        money(o.totalAmount),
        money(o.discount || 0),
        o.status,
        paidByText(o),
        o.settledByName || '',
      ];
    }),
  ];
  saveCsv(lines, `sales-${from}-to-${to}.csv`);
}

// Ink and Chilli draw the 2nd design (ReportsTmc); Classic keeps this page.
export function Reports() {
  return useIsNew() ? <ReportsTmc /> : <OldReports />;
}

function OldReports() {
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(daysAgo(0));
  const [data, setData] = useState(null); // { paid, unpaid }
  const [plateCost, setPlateCost] = useState({});
  const [sortBy, setSortBy] = useState('amount');
  const [failed, setFailed] = useState(false); // orders did not load
  const [costFailed, setCostFailed] = useState(false);

  function loadCosts() {
    setCostFailed(false);
    loadPlateCost().then(setPlateCost).catch(() => setCostFailed(true));
  }
  useEffect(loadCosts, []);

  function loadOrders() {
    setData(null);
    setFailed(false);
    // ponytail: totals worked out in the browser; move to a server sum if a range has many thousands of orders.
    orderService
      .getAllOrders({ ...isoRange(from, to), by: 'sold' })
      .then((all) => setData(sortOrders(all)))
      .catch(() => setFailed(true));
  }
  useEffect(loadOrders, [from, to]);

  const list = data?.paid || [];
  const unpaid = totalOf(data?.unpaid || []);
  const expenses = useExpenses(from, to);
  const { sales, discounts, gst, rawCost, profit, days, dishes, tables, pays, filing } = summarize(list, plateCost);
  const [mail, setMail] = useState('');
  async function emailSummary() {
    setMail('Sending…');
    try {
      const r = await reportService.sendDailySummary();
      setMail(r.sent ? 'Sent to your email ✓' : r.reason || 'Not sent');
    } catch {
      setMail('Could not send');
    }
  }
  const rank = ([, v]) => (sortBy === 'cost' ? pct(v.cost, v.amount - v.gst) : v[sortBy]);
  const shownDishes = [...dishes].sort((a, b) => rank(b) - rank(a));

  const orderCount = (n) => `${n} order${n === 1 ? '' : 's'}`;
  const none = <div style={{ ...muted, fontSize: 'var(--fs-13, 13px)' }}>No orders in these dates</div>;
  const cards = [
    { label: 'Total sales', value: formatCurrency(sales) },
    { label: 'Orders', value: String(list.length) },
    { label: 'Average order', value: formatCurrency(list.length ? sales / list.length : 0) },
    { label: 'Discounts given', value: formatCurrency(discounts) },
    { label: 'Not paid yet (not in the sales)', value: formatCurrency(unpaid) },
    { label: 'GST in sales', value: formatCurrency(gst) },
    { label: 'Raw material cost', value: formatCurrency(rawCost) },
    { label: `Profit before expenses (food cost ${pct(rawCost, sales - gst)}%)`, value: formatCurrency(profit) },
    { label: 'Expenses', value: expenses.list ? formatCurrency(expenses.total) : '—' },
    { label: 'Profit after expenses', value: expenses.list ? formatCurrency(profit - expenses.total) : '—' },
  ];

  return (
    <div>
      <div style={{ fontFamily: 'var(--font-head, Inter), system-ui, sans-serif', fontWeight: 'var(--head-weight, 800)', fontSize: 32, letterSpacing: '-0.02em', color: 'var(--text, #1F2937)', marginBottom: 4 }}>Reports</div>
      <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)', marginBottom: 18 }}>Sales for any dates, on the day the bill was paid. Cancelled and unpaid orders are left out. Profit = sales without GST minus raw material cost from recipes (rent, salary and others come from the Expenses page).</div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 20 }}>
        {PRESETS.map(([label, range]) => {
          const [f, t] = range();
          const on = from === f && to === t;
          return (
            <button
              key={label}
              onClick={() => {
                setFrom(f);
                setTo(t);
              }}
              style={{ ...input, cursor: 'pointer', fontWeight: 600, background: on ? 'var(--text, #1F2937)' : '#FFFFFF', color: on ? '#FFFFFF' : 'var(--text, #1F2937)' }}
            >
              {label}
            </button>
          );
        })}
        <input aria-label="From" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} style={input} />
        <span style={{ color: 'var(--muted, #6B7280)', fontSize: 'var(--fs-13, 13px)' }}>to</span>
        <input aria-label="To" type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} style={input} />
        <button
          onClick={() => downloadExcel(list, from, to, expenses, unpaid)}
          disabled={!list.length}
          style={{ ...input, marginLeft: 'auto', cursor: list.length ? 'pointer' : 'default', fontWeight: 600, background: 'var(--accent, #DC2626)', color: '#FFFFFF', border: 0, opacity: list.length ? 1 : 0.5 }}
        >
          Download Excel (CSV)
        </button>
        <button onClick={emailSummary} title="Email today's summary to me now" style={{ ...input, cursor: 'pointer', fontWeight: 600 }}>
          ✉ Email today's summary
        </button>
        {mail && <span style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: 'var(--muted, #6B7280)' }}>{mail}</span>}
      </div>

      {expenses.failed && <Problem onRetry={expenses.reload}>Could not load the expenses. Check the internet and try again.</Problem>}
      {costFailed && <Problem onRetry={loadCosts}>{COST_WARNING}</Problem>}
      {data === null && failed ? (
        <Problem onRetry={loadOrders}>Could not load the orders for these dates. Check the internet and try again.</Problem>
      ) : data === null ? (
        <div style={{ color: 'var(--muted, #6B7280)', fontSize: 'var(--fs-14, 14px)' }}>Loading report…</div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 16, marginBottom: 20 }}>
            {cards.map((c) => <StatCard key={c.label} {...c} />)}
          </div>

          <ReportCharts sales={sales} gst={gst} rawCost={rawCost} profit={profit} days={days} dishes={dishes} />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
            <div style={card}>
              <div style={title}>Day by day</div>
              {!days.length && none}
              {days.map(([d, v]) => (
                <div key={d} style={row}>
                  <span>{new Date(`${d}T00:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  <span style={muted}>{orderCount(v.orders)}</span>
                  <b>{formatCurrency(v.amount)}</b>
                </div>
              ))}
            </div>

            <div style={card}>
              <div style={{ ...title, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ flex: 1 }}>Dish-wise sales &amp; profit</span>
                <select aria-label="Sort dishes by" value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={{ ...input, padding: '4px 6px', fontSize: 'var(--fs-12, 12px)' }}>
                  <option value="amount">Top sales</option>
                  <option value="profit">Top profit</option>
                  <option value="cost">Highest food cost %</option>
                </select>
              </div>
              {!dishes.length && none}
              {shownDishes.map(([name, v]) => {
                const cp = pct(v.cost, v.amount - v.gst);
                return (
                  <div key={name} style={{ ...row, flexWrap: 'wrap' }}>
                    <span style={{ flex: 1 }}>{name}</span>
                    <span style={muted}>{v.qty} sold</span>
                    <b>{formatCurrency(v.amount)}</b>
                    <div style={{ width: '100%', fontSize: 'var(--fs-12, 12px)', color: 'var(--muted, #6B7280)' }}>
                      {v.cost ? (
                        <>
                          Raw {formatCurrency(v.cost)} · Profit <b style={{ color: 'var(--green, #15803D)' }}>{formatCurrency(v.profit)}</b> ·{' '}
                          <span style={{ color: cp > 40 ? 'var(--accent-dark, #B91C1C)' : 'var(--muted, #6B7280)', fontWeight: cp > 40 ? 700 : 400 }}>Food cost {cp}%</span>
                        </>
                      ) : (
                        'No recipe, so no cost'
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={card}>
              <div style={title}>Cash / UPI / Card by cashier</div>
              {pays.length === 0 && <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)' }}>No paid bills in these dates</div>}
              {pays.map(([k, v]) => {
                const [d, who] = k.split('|');
                return (
                  <div key={k} style={{ ...row, flexWrap: 'wrap' }}>
                    <span style={{ flex: 1 }}>
                      <b>{who}</b> · {new Date(`${d}T00:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' })}
                    </span>
                    <b>{formatCurrency(v.total)}</b>
                    <div style={{ width: '100%', fontSize: 'var(--fs-12, 12px)', color: 'var(--muted, #6B7280)' }}>
                      {[['Cash', v.cash], ['UPI', v.upi], ['Card', v.card], ['Online', v.online], ['Not recorded', v.other]]
                        .filter(([, n]) => n)
                        .map(([l, n]) => `${l} ${formatCurrency(n)}`)
                        .join(' · ')}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={card}>
              <div style={title}>GST for filing (paid bills)</div>
              {[
                ['Bills', filing.invoices ? `${filing.invoices} (No. ${filing.first} to ${filing.last})` : '0'],
                ['Invoice value (incl. GST)', formatCurrency(filing.value)],
                ...filing.lines.map(([name, amount]) => [name, formatCurrency(amount)]),
                ['Total GST', formatCurrency(filing.halfTax * 2)],
              ].map(([k, v]) => (
                <div key={k} style={row}>
                  <span>{k}</span>
                  <b>{v}</b>
                </div>
              ))}
              <div style={{ fontSize: 'var(--fs-12, 12px)', color: 'var(--muted, #6B7280)', marginTop: 8 }}>SAC 996331. Pick "Last month" and download the Excel for your CA.</div>
            </div>

            <div style={card}>
              <div style={title}>Table-wise sales</div>
              {!tables.length && none}
              {tables.map(([t, v]) => (
                <div key={t} style={row}>
                  <span>Table {t}</span>
                  <span style={muted}>{orderCount(v.orders)}</span>
                  <b>{formatCurrency(v.amount)}</b>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
