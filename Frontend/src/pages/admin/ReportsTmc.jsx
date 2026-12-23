import { useEffect, useState } from 'react';
import orderService from '../../services/orderService';
import menuService from '../../services/menuService';
import reportService from '../../services/reportService';
import ingredientService, { qtyText } from '../../services/ingredientService';
import { thumb } from '../../components/customer/MenuItemCard';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { WaveChart, ChartStyle, useChartStyle, WAVE } from '../../components/admin/WaveChart';
import { PRESETS, daysAgo, day, loadPlateCost, summarize, downloadExcel, net, pct } from './Reports';

// Reports in the TMC 2nd design ("Restaurant admin → Reports"): metric tabs over a tappable bar
// chart, what time you earned, number cards, where every ₹100 goes, top dishes, and tables.
const A = 'var(--accent, #1B1A17)';
const BRASS = 'var(--brass, #F2A625)';
const INK = 'var(--text, #1B1A17)';
const MUT = 'var(--muted, #57534B)';
const LINE = 'var(--border, #E9E6DF)';
const SOFT = 'var(--soft, #F5F3EE)';
const PREV = '#CFCABD';
const card = { background: '#FFFFFF', border: `1px solid ${LINE}`, borderRadius: 18, boxSizing: 'border-box', minWidth: 0 };
const bare = { font: 'inherit', border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer', padding: 0 };
const h2 = { margin: 0, fontWeight: 700, letterSpacing: '-.01em', fontSize: 22, lineHeight: 1.2 };
const num = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };

const rs = (n) => `${n < 0 ? '−' : ''}₹${Math.round(Math.abs(n)).toLocaleString('en-IN')}`;
const rp = (n) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const SECTION = { starters: 'Starters', desserts: 'Desserts', beverages: 'Drinks' };
const GROUP = { veg: 'veg', 'non-veg': 'non-veg', bread: 'breads' };
const NAME = { s: 'Money earned', p: 'Profit', o: 'Orders', a: 'Average order' };
const val = (r, m) => (m === 'a' ? (r.o ? r.s / r.o : 0) : r[m]);
const fmt = (v, m) => (m === 'o' ? String(Math.round(v)) : rs(v));
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const toDate = (iso) => new Date(`${iso}T00:00:00`);
const short = (iso) => { const d = toDate(iso); return [DOW[d.getDay()], d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })]; };
const long = (iso) => toDate(iso).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
const shift = (iso, n) => { const d = toDate(iso); d.setDate(d.getDate() + n); return day(d); };
const h12 = (h) => h % 12 || 12;
const ap = (h) => (h % 24 < 12 ? 'am' : 'pm');
const hourName = (h) => `${h12(h)}${ap(h) !== ap(h + 1) ? ` ${ap(h)}` : ''} to ${h12(h + 1)} ${ap(h + 1)}`;

function Pills({ items, value, onPick }) {
  return (
    <div style={{ display: 'flex', gap: 4, background: SOFT, borderRadius: 14, flexWrap: 'wrap', padding: 4 }}>
      {items.map(([k, t]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)} style={{ ...bare, fontWeight: 600, borderRadius: 10, whiteSpace: 'nowrap', flex: '1 0 auto', minHeight: 44, padding: '0 15px', color: value === k ? '#FFFFFF' : INK, background: value === k ? A : 'transparent' }}>
          {t}
        </button>
      ))}
    </div>
  );
}

// Bar chart from the design: grid lines, value over each bar, the tapped bar in brass with a
// black bubble, optional grey bars for the period before. rows: [{ s, p, o, key }]
function Bars({ rows, prev, m, sel, onSel, lab, names, height = 300, headroom = 1.3 }) {
  const v = rows.map((r) => val(r, m));
  const q = prev ? prev.map((r) => val(r, m)) : [];
  const mx = Math.max(1, ...v, ...q) * 1.02;
  let st = 10 ** Math.floor(Math.log10(mx / 4));
  st = [1, 2, 2.5, 5, 10].map((x) => x * st).find((x) => mx / x <= 5) || st * 10;
  if (m === 'o') st = Math.max(1, Math.round(st));
  const top = Math.max(mx * headroom, st);
  const pc = (x) => `${((x / top) * 100).toFixed(2)}%`;
  const ticks = [];
  for (let y = 0; y <= mx + st * 0.4; y += st) ticks.push(y);
  const n = rows.length;
  const dense = n > 12;
  const ev = Math.ceil(n / 10);
  const two = !!prev;
  const aw = m === 'o' ? 34 : 74;
  if (!n) return null;
  return (
    <div style={{ display: 'flex', gap: 12, paddingTop: 6 }}>
      <div style={{ position: 'relative', width: aw, flexShrink: 0, height }}>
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
                    {two && <span style={{ display: 'block', width: dense ? '36%' : '30%', height: pc(q[i] || 0), background: PREV, borderRadius: '5px 5px 0 0' }} />}
                    <span style={{ display: 'block', width: two ? '40%' : dense ? '72%' : '58%', height: pc(v[i]), background: on ? BRASS : A, borderRadius: '6px 6px 0 0' }} />
                  </div>
                  {!on && !dense && <span style={{ ...num, fontSize: 16, fontWeight: 600, position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: `calc(${pc(Math.max(v[i], q[i] || 0))} + 5px)` }}>{fmt(v[i], m)}</span>}
                </button>
              );
            })}
          </div>
          <div style={{ position: 'absolute', left: `${Math.min(94, Math.max(6, ((sel + 0.5) / n) * 100))}%`, bottom: `calc(${pc(Math.max(v[sel], q[sel] || 0))} + 8px)`, transform: 'translateX(-50%)', background: 'var(--side-bg, #1B1A17)', color: '#FFFFFF', borderRadius: 12, padding: '6px 10px', textAlign: 'center', pointerEvents: 'none', whiteSpace: 'nowrap' }}>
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

