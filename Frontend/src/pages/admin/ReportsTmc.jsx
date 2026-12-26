import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ReportList } from '../../components/admin/ReportList';
import { EarnedProfit } from '../../components/admin/EarnedProfit';
import { per100 } from '../../utils/per100';
import { notAdded, profitName, useExpenses } from '../../hooks/useExpenses';
import { SalesNeeded } from '../../components/admin/SalesNeeded';
import { EmailBox } from '../../components/admin/EmailBox';
import orderService from '../../services/orderService';
import menuService from '../../services/menuService';
import reportService from '../../services/reportService';
import ingredientService, { qtyText } from '../../services/ingredientService';
import { thumb } from '../../components/customer/MenuItemCard';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { D, bare } from '../../components/tmc/Customer';
import { GREEN, IconBox, PURPLE, Panel, RED, Segments } from '../../components/tmc/Admin';
import { useInk } from '../../hooks/useLook';
import { useSmooth } from '../../hooks/useSmooth';
import { rateOf, withoutGst } from '../../utils/gst';
import { PRESETS, daysAgo, day, dayOfSale, isoRange, soldAt, sortOrders, totalOf, loadPlateCost, plateCostOf, paidFor, summarize, missingOf, downloadExcel, pct, COST_WARNING } from './Reports';
import { Problem } from '../../components/Problem';
import { apiMessage } from '../../utils/apiMessage';

// Reports in the TMC 2nd design ("Restaurant admin → Reports"): metric tabs over a tappable bar
// chart, what time you earned, number cards, where every ₹100 goes, top dishes, and tables.
const { a: A, brass: BRASS, ink: INK, mut: MUT, line: LINE, soft: SOFT } = D;
const PREV = '#CFCABD';
const card = { background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 18, boxSizing: 'border-box', minWidth: 0 };
const num = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };
const white = { background: '#FFFFFF', border: `1.5px solid ${LINE}`, borderRadius: 12 };
const tool = { ...bare, ...white, minHeight: 44, padding: '0 16px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, whiteSpace: 'nowrap' };
const picker = { font: 'inherit', fontWeight: 600, color: INK, background: 'transparent', border: 0, minHeight: 44 };
const textBox = { ...white, font: 'inherit', width: '100%', minHeight: 48, boxSizing: 'border-box', padding: '0 12px', color: INK };
const twoCols = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(400px, 100%), 1fr))', gap: 16 };

const rs = (n) => `${n < 0 ? '−' : ''}₹${Math.round(Math.abs(n)).toLocaleString('en-IN')}`;
const rp = (n) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const SECTION = { starters: 'Starters', desserts: 'Desserts', beverages: 'Drinks' };
const GROUP = { veg: 'veg', 'non-veg': 'non-veg', bread: 'breads' };
const NAME = { s: 'Money earned', p: 'Profit before expenses', o: 'Orders', a: 'Average order' };
const val = (r, m) => (m === 'a' ? (r.o ? r.s / r.o : 0) : r[m]);
const fmt = (v, m) => (m === 'o' ? String(Math.round(v)) : rs(v));
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const toDate = (iso) => new Date(`${iso}T00:00:00`);
const short = (iso) => { const d = toDate(iso); return [DOW[d.getDay()], d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })]; };
const long = (iso) => toDate(iso).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
const shift = (iso, n) => { const d = toDate(iso); d.setDate(d.getDate() + n); return day(d); };
const h12 = (h) => h % 12 || 12;
const ap = (h) => (h % 24 < 12 ? 'am' : 'pm');
const hourShort = (h) => `${h12(h)} ${ap(h)}`;
const hourName = (h) => `${h12(h)}${ap(h) !== ap(h + 1) ? ` ${ap(h)}` : ''} to ${h12(h + 1)} ${ap(h + 1)}`;

const dateOf = (o) => dayOfSale(o); // not "= dayOfSale": the two files import each other
const hourOf = (o) => soldAt(o).getHours();
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const series = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

const Hint = ({ children }) => <span style={{ color: MUT, fontSize: 16, marginTop: -6 }}>{children}</span>;
const None = ({ children }) => <span style={{ color: MUT }}>{children}</span>;
const Under = ({ children }) => <span style={{ display: 'block', color: MUT, fontSize: 16, fontWeight: 500 }}>{children}</span>; // small line under a name
const wrap = (...text) => <span key="n" style={{ whiteSpace: 'normal' }}>{text}</span>; // a table cell that may use two lines
const Photo = ({ url }) =>
  url ? (
    <img src={url} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} style={{ width: 42, height: 44, borderRadius: 9, objectFit: 'cover', flexShrink: 0, background: SOFT }} />
  ) : (
    <span style={{ width: 42, height: 44, borderRadius: 9, background: SOFT, flexShrink: 0 }} />
  );
const Tile = ({ label, value, style }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, borderRadius: 14, background: SOFT, ...style }}>
    <span style={{ fontSize: 16, color: MUT, fontWeight: 500 }}>{label}</span>
    <span style={{ ...num, fontWeight: 700, fontSize: 21 }}>{value}</span>
  </div>
);

// Bar chart from the design: grid lines, value over each bar, the tapped bar in brass with a
// black bubble, optional grey bars for the period before. rows: [{ s, p, o, key }]
function Bars({ rows, prev, m, sel, onSel, lab, names, height = 300, headroom = 1.3 }) {
  const v = rows.map((r) => val(r, m));
  const q = (prev || []).map((r) => val(r, m));
  const mx = Math.max(1, ...v, ...q) * 1.02;
  let st = 10 ** Math.floor(Math.log10(mx / 4));
  st = [1, 2, 2.5, 5, 10].map((x) => x * st).find((x) => mx / x <= 5) || st * 10;
  if (m === 'o') st = Math.max(1, Math.round(st));
  const top = Math.max(mx * headroom, st);
  const pc = (x) => `${((x / top) * 100).toFixed(2)}%`;
  const ink = useInk();
  const up = useSmooth(v.map((x) => x / top), ink); // heights on their way to the new numbers
  const upBefore = useSmooth(q.map((x) => x / top), ink);
  const ticks = [];
  for (let y = 0; y <= mx + st * 0.4; y += st) ticks.push(y);
  const n = rows.length;
  const dense = n > 12;
  const ev = Math.ceil(n / 10);
  const two = !!prev;
  if (!n) return null;
  return (
    <div style={{ display: 'flex', gap: 12, paddingTop: 6 }}>
      <div style={{ position: 'relative', width: m === 'o' ? 34 : 74, flexShrink: 0, height }}>
        {ticks.map((t) => (
          <span key={t} style={{ ...num, fontSize: 16, color: MUT, position: 'absolute', right: 0, bottom: pc(t), transform: 'translateY(50%)' }}>{fmt(t, m)}</span>
        ))}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ position: 'relative', height, borderBottom: `2px solid ${INK}` }}>
          {ticks.map((t) => <div key={t} style={{ position: 'absolute', left: 0, right: 0, bottom: pc(t), height: 1, background: LINE }} />)}
          <div style={{ position: 'absolute', inset: 0, display: 'flex' }}>
            {rows.map((r, i) => {
              const on = i === sel;
              return (
                <button key={r.key} type="button" aria-label={`${names(r)}, ${fmt(v[i], m)}`} aria-pressed={on} onClick={() => onSel(i)} style={{ ...bare, position: 'relative', flex: '1 1 0', minWidth: 0, height: '100%' }}>
                  <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: two ? (dense ? 1 : 5) : 0, height: '100%' }}>
                    {two && <span style={{ display: 'block', width: dense ? '36%' : '30%', height: pc(Math.max(0, upBefore[i] || 0) * top), background: PREV, borderRadius: '5px 5px 0 0' }} />}
                    <span style={{ display: 'block', width: two ? '40%' : dense ? '72%' : '58%', height: pc(Math.max(0, up[i]) * top), background: on ? BRASS : A, borderRadius: '6px 6px 0 0' }} />
                  </div>
                  {!on && !dense && <span style={{ ...num, fontSize: 16, fontWeight: 600, position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: `calc(${pc(Math.max(0, v[i], q[i] || 0))} + 5px)` }}>{fmt(v[i], m)}</span>}
                </button>
              );
            })}
          </div>
          <div className="graph-glide" style={{ position: 'absolute', left: `${Math.min(94, Math.max(6, ((sel + 0.5) / n) * 100))}%`, bottom: `calc(${pc(Math.max(0, v[sel], q[sel] || 0))} + 8px)`, transform: 'translateX(-50%)', background: 'var(--side-bg, #1B1A17)', color: '#FFFFFF', borderRadius: 12, padding: '6px 10px', textAlign: 'center', pointerEvents: 'none', whiteSpace: 'nowrap' }}>
            <span style={{ ...num, fontWeight: 700, fontSize: 19, display: 'block', lineHeight: 1.3 }}>{fmt(v[sel], m)}</span>
            <span style={{ fontSize: 16, display: 'block', lineHeight: 1.3, color: '#E9E6DF' }}>{m === 'o' ? `${rs(rows[sel].s)} earned` : `${rows[sel].o} orders`}</span>
          </div>
        </div>
        <div style={{ display: 'flex', paddingTop: 8 }}>
          {rows.map((r, i) => {
            const show = !dense || (n - 1 - i) % ev === 0;
            const L = lab(r);
            return (
              <span key={r.key} style={{ ...num, fontSize: 16, textAlign: 'center', flex: '1 1 0', minWidth: 0, lineHeight: 1.3, display: 'flex', flexDirection: 'column', alignItems: 'center', color: i === sel ? INK : MUT, fontWeight: i === sel ? 700 : 500 }}>
                <span>{show ? L[0] : '\u00a0'}</span>
                <span>{show ? L[1] : '\u00a0'}</span>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Table({ cols, rows, foot, minWidth, maxHeight }) {
  const th = { padding: '11px 12px', fontWeight: 600, fontSize: 16, color: MUT, whiteSpace: 'nowrap', background: SOFT, position: 'sticky', top: 0, zIndex: 1 };
  const td = { padding: '10px 12px', borderBottom: `1px solid ${LINE}`, fontWeight: 500, ...num, verticalAlign: 'middle' };
  const ft = { ...td, fontWeight: 700, background: SOFT, position: 'sticky', bottom: 0 };
  return (
    <div style={{ overflow: 'auto', maxHeight }}>
      <table style={{ width: '100%', minWidth, fontSize: 17, borderCollapse: 'collapse' }}>
        <thead>
          <tr>{cols.map(([c, w], i) => <th key={c} scope="col" style={{ ...th, width: w, textAlign: i ? 'right' : 'left' }}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, k) => <tr key={k}>{r.map((c, i) => <td key={i} style={{ ...td, textAlign: i ? 'right' : 'left', fontWeight: i ? 500 : 600 }}>{c}</td>)}</tr>)}
        </tbody>
        {foot && <tfoot><tr>{foot.map((c, i) => <td key={i} style={{ ...ft, textAlign: i ? 'right' : 'left' }}>{c}</td>)}</tr></tfoot>}
      </table>
    </div>
  );
}

function Share({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return rows.map(([name, v, img], i) => (
    <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {img !== undefined && <Photo url={img} />}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
          <span style={{ ...num, fontWeight: 600 }}>{rs(v)}</span>
        </div>
        <div style={{ height: 12, borderRadius: 6, background: SOFT }}>
          <div style={{ height: 12, borderRadius: 6, width: `${(Math.max(0, v) / max) * 100}%`, background: i ? A : BRASS }} />
        </div>
      </div>
    </div>
  ));
}

const stamp = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const gap = (n) => (Math.abs(n) < 0.5 ? <span style={{ color: GREEN, fontWeight: 700 }}>Correct</span> : <span style={{ color: n < 0 ? RED : INK, fontWeight: 700 }}>{rs(Math.abs(n))} {n < 0 ? 'missing' : 'extra'}</span>);

// Opening + cash sales − paid out should be in the drawer at night. cashOn: day → ₹ cash from the bills.
function CashCheck({ from, to, cashOn, unknownOn }) {
  const [checks, setChecks] = useState(null);
  const [form, setForm] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fill = (c) => setForm({ opening: String(c?.opening ?? ''), paidOut: String(c?.paidOut ?? ''), counted: String(c?.counted ?? ''), note: c?.note ?? '' });
  useEffect(() => {
    let on = true;
    setChecks(null);
    setMsg('');
    reportService.getCash(from, to).then((l) => { if (on) { setChecks(l); fill(l.find((c) => c.day === to)); } }).catch(() => { if (on) { setChecks([]); fill(); setMsg('Could not load the cash checks. Please reload the page.'); } });
    return () => { on = false; };
  }, [from, to]);
  if (!checks) return null;
  const should = (c) => Number(c.opening || 0) + (cashOn[c.day || to] || 0) - Number(c.paidOut || 0);
  const saved = checks.some((c) => c.day === to);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const c = await reportService.saveCash(to, { opening: Number(form.opening || 0), paidOut: Number(form.paidOut || 0), counted: Number(form.counted), note: form.note });
      setChecks([c, ...checks.filter((x) => x.day !== to)].sort((a, b) => b.day.localeCompare(a.day)));
      setMsg('Saved');
    } catch (err) {
      setMsg(apiMessage(err, 'Could not save. Check the internet and try again.'));
    }
    setBusy(false);
  }
  const box = (k, label, required) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 150px', minWidth: 0, fontWeight: 600 }}>
      {label}
      <input type="number" inputMode="decimal" min="0" max="10000000" step="0.01" placeholder="₹0" required={required} value={form[k]} onChange={(e) => { setForm({ ...form, [k]: e.target.value }); setMsg(''); }} style={textBox} />
    </label>
  );
  return (
    <Panel icon="cash" title="Day-end cash check">
      <Hint>{long(to)}{from !== to ? ', the last day you picked' : ''}. Count the cash in the drawer at closing time.</Hint>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {box('opening', 'Cash in the morning')}
          {box('paidOut', 'Cash paid out')}
          {box('counted', 'Cash counted now', true)}
        </div>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontWeight: 600 }}>
          Note
          <input maxLength={200} placeholder="What was the cash paid out for?" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} style={textBox} />
        </label>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ flex: '1 1 260px' }}>Cash sales {rs(cashOn[to] || 0)}. Should be in the drawer: <b>{rs(should(form))}</b>{form.counted !== '' && <>. {gap(Number(form.counted) - should(form))}</>}</span>
          {msg && <span role="status" style={{ fontWeight: 600, color: msg === 'Saved' ? GREEN : RED }}>{msg}</span>}
          <button type="submit" disabled={busy} style={{ ...bare, minHeight: 48, padding: '0 20px', borderRadius: 12, fontWeight: 600, background: A, color: '#FFFFFF', opacity: busy ? 0.6 : 1 }}>{saved ? 'Save again' : 'Save cash check'}</button>
        </div>
        {unknownOn[to] > 0 && <span style={{ color: RED, fontSize: 16 }}>{rs(unknownOn[to])} was marked paid without choosing cash, UPI or card, so it is not counted here.</span>}
      </form>
      {checks.length > 0 && (
        <Table
          maxHeight={420}
          cols={[['Day', '18%'], ['Result', '22%'], ['Counted', '15%'], ['Should be', '15%'], ['Cash sales', '16%'], ['Paid out', '14%']]}
          rows={checks.map((c) => [short(c.day)[1], gap(c.counted - should(c)), rs(c.counted), rs(should(c)), rs(cashOn[c.day] || 0), rs(c.paidOut)])}
        />
      )}
    </Panel>
  );
}