function Panel({ icon, title, children, style, right }) {
  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14, padding: 20, ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <TmcIcon name={icon} size={24} />
        <h2 style={h2}>{title}</h2>
        {right && <div style={{ marginLeft: 'auto' }}>{right}</div>}
      </div>
      {children}
    </div>
  );
}

function Share({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return rows.map(([name, v, img], i) => (
    <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {img !== undefined && (img ? <img src={img} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} style={{ width: 42, height: 44, borderRadius: 9, objectFit: 'cover', flexShrink: 0, background: SOFT }} /> : <span style={{ width: 42, height: 44, borderRadius: 9, background: SOFT, flexShrink: 0 }} />)}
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

const RED = '#A3341F';
const GREEN = '#1E6B41';
const Hint = ({ children }) => <span style={{ color: MUT, fontSize: 16, marginTop: -6 }}>{children}</span>;
const stamp = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const gap = (n) => (Math.abs(n) < 0.5 ? <span style={{ color: GREEN, fontWeight: 700 }}>Correct</span> : <span style={{ color: n < 0 ? RED : INK, fontWeight: 700 }}>{rs(Math.abs(n))} {n < 0 ? 'missing' : 'extra'}</span>);

// Opening + cash sales − paid out should be in the drawer at night. cashOn: day → ₹ cash from the bills.
// ponytail: a bill counts on the day it was ordered, like the rest of Reports; save the payment time if midnight bills matter.
function CashCheck({ from, to, cashOn, unknownOn }) {
  const [checks, setChecks] = useState(null);
  const [form, setForm] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fill = (c) => setForm(c ? { opening: String(c.opening), paidOut: String(c.paidOut), counted: String(c.counted), note: c.note } : { opening: '', paidOut: '', counted: '', note: '' });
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
      setMsg(err.response?.data?.message || 'Could not save. Check the internet and try again.');
    }
    setBusy(false);
  }
  const box = (k, label, required) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 150px', minWidth: 0, fontWeight: 600 }}>
      {label}
      <input type="number" inputMode="decimal" min="0" max="10000000" step="0.01" placeholder="₹0" required={required} value={form[k]} onChange={(e) => { setForm({ ...form, [k]: e.target.value }); setMsg(''); }} style={{ font: 'inherit', width: '100%', minHeight: 48, boxSizing: 'border-box', padding: '0 12px', borderRadius: 12, border: `1.5px solid ${LINE}`, color: INK, background: '#FFFFFF' }} />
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
          <input maxLength={200} placeholder="What was the cash paid out for?" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} style={{ font: 'inherit', width: '100%', minHeight: 48, boxSizing: 'border-box', padding: '0 12px', borderRadius: 12, border: `1.5px solid ${LINE}`, color: INK, background: '#FFFFFF' }} />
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
    Promise.all([ingredientService.history(new Date(`${prevFrom}T00:00:00`).toISOString(), new Date(`${to}T23:59:59.999`).toISOString()), ingredientService.getAll()])
      .then(([h, l]) => { if (on) { setLog(h); setNow(Object.fromEntries(l.map((i) => [i._id, i.supplierName]))); } })
      .catch(() => { if (on) { setLog([]); setBad(true); } });
    return () => { on = false; };
  }, [prevFrom, to]);
  if (!log) return null;
  if (bad) return <Panel icon="stock" title="Missing stock and suppliers"><span role="alert" style={{ color: RED, fontWeight: 600 }}>Could not load the stock history. Please reload the page.</span></Panel>;
  const inside = log.filter((l) => day(new Date(l.createdAt)) >= from);
  const counts = inside.filter((l) => l.type === 'count');
  const worth = (l) => l.qty * (l.cost || 0);
  const missing = counts.reduce((t, l) => t + Math.max(0, -worth(l)), 0);

  const buys = inside.filter((l) => l.type === 'received');
  const by = {};
  buys.forEach((l) => {
    const name = (l.supplier || (l.note || '').replace(/^From /, '') || now[l.ingredient] || '').trim() || 'No supplier name';
    const r = (by[name.toLowerCase()] = by[name.toLowerCase()] || { name, times: 0, spent: 0 });
    r.times += 1;
    r.spent += worth(l);
  });
  const suppliers = Object.values(by).sort((a, b) => b.spent - a.spent);
  const noPrice = buys.filter((l) => !l.cost).length;
  // First and latest price paid for each ingredient; the log is newest first.
  const price = {};
  log.filter((l) => l.type === 'received' && l.cost > 0).forEach((l) => {
    const p = (price[l.ingredient] = price[l.ingredient] || { name: l.name, unit: l.unit, last: l.cost, inside: day(new Date(l.createdAt)) >= from });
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
              <span key="n" style={{ whiteSpace: 'normal' }}>{l.name}<span style={{ display: 'block', color: MUT, fontSize: 16, fontWeight: 500 }}>{l.was === undefined ? '' : `Expected ${qtyText(l.was)}, counted ${qtyText(l.was + l.qty)}. `}{short(day(new Date(l.createdAt)))[1]}</span></span>,
              <span key="d" style={{ color: l.qty < 0 ? RED : INK }}>{l.qty < 0 ? '−' : '+'}{qtyText(Math.abs(l.qty))} {l.unit}</span>,
              l.cost ? rs(worth(l)) : 'No cost',
            ])}
            foot={['Missing', '', rs(missing)]}
          />
        ) : <span style={{ color: MUT }}>No differences found by a stock count in these dates. Count your items on the Stock page to check.</span>}
      </Panel>
      <Panel icon="received" title="Supplier spending">
        {suppliers.length ? (
          <>
            <Hint>From goods received on the Stock page{noPrice ? `. ${noPrice} ${noPrice === 1 ? 'delivery' : 'deliveries'} had no price` : ''}</Hint>
            {cut}
            <Table maxHeight={420} cols={[['Supplier', '46%'], ['Items', '20%'], ['Spent', '34%']]} rows={suppliers.map((r) => [<span key="n" style={{ whiteSpace: 'normal' }}>{r.name}</span>, r.times, rs(r.spent)])} foot={['Total', buys.length, rs(suppliers.reduce((t, r) => t + r.spent, 0))]} />
            {up.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ fontWeight: 700 }}>Price went up</span>
                {up.slice(0, 8).map((p) => <span key={p.name}><b>{p.name}</b>: {perUnit(p.first, p.unit)} to {perUnit(p.last, p.unit)}, <span style={{ color: RED, fontWeight: 600 }}>up {Math.round((p.last / p.first - 1) * 100)}%</span></span>)}
                <Hint>Compared with the first price paid since {short(prevFrom)[1]}</Hint>
              </div>
            )}
          </>
        ) : <span style={{ color: MUT }}>No goods received in these dates</span>}
      </Panel>
    </>
  );
}