// "₹0.34 per g" is hard to read, so small units are shown per kg / litre.
const perUnit = (cost, unit) => { const big = { g: 'kg', ml: 'L' }[unit]; const v = big ? cost * 1000 : cost; return `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })} per ${big || unit}`; };

// Missing stock (from counts) and supplier spending (from goods received). Prices are compared from prevFrom on.
function StockReports({ prevFrom, from, to }) {
  const [log, setLog] = useState(null);
  const [now, setNow] = useState({}); // ingredient id → its supplier today, for lines saved before suppliers were stored
  const [bad, setBad] = useState(false);
  useEffect(() => {
    let on = true;
    setLog(null);
    setBad(false);
    const { startDate, endDate } = isoRange(prevFrom, to);
    Promise.all([ingredientService.history(startDate, endDate), ingredientService.getAll()])
      .then(([h, l]) => { if (on) { setLog(h); setNow(Object.fromEntries(l.map((i) => [i._id, i.supplierName]))); } })
      .catch(() => { if (on) { setLog([]); setBad(true); } });
    return () => { on = false; };
  }, [prevFrom, to]);
  if (!log) return null;
  if (bad) return <Panel icon="stock" title="Missing stock and suppliers"><span role="alert" style={{ color: RED, fontWeight: 600 }}>Could not load the stock history. Please reload the page.</span></Panel>;
  const inside = log.filter((l) => dateOf(l) >= from);
  const counts = inside.filter((l) => l.type === 'count');
  const worth = (l) => l.qty * (l.cost || 0);
  const missing = counts.reduce((t, l) => t + Math.max(0, -worth(l)), 0);

  const buys = inside.filter((l) => l.type === 'received');
  const by = {};
  buys.forEach((l) => {
    const name = (l.supplier || (l.note || '').replace(/^From /, '') || now[l.ingredient] || '').trim() || 'No supplier name';
    const r = (by[name.toLowerCase()] ||= { name, times: 0, spent: 0 });
    r.times += 1;
    r.spent += worth(l);
  });
  const suppliers = Object.values(by).sort((a, b) => b.spent - a.spent);
  const noPrice = buys.filter((l) => !l.cost).length;
  // First and latest price paid for each ingredient; the log is newest first.
  const price = {};
  log.filter((l) => l.type === 'received' && l.cost > 0).forEach((l) => {
    const p = (price[l.ingredient] ||= { name: l.name, unit: l.unit, last: l.cost, inside: dateOf(l) >= from });
    if (p.unit === l.unit) p.first = l.cost;
  });
  const up = Object.values(price).filter((p) => p.inside && p.last > p.first * 1.001).sort((a, b) => b.last / b.first - a.last / a.first);
  const cut = log.length >= 1000 && <Hint>Only the newest 1,000 stock entries are used. Pick fewer days to see everything.</Hint>;

  return (
    <>
      <Panel icon="count-stock" title="Missing stock">
        <Hint>What the app expected against what you counted on the Stock page.</Hint>
        {cut}
        {counts.length ? (
          <Table
            maxHeight={420}
            cols={[['Item', '52%'], ['Difference', '26%'], ['Worth', '22%']]}
            rows={counts.map((l) => [
              wrap(l.name, <Under key="u">{l.was === undefined ? '' : `Expected ${qtyText(l.was)}, counted ${qtyText(l.was + l.qty)}. `}{short(dateOf(l))[1]}</Under>),
              <span key="d" style={{ color: l.qty < 0 ? RED : INK }}>{l.qty < 0 ? '−' : '+'}{qtyText(Math.abs(l.qty))} {l.unit}</span>,
              l.cost ? rs(worth(l)) : 'No cost',
            ])}
            foot={['Missing', '', rs(missing)]}
          />
        ) : <None>No differences found by a stock count in these dates. Count your items on the Stock page to check.</None>}
      </Panel>
      <Panel icon="received" title="Supplier spending">
        {suppliers.length ? (
          <>
            <Hint>From goods received on the Stock page{noPrice ? `. ${count(noPrice, 'delivery', 'deliveries')} had no price` : ''}</Hint>
            {cut}
            <Table maxHeight={420} cols={[['Supplier', '46%'], ['Items', '20%'], ['Spent', '34%']]} rows={suppliers.map((r) => [wrap(r.name), r.times, rs(r.spent)])} foot={['Total', buys.length, rs(suppliers.reduce((t, r) => t + r.spent, 0))]} />
            {up.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ fontWeight: 700 }}>Price went up</span>
                {up.slice(0, 8).map((p) => <span key={p.name}><b>{p.name}</b>: {perUnit(p.first, p.unit)} to {perUnit(p.last, p.unit)}, <span style={{ color: RED, fontWeight: 600 }}>up {Math.round((p.last / p.first - 1) * 100)}%</span></span>)}
                <Hint>Compared with the first price paid since {short(prevFrom)[1]}</Hint>
              </div>
            )}
          </>
        ) : <None>No goods received in these dates</None>}
      </Panel>
    </>
  );
}

export function ReportsTmc() {
  const [per, setPer] = useState('Last 7 days');
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(daysAgo(0));
  const [all, setAll] = useState(null); // this period and the one before: { paid, unpaid, cancelled }
  const [menu, setMenu] = useState([]);
  const [plateCost, setPlateCost] = useState({});
  const [met, setMet] = useState('s');
  const [sel, setSel] = useState(null);
  const [hsel, setHsel] = useState(null);
  const [type, setType] = useState('all');
  const [pay, setPay] = useState('all');
  const [cmp, setCmp] = useState(false);
  const [sort, setSort] = useState('amount');
  const [mail, setMail] = useState(false); // the Email report box is open
  const [allUnsold, setAllUnsold] = useState(false); // the whole list of dishes nobody ordered
  // #list = the report list, #hours = that report. After a #, so the switch above (PageTabs) still knows the page.
  const navigate = useNavigate();
  const report = useLocation().hash.slice(1);
  const goTo = (id) => navigate({ hash: id });

  const n = Math.round((toDate(to) - toDate(from)) / 864e5) + 1;
  const one = n === 1;
  const back = one ? 7 : n; // compare a single day with the same day a week before
  // Calendar months compare with the month before; other dates with the same number of days before.
  const month = per === 'This month' || per === 'Last month';
  const prevFrom = month ? day(new Date(toDate(from).getFullYear(), toDate(from).getMonth() - 1, 1)) : shift(from, -back);
  const prevEnd = per === 'This month' ? shift(prevFrom, n) : from; // this month so far vs the same dates last month

  const [failed, setFailed] = useState(false); // orders did not load
  const [costFailed, setCostFailed] = useState(false); // recipe costs or the menu did not load

  function loadCosts() {
    setCostFailed(false);
    const lost = () => setCostFailed(true);
    loadPlateCost().then(setPlateCost).catch(lost);
    menuService.getAllMenuItems().then(setMenu).catch(lost);
  }
  useEffect(loadCosts, []);
  // Tapping a bar (or nothing, null) also clears the hour picked below it.
  const pickBar = (i) => { setSel(i); setHsel(null); };
  const last = useRef(0); // only the newest answer counts: a slow one for the dates before must not show under these dates
  function loadOrders() {
    const mine = (last.current += 1);
    setAll(null);
    setFailed(false);
    pickBar(null);
    orderService
      .getAllOrders({ ...isoRange(prevFrom, to), by: 'sold' })
      .then((l) => mine === last.current && setAll(sortOrders(l)))
      .catch(() => mine === last.current && setFailed(true));
  }
  useEffect(loadOrders, [prevFrom, to]);

  function pickPreset(label) {
    const [f, t] = PRESETS.find((p) => p[0] === label)[1]();
    setPer(label);
    setFrom(f);
    setTo(t);
  }
  function pickDate(k, v) {
    if (!v) return;
    let f = k === 'from' ? v : from;
    let t = k === 'to' ? v : to;
    if (f > t) f = t = v;
    setPer('');
    setFrom(f);
    setTo(t);
  }
  const orders = all?.paid || [];
  const unpaid = totalOf((all?.unpaid || []).filter((o) => dateOf(o) >= from));
  const expenses = useExpenses(from, to);
  const spentBefore = useExpenses(prevFrom, one && !month ? prevFrom : shift(prevEnd < from ? prevEnd : from, -1));
  const inRange = orders.filter((o) => dateOf(o) >= from);
  const before = orders.filter((o) => { const d = dateOf(o); return d < from && d < prevEnd && (!one || month || d === prevFrom); });
  const S = summarize(inRange, plateCost);
  const keep = (o) => (type === 'all' || (type === 'take') === !!o.token) && (pay === 'all' || o.payMode === pay);
  const cost = (o) => o.items.reduce((s, i) => s + plateCostOf(i, plateCost), 0);
  const add = (r, o) => { r.s += paidFor(o); r.p += withoutGst(paidFor(o), rateOf(o)) - cost(o); r.o += 1; return r; };
  const zero = (key) => ({ key, s: 0, p: 0, o: 0 });
  const sum = (list) => list.filter(keep).reduce(add, zero('t'));
  // One row per key (a day or an hour), each with its orders added up.
  const group = (list, keys, keyOf) => {
    const rows = Object.fromEntries(keys.map((k) => [k, zero(k)]));
    list.filter(keep).forEach((o) => { const r = rows[keyOf(o)]; if (r) add(r, o); });
    return keys.map((k) => rows[k]);
  };
  const byDay = (list, start) => group(list, series(n, (i) => shift(start, i)), dateOf);
  const hoursSeen = inRange.filter(keep).map(hourOf);
  const h0 = Math.min(...hoursSeen, 12);
  const h1 = Math.max(...hoursSeen, 21);
  const byHour = (list) => group(list, series(h1 - h0 + 1, (i) => h0 + i), hourOf);
  const best = (rows) => rows.reduce((b, r, i) => (val(r, met) > val(rows[b], met) ? i : b), 0);

  // Profit after expenses is the main one. Costs belong to a whole day, not to an hour or to a part of the orders, so there it stays before expenses.
  const after = type === 'all' && pay === 'all' && !!expenses.list && !!spentBefore.list;
  const less = (row, cost) => (after ? { ...row, p: row.p - (cost || 0) } : row);
  const missing = missingOf(expenses, S.dishes);
  const T = less(sum(inRange), expenses.total);
  const P = less(sum(before), spentBefore.total);
  const nameOf = (f, hours) => (f === 'p' && after && !hours ? profitName(missing, T.p < 0) : NAME[f]);
  const was = one && !month ? `last ${DOW[toDate(from).getDay()]}` : per === 'Last 7 days' ? 'last week' : per === 'This month' ? 'the same dates last month' : month ? 'the month before' : `${n} days before`;
  const mainRows = one ? byHour(inRange) : byDay(inRange, from).map((r) => less(r, expenses.perDay[r.key]));
  const prevRows = one ? byHour(before) : byDay(before, prevFrom).map((r) => less(r, spentBefore.perDay[r.key]));
  const s1 = Math.min(sel ?? best(mainRows), mainRows.length - 1);
  const dayIso = one ? from : mainRows[s1]?.key;
  const H = byHour(inRange.filter((o) => dateOf(o) === dayIso));
  const hs = hsel ?? best(H);
  const part = (a, b) => fmt(val(H.filter((r) => r.key >= a && r.key < b).reduce((t, r) => ({ s: t.s + r.s, p: t.p + r.p, o: t.o + r.o }), zero()), met), met);
  const bi = best(mainRows);

  const pays = {};
  S.pays.forEach(([k, v]) => {
    const who = k.split('|')[1];
    const r = (pays[who] ||= { cash: 0, upi: 0, card: 0, online: 0, other: 0, total: 0 });
    Object.keys(r).forEach((f) => (r[f] += v[f]));
  });
  const payRows = Object.entries(pays).sort((a, b) => b[1].total - a[1].total);
  const online = payRows.some(([, v]) => v.online);
  const payTotal = (f) => payRows.reduce((t, [, v]) => t + v[f], 0);
  const top5 = [...S.dishes].sort((a, b) => b[1].profit - a[1].profit).slice(0, 5);
  const dishes = [...S.dishes].sort((a, b) => (sort === 'cost' ? pct(b[1].cost, b[1].amount - b[1].gst) - pct(a[1].cost, a[1].amount - a[1].gst) : b[1][sort] - a[1][sort]));
  const lossNow = after && S.profit < expenses.total;
  const PART = {
    profit: [after ? profitName(missing, lossNow) : 'Profit before expenses', lossNow ? RED : A, '#FFFFFF', 'money'], raw: ['Raw material', BRASS, INK, 'stock'], gst: ['GST', 'var(--faint, #8C877B)', '#FFFFFF', 'reports'],
    salary: ['Staff salary', PURPLE, '#FFFFFF', 'person'], monthly: ['Monthly costs', '#2F5D8C', '#FFFFFF', 'time'], expenses: ['Expenses', '#8A5300', '#FFFFFF', 'payments'], wasted: ['Food wasted', '#6B4A3A', '#FFFFFF', 'delete'],
  };
  const where = per100(S, after ? expenses : null).map(({ key, amount, share }) => [PART[key][0], share, ...PART[key].slice(1), amount]);

  // Busy hours: orders per weekday and hour over all the chosen dates.
  const heat = series(7, () => ({}));
  inRange.forEach((o) => { const d = new Date(o.createdAt); const w = heat[d.getDay()]; w[d.getHours()] = (w[d.getHours()] || 0) + 1; });
  const heatMax = Math.max(0, ...heat.flatMap((w) => Object.values(w)));
  const hours = inRange.map((o) => new Date(o.createdAt).getHours());
  const hourCols = hours.length ? series(Math.max(...hours) - Math.min(...hours) + 1, (i) => Math.min(...hours) + i) : [];
  const photo = Object.fromEntries(menu.filter((m) => m.imageUrl).map((m) => [m.name, thumb(m.imageUrl)]));
  const byId = Object.fromEntries(menu.map((m) => [m._id, m]));
  const types = {};
  const areas = {};
  const sold = new Set();
  inRange.forEach((o) => {
    const a = o.token ? 'Takeaway' : o.table?.area || 'Main hall';
    areas[a] = (areas[a] || 0) + paidFor(o);
    o.items.forEach((i) => {
      sold.add(i.menuItem);
      const d = byId[i.menuItem];
      const t = !d ? 'Deleted dishes' : d.group.startsWith('c-') ? d.categoryPath.replace(' · ', ', ') : d.section === 'mains' ? `Main, ${GROUP[d.group] || d.group}` : `${SECTION[d.section] || d.section}, ${d.group}`;
      types[t] = (types[t] || 0) + i.price * i.quantity;
    });
  });
  const cashOn = {}; // day → ₹ cash from paid bills
  const unknownOn = {};
  S.pays.forEach(([k, v]) => { const d = k.split('|')[0]; cashOn[d] = (cashOn[d] || 0) + v.cash; unknownOn[d] = (unknownOn[d] || 0) + v.other; });
  // Who took the orders, by login (two waiters can share a name).
  const taken = {};
  inRange.forEach((o) => { const k = o.takenBy || o.takenByName || ''; const r = (taken[k] ||= { name: o.takenByName || 'Not recorded', o: 0, s: 0 }); r.o += 1; r.s += paidFor(o); });
  const takers = Object.values(taken).sort((a, b) => b.s - a.s);
  // Kitchen time in minutes. The middle value, so one forgotten order does not spoil it.
  const mins = (a, b) => Math.max(0, (new Date(b) - new Date(a)) / 60000);
  const middle = (l) => { const x = [...l].sort((a, b) => a - b); return x.length ? (x[(x.length - 1) >> 1] + x[x.length >> 1]) / 2 : null; };
  const took = (m) => (m === null ? '—' : m >= 60 ? `${Math.floor(Math.round(m) / 60)} h ${Math.round(m) % 60} min` : m < 1 ? 'under 1 min' : `${Math.round(m)} min`);
  const cooked = inRange.filter((o) => o.readyAt);
  const started = cooked.filter((o) => o.cookingAt);
  const slow = [...cooked].sort((a, b) => mins(b.createdAt, b.readyAt) - mins(a.createdAt, a.readyAt)).slice(0, 5);
  const rank = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
  const unsold = menu.filter((m) => m.isAvailable && !sold.has(m._id));
  const lost = (all?.cancelled || []).filter((o) => dateOf(o) >= from);
  const offs = inRange.filter((o) => o.discount > 0);

  const tab = (f) => {
    const v = val(T, f);
    const q = val(P, f);
    const c = q > 0 ? Math.round((v / q - 1) * 100) : Math.sign(v - q); // from a loss there is no percent, only better or worse
    const on = f === met;
    return (
      <button key={f} type="button" aria-pressed={on} onClick={() => { setMet(f); pickBar(null); }} style={{ ...bare, display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left', padding: '18px 20px 16px', minWidth: 0, background: on ? SOFT : '#FFFFFF', boxShadow: `inset 0 -5px 0 ${on ? BRASS : 'transparent'}` }}>
        <span style={{ fontSize: 17, fontWeight: 600, color: on ? INK : MUT }}>{nameOf(f)}</span>
        <span style={{ ...num, fontSize: 32, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.01em' }}>{fmt(v, f)}</span>
        <span style={{ fontSize: 16, fontWeight: 600, color: c < 0 ? RED : c > 0 ? GREEN : MUT }}>
          {!q ? `Nothing to compare with ${was}` : q < 0 ? `${was.charAt(0).toUpperCase()}${was.slice(1)}: ${rs(q)}` : c === 0 ? `Same as ${was}` : `${c > 0 ? '▲' : '▼'} ${Math.abs(c)}% ${c > 0 ? 'more' : 'less'} than ${was}`}
        </span>
      </button>
    );
  };
  const select = (icon, label, value, set, opts) => (
    <label style={{ ...white, display: 'flex', alignItems: 'center', gap: 8, minHeight: 46, padding: '0 10px 0 12px' }}>
      <TmcIcon name={icon} size={19} />
      <select className="tmc-bare" aria-label={label} value={value} onChange={(e) => { set(e.target.value); pickBar(null); }} style={{ ...picker, cursor: 'pointer' }}>
        {opts.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
      </select>
    </label>
  );
  const dateBox = (k, label, value) => <input className="tmc-bare" type="date" aria-label={label} value={value} max={daysAgo(0)} onChange={(e) => pickDate(k, e.target.value)} style={{ ...picker, width: 140, padding: 0 }} />;
  const arrow = (label, icon, to) => <button type="button" aria-label={label} onClick={() => pickBar(to)} style={{ ...bare, width: 46, height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, background: SOFT }}><TmcIcon name={icon} size={20} /></button>;
  const legend = (colour, text, borderRadius = 4) => <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 13, height: 13, borderRadius, background: colour }} />{text}</span>;
  const tiles = [['Paid', S.sales, GREEN, 'yes'], ['Not paid yet', unpaid, RED, 'time'], ['Discounts', S.discounts, PURPLE, 'discount'], ['GST', S.gst, MUT, 'reports'], ['Raw material', S.rawCost, '#8A5300', 'stock']];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, color: INK, fontSize: 17, lineHeight: 1.4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 220 }}>
          <h1 style={{ margin: 0, fontWeight: 700, letterSpacing: '-.01em', fontSize: 30, lineHeight: 1.15 }}>Reports</h1>
          <span style={{ color: MUT }}>{one ? long(from) : `${long(from)} to ${long(to)}`}. Sales count on the day the bill was paid; orders not paid yet are not in them.</span>
        </div>
        {!report && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" onClick={() => setMail(true)} style={tool}>
            <TmcIcon name="email" size={19} />Email report
          </button>
          <button type="button" disabled={!inRange.length} onClick={() => downloadExcel(inRange, from, to, expenses, unpaid)} style={{ ...tool, border: 0, background: A, color: '#FFFFFF', opacity: inRange.length ? 1 : 0.5 }}>
            <TmcIcon name="download" size={19} />Download Excel
          </button>
        </div>}
        {mail && <EmailBox start={{ per, from, to }} onClose={() => setMail(false)} />}
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <Segments pad={15} options={PRESETS.map(([t]) => [t, t])} value={per} onChange={pickPreset} />
        <div style={{ ...white, display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap', minHeight: 52, padding: '0 12px', flex: '1 0 auto' }}>
          {dateBox('from', 'From date', from)}
          <span style={{ color: MUT }}>to</span>
          {dateBox('to', 'To date', to)}
        </div>
      </div>

      <Segments pad={15} options={[['', 'Overview', 'dashboard'], ['list', 'Report list', 'open-list']]} value={report ? 'list' : ''} onChange={goTo} />

      {costFailed && <Problem onRetry={loadCosts} style={{ marginBottom: 0 }}>{COST_WARNING} Dish types below can be wrong too.</Problem>}
      {all === null && failed ? (
        <Problem onRetry={loadOrders} style={{ marginBottom: 0 }}>Could not load the orders for these dates. Check the internet and try again.</Problem>
      ) : all === null ? (
        <div style={{ color: MUT }}>Loading report…</div>
      ) : report ? (
        <ReportList open={report} onOpen={(id) => goTo(id || 'list')} from={from} to={to} data={{ list: inRange, cancelled: lost, unsold, types, S }} />
      ) : (
        <>
          <div style={{ ...card, overflow: 'hidden' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(210px, 100%), 1fr))', borderBottom: `1px solid ${LINE}` }}>{['s', 'p', 'o', 'a'].map(tab)}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18, padding: 20 }}>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 280 }}>
                  <span style={{ color: MUT }}>{one ? 'Best time, ' : 'Best day, '}{(one ? nameOf(met, true) : met === 'p' && after ? 'Profit after expenses' : NAME[met]).toLowerCase()}</span>
                  <span style={{ fontWeight: 700, fontSize: 22, lineHeight: 1.3 }}>
                    {T.o ? `${one ? hourName(mainRows[bi].key) : long(mainRows[bi].key)}: ${fmt(val(mainRows[bi], met), met)}` : 'No orders in these dates'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {select('take-order', 'Dine in or takeaway', type, setType, [['all', 'All orders'], ['dine', 'Dine in'], ['take', 'Takeaway']])}
                  {select('payments', 'How they paid', pay, setPay, [['all', 'All payments'], ['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['online', 'Online'], ['mixed', 'In parts (like cash + UPI)']])}
                  <button type="button" aria-pressed={cmp} onClick={() => setCmp(!cmp)} style={{ ...tool, minHeight: 46, padding: '0 14px' }}>
                    <span style={{ width: 20, height: 20, borderRadius: 6, boxSizing: 'border-box', border: `2px solid ${INK}`, background: cmp ? INK : '#FFFFFF', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{cmp && <TmcIcon name="yes" size={14} stroke={3} />}</span>
                    Compare
                  </button>
                </div>
              </div>
              <Bars
                rows={mainRows}
                prev={cmp ? prevRows : null}
                m={met}
                sel={s1}
                onSel={pickBar}
                lab={one ? (r) => [hourShort(r.key), ''] : (r) => short(r.key)}
                names={one ? (r) => hourName(r.key) : (r) => long(r.key)}
              />
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center', color: MUT, fontSize: 16, fontWeight: 600 }}>
                {legend(A, one ? long(from) : `These ${n} days`)}
                {cmp && legend(PREV, month ? 'The month before' : one ? 'Same day, week before' : `${n} days before`)}
                {legend(BRASS, 'The one you tapped')}
                <span style={{ marginLeft: 'auto', fontWeight: 400 }}>Tap any bar to see its amount</span>
              </div>
            </div>
          </div>

          {T.o > 0 && (
            <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 12, padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <TmcIcon name="reports" size={24} />
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontWeight: 700, fontSize: 22, lineHeight: 1.25 }}>Earned and profit together</span>
                  <span style={{ color: MUT }}>{one ? 'Per hour' : 'Per day'}. Profit is {after && !one ? 'after' : 'before'} expenses. Tap to see the amounts.</span>
                </div>
              </div>
              <EarnedProfit
                labels={mainRows.map((r) => (one ? hourShort(r.key) : short(r.key)[1]))}
                earned={mainRows.map((r) => r.s)}
                profit={mainRows.map((r) => r.p)}
                note={(i) => count(mainRows[i].o, 'order', 'orders')}
              />
            </div>
          )}

          {!one && (
            <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 18, padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <TmcIcon name="time" size={24} />
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 260 }}>
                  <span style={{ fontWeight: 700, fontSize: 22, lineHeight: 1.25 }}>What time you earned</span>
                  <span style={{ color: MUT }}>{long(dayIso)}{met === 'p' && '. Profit here is before expenses.'}</span>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {arrow('Day before', 'back', Math.max(0, s1 - 1))}
                  {arrow('Next day', 'next', Math.min(n - 1, s1 + 1))}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {[['Busiest time', H[best(H)] && val(H[best(H)], met) ? `${hourName(H[best(H)].key)}, ${fmt(val(H[best(H)], met), met)}` : 'No orders'], ['Lunch, 12 to 4 pm', part(12, 16)], ['Evening, 4 to 10 pm', part(16, 22)]].map(([t, v]) => (
                  <Tile key={t} label={t} value={v} style={{ flex: '1 1 200px', minWidth: 0, padding: '14px 18px' }} />
                ))}
              </div>
              <Bars rows={H} m={met} sel={hs} onSel={setHsel} lab={(r) => [hourShort(r.key), '']} names={(r) => hourName(r.key)} height={230} headroom={1.46} />
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: 12 }}>
            {tiles.map(([t, v, c, ic]) => (
              <div key={t} style={{ ...card, display: 'flex', alignItems: 'center', gap: 10, padding: '14px 12px' }}>
                <IconBox icon={ic} color={c} size={42} />
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontSize: 16, color: MUT, fontWeight: 500, whiteSpace: 'nowrap' }}>{t}</span>
                  <span style={{ ...num, fontSize: 21, fontWeight: 700, lineHeight: 1.3 }}>{rs(v)}</span>
                </div>
              </div>
            ))}
          </div>

          <Panel icon="money" title={expenses.list ? profitName(missing, S.profit < expenses.total) : 'Profit after expenses'} right={<Link to="/sonnet/expenses" style={{ ...tool, color: INK, textDecoration: 'none' }}><TmcIcon name="add" size={19} />Add expense</Link>}>
            {expenses.failed ? <Problem onRetry={expenses.reload} style={{ marginBottom: 0 }}>Could not load the expenses. Check the internet and try again.</Problem> : !expenses.list ? <None>Loading…</None> : (
              <>
                <Table
                  cols={[['From sales to profit', '64%'], ['Amount', '36%']]}
                  rows={[['Sales without GST', S.sales - S.gst], ['Raw material', -S.rawCost], ...expenses.byKind.map(([k, v]) => [k, -v])].map(([k, v]) => [wrap(k), rs(v)])}
                  foot={[profitName(missing, S.profit < expenses.total), <span key="v" style={{ color: S.profit < expenses.total ? RED : GREEN }}>{rs(S.profit - expenses.total)}</span>]}
                />
                <Hint>
                  {missing.length > 0 && `Still missing: ${missing.map(notAdded).join(', ')}. The real ${S.profit < expenses.total ? 'loss is bigger' : 'profit is lower'}. `}
                  {Object.keys(expenses.fixed).length > 0 && 'Monthly costs are shared over the days. '}
                  {expenses.wasted > 0 && 'Food wasted is what was thrown away or missing at a count on the Stock page.'}
                </Hint>
                {to === daysAgo(0) && <SalesNeeded style={{ background: SOFT, borderRadius: 14, padding: '14px 18px' }} />}
              </>
            )}
          </Panel>

          <div style={twoCols}>
            <Panel icon="money" title="Where every ₹100 goes">
              {where.length ? (
                <>
                  <div style={{ display: 'flex', gap: 4, height: 92 }}>
                    {where.filter((w) => w[1] > 0).map(([t, v, bg, c]) => (
                      <div key={t} title={t} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, fontWeight: 700, fontSize: 21, ...num, flex: `${v} 1 0`, minWidth: 0, background: bg, color: c, overflow: 'hidden' }}>{v >= 8 ? `₹${v}` : v >= 5 ? v : ''}</div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {where.map(([t, v, bg, , ic, amount]) => (
                      <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ width: 14, height: 14, borderRadius: 4, background: bg }} />
                        <TmcIcon name={ic} size={19} />
                        <span style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{t}</span>
                        <span style={{ ...num, color: MUT, fontSize: 16 }}>{rs(amount)}</span>
                        <span style={{ ...num, fontWeight: 700, minWidth: 48, textAlign: 'right' }}>{v < 0 ? '−' : ''}₹{Math.abs(v)}</span>
                      </div>
                    ))}
                  </div>
                  {lossNow && <span style={{ color: RED, fontWeight: 600 }}>You spent more than you earned, so the costs are more than ₹100.</span>}
                  {S.rawCost === 0 && <span style={{ color: MUT, fontSize: 16 }}>Raw material is ₹0 because no recipe costs are set yet (Stock page).</span>}
                </>
              ) : <None>No sales in these dates</None>}
            </Panel>
            <Panel icon="reports" title="Top 5 dishes by profit">
              {top5.length ? <Share rows={top5.map(([name, v]) => [name, v.profit, photo[name] || ''])} /> : <None>No dishes sold in these dates</None>}
            </Panel>
          </div>

          <Panel icon="menu" title="Dish-wise sales and profit" right={<Segments pad={15} options={[['amount', 'Top sales'], ['profit', 'Top profit'], ['cost', 'Food cost %']]} value={sort} onChange={setSort} />}>
            <Table
              minWidth={760}
              cols={[['Dish', '34%'], ['Sold', '13%'], ['Sales', '13%'], ['Raw cost', '13%'], ['Food cost', '13%'], ['Profit', '13%']]}
              rows={dishes.map(([name, v]) => [
                <span key="n" style={{ display: 'flex', alignItems: 'center', gap: 10, whiteSpace: 'nowrap' }}>
                  <Photo url={photo[name]} />
                  {name}
                </span>,
                v.qty,
                rs(v.amount),
                v.cost ? rs(v.cost) : '—',
                v.cost ? `${pct(v.cost, v.amount - v.gst)}%` : '—',
                rs(v.profit),
              ])}
            />
            {!dishes.length && <None>No dishes sold in these dates</None>}
          </Panel>

          <div style={twoCols}>
            <Panel icon="booking" title="Day by day">
              <Table
                minWidth={360}
                maxHeight={470}
                cols={[['Day', '34%'], ['Orders', '22%'], ['Sales', '22%'], ['Profit', '22%']]}
                rows={S.days.map(([d, v]) => [short(d).join(' '), v.orders, rs(v.amount), rs(v.amount - v.gst - v.cost)])}
                foot={['Total', inRange.length, rs(S.sales), rs(S.profit)]}
              />
            </Panel>
            <Panel icon="table" title="Table-wise sales">
              {S.tables.length ? <Share rows={S.tables.map(([t, v]) => [t === '—' ? 'Takeaway and other' : `Table ${t}`, v.amount])} /> : <None>No orders in these dates</None>}
            </Panel>
          </div>

          {!one && heatMax > 0 && (
            <Panel icon="time" title="Busy hours">
              <Hint>Orders on each weekday, added up over these dates. Darker means busier.</Hint>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ borderCollapse: 'separate', borderSpacing: 4, width: '100%', minWidth: 60 + hourCols.length * 48, tableLayout: 'fixed', fontSize: 16, ...num }}>
                  <thead><tr><td style={{ width: 48 }} />{hourCols.map((h) => <th key={h} scope="col" style={{ fontWeight: 500, color: MUT }}>{hourShort(h)}</th>)}</tr></thead>
                  <tbody>
                    {[1, 2, 3, 4, 5, 6, 0].map((w) => (
                      <tr key={w}>
                        <th scope="row" style={{ textAlign: 'left', fontWeight: 600, position: 'sticky', left: 0, background: '#FFFFFF' }}>{DOW[w]}</th>
                        {hourCols.map((h) => {
                          const v = heat[w][h] || 0;
                          const k = v / heatMax;
                          return <td key={h} style={{ height: 40, borderRadius: 8, textAlign: 'center', fontWeight: 600, background: v ? `color-mix(in srgb, ${A} ${Math.round(k > 0.5 ? 60 + k * 40 : 10 + k * 60)}%, #FFFFFF)` : SOFT, color: k > 0.5 ? '#FFFFFF' : INK }}>{v || ''}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          <div style={twoCols}>
            <Panel icon="menu" title="Sales by food type">
              {inRange.length ? <Share rows={rank(types)} /> : <None>No dishes sold in these dates</None>}
            </Panel>
            <Panel icon="problem" title="Not ordered in these dates">
              <Hint>{unsold.length ? `${unsold.length} of ${menu.filter((m) => m.isAvailable).length} dishes on the menu` : 'Every dish on the menu was ordered'}</Hint>
              {unsold.length > 0 && <Table maxHeight={420} cols={[['Dish', '70%'], ['Price', '30%']]} rows={(allUnsold ? unsold : unsold.slice(0, 5)).map((m) => [wrap(m.name), rs(m.price)])} />}
              {unsold.length > 5 && <button type="button" onClick={() => setAllUnsold(!allUnsold)} style={{ ...tool, minHeight: 46, padding: '0 14px', alignSelf: 'flex-start' }}>{allUnsold ? 'Show less' : `See all ${unsold.length}`}</button>}
            </Panel>
            {Object.keys(areas).length > 1 && <Panel icon="location" title="Sales by area"><Share rows={rank(areas)} /></Panel>}
            <Panel icon="close" title="Cancelled orders">
              {lost.length ? (
                <Table maxHeight={420} cols={[['Order', '45%'], ['Why', '30%'], ['Amount', '25%']]} rows={lost.map((o) => [<span key="o">Table {o.table?.tableNumber ?? '—'}<Under>{stamp(o.createdAt)}</Under></span>, <span key="w">{wrap(o.cancel?.reason || 'Not recorded')}{o.cancel?.byName && <Under>{o.cancel.byName}</Under>}</span>, rs(o.totalAmount)])} foot={[`Total, ${lost.length}`, '', rs(lost.reduce((t, o) => t + o.totalAmount, 0))]} />
              ) : <None>No cancelled orders in these dates</None>}
            </Panel>
            <Panel icon="discount" title="Discounts given">
              {offs.length ? (
                <Table maxHeight={420} cols={[['Bill', '42%'], ['Given by', '33%'], ['Off', '25%']]} rows={offs.map((o) => [<span key="b">{o.billNo ? `No. ${o.billNo}` : 'No number'}<Under>{stamp(o.createdAt)}</Under></span>, wrap(o.settledByName || 'Not recorded'), rs(o.discount)])} foot={[`Total, ${offs.length}`, '', rs(S.discounts)]} />
              ) : <None>No discounts in these dates</None>}
            </Panel>
          </div>

          <div style={twoCols}>
            <Panel icon="people" title="Sales by waiter">
              {takers.length ? (
                <>
                  <Hint>Who took each order. Orders from before this report show as Not recorded.</Hint>
                  <Table maxHeight={420} cols={[['Taken by', '50%'], ['Orders', '20%'], ['Sales', '30%']]} rows={takers.map((r) => [wrap(r.name), r.o, rs(r.s)])} foot={['Total', inRange.length, rs(S.sales)]} />
                </>
              ) : <None>No orders in these dates</None>}
            </Panel>
            <Panel icon="kitchen" title="Kitchen time">
              {cooked.length ? (
                <>
                  <Hint>Usual time over {count(cooked.length, 'order', 'orders')} the kitchen marked ready</Hint>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
                    {[['Order to ready', middle(cooked.map((o) => mins(o.createdAt, o.readyAt)))], ['Before cooking', middle(started.map((o) => mins(o.createdAt, o.cookingAt)))], ['Cooking', middle(started.map((o) => mins(o.cookingAt, o.readyAt)))]].map(([t, v]) => (
                      <Tile key={t} label={t} value={took(v)} style={{ padding: '12px 14px' }} />
                    ))}
                  </div>
                  <span style={{ fontWeight: 700 }}>Slowest orders</span>
                  <Table cols={[['Order', '60%'], ['Took', '40%']]} rows={slow.map((o) => [wrap(`Table ${o.table?.tableNumber ?? '—'}`, <Under key="u">{stamp(o.createdAt)}</Under>), took(mins(o.createdAt, o.readyAt))])} />
                </>
              ) : <None>No times yet. They are saved when the kitchen marks an order as cooking and then ready.</None>}
            </Panel>
            <StockReports prevFrom={prevFrom} from={from} to={to} />
          </div>

          <CashCheck from={from} to={to} cashOn={cashOn} unknownOn={unknownOn} />

          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'stretch' }}>
            <Panel icon="cash" title="Cash, UPI and card by cashier" style={{ flex: '3 1 560px' }}>
              <Table
                minWidth={560}
                cols={[['Cashier', '34%'], ['Cash', '16%'], ['UPI', '16%'], ['Card', '16%'], ...(online ? [['Online', '16%']] : []), ['Total', '16%']]}
                rows={payRows.map(([who, v]) => [who, rs(v.cash), rs(v.upi), rs(v.card), ...(online ? [rs(v.online)] : []), rs(v.total)])}
                foot={['Total', rs(payTotal('cash')), rs(payTotal('upi')), rs(payTotal('card')), ...(online ? [rs(payTotal('online'))] : []), rs(payTotal('total'))]}
              />
            </Panel>
            <Panel icon="money" title="GST for filing" style={{ flex: '2 1 300px' }}>
              <Hint>{S.filing.invoices ? `${S.filing.invoices} paid bills (No. ${S.filing.first} to ${S.filing.last}), SAC 996331` : 'Paid bills, SAC 996331'}</Hint>
              <Table
                minWidth={260}
                cols={[['Part', '55%'], ['Amount', '45%']]}
                rows={S.filing.lines.map(([name, amount]) => [name, rp(amount)])}
                foot={['Total', rp(S.filing.value)]}
              />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