export function ReportsTmc() {
  const [per, setPer] = useState('Last 7 days');
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(daysAgo(0));
  const [all, setAll] = useState(null); // this period and the one before, cancelled left out
  const [cancelled, setCancelled] = useState([]);
  const [menu, setMenu] = useState([]);
  const [plateCost, setPlateCost] = useState({});
  const [photo, setPhoto] = useState({});
  const [met, setMet] = useState('s');
  const [sel, setSel] = useState(null);
  const [hsel, setHsel] = useState(null);
  const [type, setType] = useState('all');
  const [pay, setPay] = useState('all');
  const [cmp, setCmp] = useState(false);
  const [sort, setSort] = useState('amount');
  const [mail, setMail] = useState('');
  const [chart, setChart] = useChartStyle();
  const wave = chart === 'wave';

  const n = Math.round((toDate(to) - toDate(from)) / 864e5) + 1;
  const one = n === 1;
  const back = one ? 7 : n; // compare a single day with the same day a week before
  // Calendar months compare with the month before; other dates with the same number of days before.
  const month = per === 'This month' || per === 'Last month';
  const prevFrom = month ? day(new Date(toDate(from).getFullYear(), toDate(from).getMonth() - 1, 1)) : shift(from, -back);
  const prevEnd = per === 'This month' ? shift(prevFrom, n) : from; // this month so far vs the same dates last month

  useEffect(() => {
    loadPlateCost().then(setPlateCost).catch(() => {});
    menuService.getAllMenuItems().then((l) => { setMenu(l); setPhoto(Object.fromEntries(l.filter((m) => m.imageUrl).map((m) => [m.name, thumb(m.imageUrl)]))); }).catch(() => {});
  }, []);
  useEffect(() => {
    setAll(null);
    setSel(null);
    setHsel(null);
    orderService
      .getAllOrders({ startDate: new Date(`${prevFrom}T00:00:00`).toISOString(), endDate: new Date(`${to}T23:59:59.999`).toISOString() })
      .then((l) => {
        setAll(l.filter((o) => o.status !== 'cancelled'));
        setCancelled(l.filter((o) => o.status === 'cancelled'));
      })
      .catch(() => { setAll([]); setCancelled([]); });
  }, [prevFrom, to]);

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
  async function emailSummary() {
    setMail('Sending…');
    try {
      const r = await reportService.sendDailySummary();
      setMail(r.sent ? 'Sent to your email' : r.reason || 'Not sent');
    } catch {
      setMail('Could not send');
    }
  }

  const orders = all || [];
  const inRange = orders.filter((o) => day(new Date(o.createdAt)) >= from);
  const before = orders.filter((o) => { const d = day(new Date(o.createdAt)); return d < from && d < prevEnd && (!one || month || d === prevFrom); });
  const S = summarize(inRange, plateCost);
  const keep = (o) => (type === 'all' || (type === 'take') === !!o.token) && (pay === 'all' || o.payMode === pay);
  const amt = (o) => o.totalAmount - (o.discount || 0);
  const cost = (o) => o.items.reduce((s, i) => s + (plateCost[i.menuItem] || 0) * (i.portion ?? 1) * i.quantity, 0);
  const add = (r, o) => { r.s += amt(o); r.p += net(amt(o)) - cost(o); r.o += 1; return r; };
  const zero = (key) => ({ key, s: 0, p: 0, o: 0 });
  const sum = (list) => list.filter(keep).reduce(add, zero('t'));
  const byDay = (list, start, len) => {
    const rows = Array.from({ length: len }, (_, i) => zero(shift(start, i)));
    const at = Object.fromEntries(rows.map((r) => [r.key, r]));
    list.filter(keep).forEach((o) => { const r = at[day(new Date(o.createdAt))]; if (r) add(r, o); });
    return rows;
  };
  const hourOf = (o) => new Date(o.createdAt).getHours();
  const hoursSeen = inRange.filter(keep).map(hourOf);
  const h0 = hoursSeen.length ? Math.min(...hoursSeen, 12) : 12;
  const h1 = hoursSeen.length ? Math.max(...hoursSeen, 21) : 21;
  const byHour = (list) => {
    const rows = Array.from({ length: h1 - h0 + 1 }, (_, i) => zero(h0 + i));
    list.filter(keep).forEach((o) => { const r = rows[hourOf(o) - h0]; if (r) add(r, o); });
    return rows;
  };
  const best = (rows) => rows.reduce((b, r, i) => (val(r, met) > val(rows[b], met) ? i : b), 0);
  const onDay = (list, iso) => list.filter((o) => day(new Date(o.createdAt)) === iso);

  const T = sum(inRange);
  const P = sum(before);
  const was = one && !month ? `last ${DOW[toDate(from).getDay()]}` : per === 'Last 7 days' ? 'last week' : per === 'This month' ? 'the same dates last month' : month ? 'the month before' : `${n} days before`;
  const mainRows = one ? byHour(inRange) : byDay(inRange, from, n);
  const prevRows = one ? byHour(before) : byDay(before, prevFrom, n);
  const s1 = Math.min(sel ?? best(mainRows), mainRows.length - 1);
  const dayIso = one ? from : mainRows[s1]?.key;
  const H = byHour(onDay(inRange, dayIso));
  const hs = hsel ?? best(H);
  const part = (a, b) => fmt(val(H.filter((r) => r.key >= a && r.key < b).reduce((t, r) => ({ ...t, s: t.s + r.s, p: t.p + r.p, o: t.o + r.o }), zero('x')), met), met);
  const bi = best(mainRows);

  const pays = {};
  S.pays.forEach(([k, v]) => {
    const who = k.split('|')[1];
    const r = (pays[who] = pays[who] || { cash: 0, upi: 0, card: 0, online: 0, other: 0, total: 0 });
    Object.keys(r).forEach((f) => (r[f] += v[f]));
  });
  const payRows = Object.entries(pays).sort((a, b) => b[1].total - a[1].total);
  const online = payRows.some(([, v]) => v.online);
  const payTotal = (f) => payRows.reduce((t, [, v]) => t + v[f], 0);
  const top5 = [...S.dishes].sort((a, b) => b[1].profit - a[1].profit).slice(0, 5);
  const dishes = [...S.dishes].sort((a, b) => (sort === 'cost' ? pct(b[1].cost, net(b[1].amount)) - pct(a[1].cost, net(a[1].amount)) : b[1][sort] - a[1][sort]));
  const where = S.sales > 0 ? [['Profit', S.profit, A, '#FFFFFF', 'money'], ['Raw material', S.rawCost, BRASS, INK, 'stock'], ['GST', S.gst, 'var(--faint, #8C877B)', '#FFFFFF', 'reports']].map(([t, v, bg, c, ic]) => [t, Math.max(0, Math.round((v / S.sales) * 100)), bg, c, ic]) : [];
  const dayRows = [...S.days];

  // Busy hours: orders per weekday and hour over all the chosen dates.
  const heat = Array.from({ length: 7 }, () => ({}));
  inRange.forEach((o) => { const d = new Date(o.createdAt); const w = heat[d.getDay()]; w[d.getHours()] = (w[d.getHours()] || 0) + 1; });
  const heatMax = Math.max(0, ...heat.flatMap((w) => Object.values(w)));
  const heatHours = inRange.map(hourOf);
  const hourCols = heatHours.length ? Array.from({ length: Math.max(...heatHours) - Math.min(...heatHours) + 1 }, (_, i) => Math.min(...heatHours) + i) : [];
  const byId = Object.fromEntries(menu.map((m) => [m._id, m]));
  const types = {};
  const areas = {};
  const sold = new Set();
  inRange.forEach((o) => {
    const a = o.token ? 'Takeaway' : o.table?.area || 'Main hall';
    areas[a] = (areas[a] || 0) + amt(o);
    o.items.forEach((i) => {
      sold.add(i.menuItem);
      const d = byId[i.menuItem];
      const t = !d ? 'Deleted dishes' : d.section === 'mains' ? `Main, ${GROUP[d.group] || d.group}` : `${SECTION[d.section] || d.section}, ${d.group}`;
      types[t] = (types[t] || 0) + i.price * i.quantity;
    });
  });
  const cashOn = {}; // day → ₹ cash from paid bills
  const unknownOn = {};
  S.pays.forEach(([k, v]) => { const d = k.split('|')[0]; cashOn[d] = (cashOn[d] || 0) + v.cash; unknownOn[d] = (unknownOn[d] || 0) + v.other; });
  // Who took the orders, by login (two waiters can share a name).
  const taken = {};
  inRange.forEach((o) => { const k = o.takenBy || o.takenByName || ''; const r = (taken[k] = taken[k] || { name: o.takenByName || 'Not recorded', o: 0, s: 0 }); r.o += 1; r.s += amt(o); });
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
  const lost = cancelled.filter((o) => day(new Date(o.createdAt)) >= from);
  const offs = inRange.filter((o) => o.discount > 0);
  const when = (o) => stamp(o.createdAt);

  const tab = (f) => {
    const v = val(T, f);
    const q = val(P, f);
    const c = q ? Math.round((v / q - 1) * 100) : 0;
    const on = f === met;
    return (
      <button key={f} type="button" aria-pressed={on} onClick={() => { setMet(f); setSel(null); setHsel(null); }} style={{ ...bare, display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left', padding: '18px 20px 16px', minWidth: 0, background: on ? SOFT : '#FFFFFF', boxShadow: `inset 0 -5px 0 ${on ? 'var(--brass, #F2A625)' : 'transparent'}` }}>
        <span style={{ fontSize: 17, fontWeight: 600, color: on ? INK : MUT }}>{NAME[f]}</span>
        <span style={{ ...num, fontSize: 32, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-.01em' }}>{fmt(v, f)}</span>
        <span style={{ fontSize: 16, fontWeight: 600, color: c < 0 ? '#A3341F' : c > 0 ? '#1E6B41' : MUT }}>
          {!q ? `Nothing to compare with ${was}` : c === 0 ? `Same as ${was}` : `${c > 0 ? '▲' : '▼'} ${Math.abs(c)}% ${c > 0 ? 'more' : 'less'} than ${was}`}
        </span>
      </button>
    );
  };
  const select = (icon, label, value, set, opts) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#FFFFFF', borderRadius: 12, border: `1.5px solid ${LINE}`, minHeight: 46, padding: '0 10px 0 12px' }}>
      <TmcIcon name={icon} size={19} />
      <select className="tmc-bare" aria-label={label} value={value} onChange={(e) => { set(e.target.value); setSel(null); setHsel(null); }} style={{ font: 'inherit', fontWeight: 600, color: INK, background: 'transparent', border: 0, minHeight: 44, cursor: 'pointer' }}>
        {opts.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
      </select>
    </label>
  );
  const small = [['Paid', S.paid, '#1E6B41', 'yes'], ['Not paid yet', S.sales - S.paid, '#A3341F', 'time'], ['Discounts', S.discounts, '#5F4A86', 'discount'], ['GST', S.gst, MUT, 'reports'], ['Raw material', S.rawCost, '#8A5300', 'stock']];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, color: INK, fontSize: 17, lineHeight: 1.4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 220 }}>
          <h1 style={{ margin: 0, fontWeight: 700, letterSpacing: '-.01em', fontSize: 30, lineHeight: 1.15 }}>Reports</h1>
          <span style={{ color: MUT }}>{one ? long(from) : `${long(from)} to ${long(to)}`}</span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {mail && <span style={{ color: MUT }}>{mail}</span>}
          <button type="button" onClick={emailSummary} style={{ ...bare, minHeight: 44, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, whiteSpace: 'nowrap', borderRadius: 12, padding: '0 16px', background: '#FFFFFF', border: `1.5px solid ${LINE}` }}>
            <TmcIcon name="email" size={19} />Email today's summary
          </button>
          <button type="button" disabled={!inRange.length} onClick={() => downloadExcel(inRange, from, to)} style={{ ...bare, minHeight: 44, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, whiteSpace: 'nowrap', borderRadius: 12, padding: '0 16px', background: A, color: '#FFFFFF', opacity: inRange.length ? 1 : 0.5 }}>
            <TmcIcon name="download" size={19} />Download Excel
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <Pills items={PRESETS.map(([t]) => [t, t])} value={per} onPick={pickPreset} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#FFFFFF', borderRadius: 12, whiteSpace: 'nowrap', border: `1.5px solid ${LINE}`, minHeight: 52, padding: '0 12px', flex: '1 0 auto' }}>
          <input className="tmc-bare" type="date" aria-label="From date" value={from} max={daysAgo(0)} onChange={(e) => pickDate('from', e.target.value)} style={{ font: 'inherit', fontWeight: 600, color: INK, background: 'transparent', border: 0, minHeight: 44, width: 140, padding: 0 }} />
          <span style={{ color: MUT }}>to</span>
          <input className="tmc-bare" type="date" aria-label="To date" value={to} max={daysAgo(0)} onChange={(e) => pickDate('to', e.target.value)} style={{ font: 'inherit', fontWeight: 600, color: INK, background: 'transparent', border: 0, minHeight: 44, width: 140, padding: 0 }} />
        </div>
      </div>

      {all === null ? (
        <div style={{ color: MUT }}>Loading report…</div>
      ) : (
        <>
          <div style={{ ...card, overflow: 'hidden' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(210px, 100%), 1fr))', borderBottom: `1px solid ${LINE}` }}>{['s', 'p', 'o', 'a'].map(tab)}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18, padding: 20 }}>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 280 }}>
                  <span style={{ color: MUT }}>{one ? 'Best time, ' : 'Best day, '}{NAME[met].toLowerCase()}</span>
                  <span style={{ fontWeight: 700, fontSize: 22, lineHeight: 1.3 }}>
                    {T.o ? `${one ? hourName(mainRows[bi].key) : long(mainRows[bi].key)}: ${fmt(val(mainRows[bi], met), met)}` : 'No orders in these dates'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {select('take-order', 'Dine in or takeaway', type, setType, [['all', 'All orders'], ['dine', 'Dine in'], ['take', 'Takeaway']])}
                  {select('payments', 'How they paid', pay, setPay, [['all', 'All payments'], ['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['online', 'Online']])}
                  <ChartStyle value={chart} options={[['wave', 'Wave'], ['plain', 'Bars']]} onChange={setChart} />
                  <button type="button" aria-pressed={cmp} onClick={() => setCmp(!cmp)} style={{ ...bare, display: 'flex', alignItems: 'center', gap: 8, background: '#FFFFFF', borderRadius: 12, fontWeight: 600, whiteSpace: 'nowrap', border: `1.5px solid ${LINE}`, minHeight: 46, padding: '0 14px' }}>
                    <span style={{ width: 20, height: 20, borderRadius: 6, boxSizing: 'border-box', border: `2px solid ${INK}`, background: cmp ? INK : '#FFFFFF', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{cmp && <TmcIcon name="yes" size={14} stroke={3} />}</span>
                    Compare
                  </button>
                </div>
              </div>
              {wave ? (
                <WaveChart
                  title={NAME[met]}
                  labels={mainRows.map((r) => (one ? `${h12(r.key)} ${ap(r.key)}` : short(r.key)[1]))}
                  series={[
                    { name: NAME[met], colour: WAVE.main, values: mainRows.map((r) => val(r, met)) },
                    ...(cmp ? [{ name: 'Before', colour: WAVE.before, values: mainRows.map((_, i) => (prevRows[i] ? val(prevRows[i], met) : 0)) }] : []),
                  ]}
                  format={(v) => fmt(v, met)}
                  note={(i) => (met === 'o' ? `${rs(mainRows[i].s)} earned` : `${mainRows[i].o} ${mainRows[i].o === 1 ? 'order' : 'orders'}`)}
                  sel={s1}
                  onSel={(i) => { setSel(i); setHsel(null); }}
                  height={320}
                  legend={false}
                />
              ) : <Bars
                rows={mainRows}
                prev={cmp ? prevRows : null}
                m={met}
                sel={s1}
                onSel={(i) => { setSel(i); setHsel(null); }}
                lab={one ? (r) => [`${h12(r.key)} ${ap(r.key)}`, ''] : (r) => short(r.key)}
                names={one ? (r) => hourName(r.key) : (r) => long(r.key)}
              />}
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center', color: MUT, fontSize: 16, fontWeight: 600 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 13, height: 13, borderRadius: 4, background: wave ? WAVE.main : A }} />{one ? long(from) : `These ${n} days`}</span>
                {cmp && <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 13, height: 13, borderRadius: 4, background: wave ? WAVE.before : PREV }} />{one && !month ? 'Same day, week before' : month ? 'The month before' : `${n} days before`}</span>}
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 13, height: 13, borderRadius: wave ? 7 : 4, background: wave ? '#C0392B' : BRASS }} />The one you tapped</span>
                <span style={{ marginLeft: 'auto', fontWeight: 400 }}>{wave ? 'Tap the wave to see any amount' : 'Tap any bar to see its amount'}</span>
              </div>
            </div>
          </div>

          {!one && (
            <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 18, padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <TmcIcon name="time" size={24} />
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 260 }}>
                  <span style={{ fontWeight: 700, fontSize: 22, lineHeight: 1.25 }}>What time you earned</span>
                  <span style={{ color: MUT }}>{long(dayIso)}</span>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" aria-label="Day before" onClick={() => { setSel(Math.max(0, s1 - 1)); setHsel(null); }} style={{ ...bare, width: 46, height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, background: SOFT }}><TmcIcon name="back" size={20} /></button>
                  <button type="button" aria-label="Next day" onClick={() => { setSel(Math.min(n - 1, s1 + 1)); setHsel(null); }} style={{ ...bare, width: 46, height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, background: SOFT }}><TmcIcon name="next" size={20} /></button>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {[['Busiest time', H[best(H)] && val(H[best(H)], met) ? `${hourName(H[best(H)].key)}, ${fmt(val(H[best(H)], met), met)}` : 'No orders'], ['Lunch, 12 to 4 pm', part(12, 16)], ['Evening, 4 to 10 pm', part(16, 22)]].map(([t, v]) => (
                  <div key={t} style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: '1 1 200px', minWidth: 0, padding: '14px 18px', borderRadius: 14, background: SOFT }}>
                    <span style={{ fontSize: 16, color: MUT, fontWeight: 500 }}>{t}</span>
                    <span style={{ ...num, fontWeight: 700, fontSize: 21 }}>{v}</span>
                  </div>
                ))}
              </div>
              {wave ? (
                <WaveChart
                  title={`${NAME[met]} by hour`}
                  labels={H.map((r) => `${h12(r.key)} ${ap(r.key)}`)}
                  series={[{ name: NAME[met], colour: WAVE.dark, values: H.map((r) => val(r, met)) }]}
                  format={(v) => fmt(v, met)}
                  note={(i) => (met === 'o' ? `${rs(H[i].s)} earned` : `${H[i].o} ${H[i].o === 1 ? 'order' : 'orders'}`)}
                  sel={hs}
                  onSel={setHsel}
                  height={280}
                />
              ) : <Bars rows={H} m={met} sel={hs} onSel={setHsel} lab={(r) => [`${h12(r.key)} ${ap(r.key)}`, '']} names={(r) => hourName(r.key)} height={230} headroom={1.46} />}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: 12 }}>
            {small.map(([t, v, c, ic]) => (
              <div key={t} style={{ ...card, display: 'flex', alignItems: 'center', gap: 10, padding: '14px 12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, width: 42, height: 42, borderRadius: 12, color: c, background: SOFT }}><TmcIcon name={ic} size={22} /></div>
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontSize: 16, color: MUT, fontWeight: 500, whiteSpace: 'nowrap' }}>{t}</span>
                  <span style={{ ...num, fontSize: 21, fontWeight: 700, lineHeight: 1.3 }}>{rs(v)}</span>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(400px, 100%), 1fr))', gap: 16 }}>
            <Panel icon="money" title="Where every ₹100 goes">
              {where.length ? (
                <>
                  <div style={{ display: 'flex', gap: 4, height: 92 }}>
                    {where.filter((w) => w[1] > 0).map(([t, v, bg, c]) => (
                      <div key={t} title={t} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, fontWeight: 700, fontSize: 21, ...num, flex: `${v} 1 0`, minWidth: 0, background: bg, color: c, overflow: 'hidden' }}>{v >= 8 ? `₹${v}` : v}</div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {where.map(([t, v, bg, , ic]) => (
                      <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ width: 14, height: 14, borderRadius: 4, background: bg }} />
                        <TmcIcon name={ic} size={19} />
                        <span style={{ flex: 1, minWidth: 0, fontWeight: 600 }}>{t}</span>
                        <span style={{ ...num, fontWeight: 700 }}>₹{v}</span>
                      </div>
                    ))}
                  </div>
                  {S.rawCost === 0 && <span style={{ color: MUT, fontSize: 16 }}>Raw material is ₹0 because no recipe costs are set yet (Stock page).</span>}
                </>
              ) : <span style={{ color: MUT }}>No sales in these dates</span>}
            </Panel>
            <Panel icon="reports" title="Top 5 dishes by profit">
              {top5.length ? <Share rows={top5.map(([name, v]) => [name, v.profit, photo[name] || ''])} /> : <span style={{ color: MUT }}>No dishes sold in these dates</span>}
            </Panel>
          </div>

          <Panel icon="menu" title="Dish-wise sales and profit" right={<Pills items={[['amount', 'Top sales'], ['profit', 'Top profit'], ['cost', 'Food cost %']]} value={sort} onPick={setSort} />}>
            <Table
              minWidth={760}
              cols={[['Dish', '34%'], ['Sold', '13%'], ['Sales', '13%'], ['Raw cost', '13%'], ['Food cost', '13%'], ['Profit', '13%']]}
              rows={dishes.map(([name, v]) => [
                <span key="n" style={{ display: 'flex', alignItems: 'center', gap: 10, whiteSpace: 'nowrap' }}>
                  {photo[name] ? <img src={photo[name]} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} style={{ width: 42, height: 44, borderRadius: 9, objectFit: 'cover', flexShrink: 0, background: SOFT }} /> : <span style={{ width: 42, height: 44, borderRadius: 9, background: SOFT, flexShrink: 0 }} />}
                  {name}
                </span>,
                v.qty,
                rs(v.amount),
                v.cost ? rs(v.cost) : '—',
                v.cost ? `${pct(v.cost, net(v.amount))}%` : '—',
                rs(v.profit),
              ])}
            />
            {!dishes.length && <span style={{ color: MUT }}>No dishes sold in these dates</span>}
          </Panel>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(400px, 100%), 1fr))', gap: 16 }}>
            <Panel icon="booking" title="Day by day">
              <Table
                minWidth={360}
                maxHeight={470}
                cols={[['Day', '34%'], ['Orders', '22%'], ['Sales', '22%'], ['Profit', '22%']]}
                rows={dayRows.map(([d, v]) => [short(d).join(' '), v.orders, rs(v.amount), rs(net(v.amount) - v.cost)])}
                foot={['Total', inRange.length, rs(S.sales), rs(S.profit)]}
              />
            </Panel>
            <Panel icon="table" title="Table-wise sales">
              {S.tables.length ? <Share rows={S.tables.map(([t, v]) => [t === '—' ? 'Takeaway and other' : `Table ${t}`, v.amount])} /> : <span style={{ color: MUT }}>No orders in these dates</span>}
            </Panel>
          </div>

          {!one && heatMax > 0 && (
            <Panel icon="time" title="Busy hours">
              <span style={{ color: MUT, fontSize: 16, marginTop: -6 }}>Orders on each weekday, added up over these dates. Darker means busier.</span>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ borderCollapse: 'separate', borderSpacing: 4, width: '100%', minWidth: 60 + hourCols.length * 48, tableLayout: 'fixed', fontSize: 16, ...num }}>
                  <thead><tr><td style={{ width: 48 }} />{hourCols.map((h) => <th key={h} scope="col" style={{ fontWeight: 500, color: MUT }}>{h12(h)} {ap(h)}</th>)}</tr></thead>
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

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(400px, 100%), 1fr))', gap: 16 }}>
            <Panel icon="menu" title="Sales by food type">
              {inRange.length ? <Share rows={rank(types)} /> : <span style={{ color: MUT }}>No dishes sold in these dates</span>}
            </Panel>
            <Panel icon="problem" title="Not ordered in these dates">
              <span style={{ color: MUT, fontSize: 16, marginTop: -6 }}>{unsold.length ? `${unsold.length} of ${menu.filter((m) => m.isAvailable).length} dishes on the menu` : 'Every dish on the menu was ordered'}</span>
              {unsold.length > 0 && <Table maxHeight={420} cols={[['Dish', '70%'], ['Price', '30%']]} rows={unsold.map((m) => [<span key="n" style={{ whiteSpace: 'normal' }}>{m.name}</span>, rs(m.price)])} />}
            </Panel>
            {Object.keys(areas).length > 1 && <Panel icon="location" title="Sales by area"><Share rows={rank(areas)} /></Panel>}
            <Panel icon="close" title="Cancelled orders">
              {lost.length ? (
                <Table maxHeight={420} cols={[['When', '50%'], ['Table', '20%'], ['Amount', '30%']]} rows={lost.map((o) => [when(o), o.table?.tableNumber ?? '—', rs(o.totalAmount)])} foot={[`Total, ${lost.length}`, '', rs(lost.reduce((t, o) => t + o.totalAmount, 0))]} />
              ) : <span style={{ color: MUT }}>No cancelled orders in these dates</span>}
            </Panel>
            <Panel icon="discount" title="Discounts given">
              {offs.length ? (
                <Table maxHeight={420} cols={[['Bill', '42%'], ['Given by', '33%'], ['Off', '25%']]} rows={offs.map((o) => [<span key="b">{o.billNo ? `No. ${o.billNo}` : 'No number'}<span style={{ display: 'block', color: MUT, fontSize: 16, fontWeight: 500 }}>{when(o)}</span></span>, <span key="w" style={{ whiteSpace: 'normal' }}>{o.settledByName || 'Not recorded'}</span>, rs(o.discount)])} foot={[`Total, ${offs.length}`, '', rs(S.discounts)]} />
              ) : <span style={{ color: MUT }}>No discounts in these dates</span>}
            </Panel>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(400px, 100%), 1fr))', gap: 16 }}>
            <Panel icon="people" title="Sales by waiter">
              {takers.length ? (
                <>
                  <Hint>Who took each order. Orders from before this report show as Not recorded.</Hint>
                  <Table maxHeight={420} cols={[['Taken by', '50%'], ['Orders', '20%'], ['Sales', '30%']]} rows={takers.map((r) => [<span key="n" style={{ whiteSpace: 'normal' }}>{r.name}</span>, r.o, rs(r.s)])} foot={['Total', inRange.length, rs(S.sales)]} />
                </>
              ) : <span style={{ color: MUT }}>No orders in these dates</span>}
            </Panel>
            <Panel icon="kitchen" title="Kitchen time">
              {cooked.length ? (
                <>
                  <Hint>Usual time over {cooked.length} {cooked.length === 1 ? 'order' : 'orders'} the kitchen marked ready</Hint>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
                    {[['Order to ready', middle(cooked.map((o) => mins(o.createdAt, o.readyAt)))], ['Before cooking', middle(started.map((o) => mins(o.createdAt, o.cookingAt)))], ['Cooking', middle(started.map((o) => mins(o.cookingAt, o.readyAt)))]].map(([t, v]) => (
                      <div key={t} style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '12px 14px', borderRadius: 14, background: SOFT }}>
                        <span style={{ fontSize: 16, color: MUT, fontWeight: 500 }}>{t}</span>
                        <span style={{ ...num, fontWeight: 700, fontSize: 21 }}>{took(v)}</span>
                      </div>
                    ))}
                  </div>
                  <span style={{ fontWeight: 700 }}>Slowest orders</span>
                  <Table cols={[['Order', '60%'], ['Took', '40%']]} rows={slow.map((o) => [<span key="o" style={{ whiteSpace: 'normal' }}>Table {o.table?.tableNumber ?? '—'}<span style={{ display: 'block', color: MUT, fontSize: 16, fontWeight: 500 }}>{when(o)}</span></span>, took(mins(o.createdAt, o.readyAt))])} />
                </>
              ) : <span style={{ color: MUT }}>No times yet. They are saved when the kitchen marks an order as cooking and then ready.</span>}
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
              <span style={{ color: MUT, fontSize: 16, marginTop: -6 }}>
                {S.filing.invoices ? `${S.filing.invoices} paid bills (No. ${S.filing.first} to ${S.filing.last}), SAC 996331` : 'Paid bills, SAC 996331'}
              </span>
              <Table
                minWidth={260}
                cols={[['Part', '55%'], ['Amount', '45%']]}
                rows={[['Taxable value', rp(S.filing.taxable)], ['CGST 2.5%', rp(S.filing.halfTax)], ['SGST 2.5%', rp(S.filing.halfTax)]]}
                foot={['Total', rp(S.filing.value)]}
              />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
