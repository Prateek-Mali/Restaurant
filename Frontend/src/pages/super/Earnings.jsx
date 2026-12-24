import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import superService from '../../services/superService';
import { C, Card, PageTitle, rupees } from './ui';
import { Problem } from '../../components/Problem';
import { apiMessage } from '../../utils/apiMessage';
import { ReportCharts } from '../../components/admin/ReportCharts';
import { WaveChart, ChartStyle, useChartStyle } from '../../components/admin/WaveChart';

// Earnings of every restaurant: filters on top, the key numbers, one line per restaurant, then a table.
// Line colours: fixed order, one per restaurant (by when it joined), so a colour never jumps.
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const OTHER = '#8c8c8c';
const day = (d) => d.toLocaleDateString('en-CA'); // local YYYY-MM-DD
const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return day(d); };
const PRESETS = [
  ['Last 7 days', () => [ago(6), ago(0)]],
  ['Last 30 days', () => [ago(29), ago(0)]],
  ['This month', () => { const d = new Date(); return [day(new Date(d.getFullYear(), d.getMonth(), 1)), ago(0)]; }],
  ['Last month', () => { const d = new Date(); return [day(new Date(d.getFullYear(), d.getMonth() - 1, 1)), day(new Date(d.getFullYear(), d.getMonth(), 0))]; }],
  ['Last 12 months', () => { const d = new Date(); return [day(new Date(d.getFullYear() - 1, d.getMonth(), d.getDate() + 1)), ago(0)]; }],
];
const short = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `₹${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k` : `₹${Math.round(n)}`);
const dayLabel = (d, withYear) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
const input = { padding: '9px 10px', border: `1px solid ${C.line}`, borderRadius: 10, fontSize: 'var(--fs-14, 14px)', background: '#fff', fontFamily: 'inherit', color: C.ink };
const chip = (on) => ({ ...input, display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, cursor: 'pointer', fontWeight: 600, background: on ? C.ink : '#fff', color: on ? '#fff' : C.ink, border: on ? `1px solid ${C.ink}` : input.border });

// mine: an owner's own outlets instead (admin's My outlets page): { load, current, onOpen }.
export function Earnings({ mine }) {
  const word = mine ? 'outlet' : 'restaurant';
  const [chart, setChart] = useChartStyle();
  const [[from, to], setRange] = useState(PRESETS[1][1]());
  const [picked, setPicked] = useState([]); // ids tapped to compare; none = all restaurants
  const [show, setShow] = useState('earned'); // the big graph: 'earned' or 'profit'
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  function load() {
    setError('');
    (mine?.load || superService.getEarnings)(from, to)
      .then(setData)
      .catch((err) => {
        setData(null); // never show the old dates' money under the new dates
        setError(apiMessage(err, 'Could not load the earnings. Check the internet and try again.'));
      });
  }
  useEffect(load, [from, to]);

  const all = data?.restaurants || [];
  const colour = Object.fromEntries(all.map((r, i) => [r.id, SERIES[i % SERIES.length]]));
  const some = all.filter((r) => picked.includes(r.id));
  const shown = some.length ? some : all;
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const sum = (k) => shown.reduce((t, r) => t + r[k], 0);
  const sales = sum('sales');
  const prev = sum('prevSales');
  const net = (r) => r.profit - r.expenses; // what is really left
  const expenses = sum('expenses');
  const profit = sum('profit') - expenses;
  const rawCost = sum('rawCost');
  const change = sales - prev;
  const pct = prev ? Math.round((change / prev) * 100) : null;
  const preset = PRESETS.find(([, f]) => { const [a, b] = f(); return a === from && b === to; })?.[0];
  const period = preset ? preset.toLowerCase() : `${dayLabel(from)} – ${dayLabel(to)}`;

  const perDayOf = (r) => (show === 'profit' ? r.byDay.map((v, i) => v / 1.05 - r.costByDay[i]) : r.byDay);
  const total = show === 'profit' ? sum('profit') : sales;
  const what = show === 'profit' ? 'profit before expenses' : 'earned';
  // Lines: each restaurant in its own colour; past 8, the rest add up into "Other restaurants".
  const lines = shown.slice(0, 8).map((r) => ({ id: r.id, name: r.name, colour: colour[r.id], values: perDayOf(r) }));
  if (shown.length > 8) {
    const rest = shown.slice(8).map(perDayOf);
    lines.push({ id: 'other', name: `Other ${word}s (${rest.length})`, colour: OTHER, values: data.days.map((_, i) => rest.reduce((t, r) => t + r[i], 0)) });
  }

  // Sales and food cost per day for the graphs; more than 31 days add up per month.
  const byMonth = data?.days.length > 31;
  const perDay = {};
  data?.days.forEach((d, i) => {
    const t = (perDay[byMonth ? `${d.slice(0, 7)}-01` : d] ??= { amount: 0, cost: 0 });
    shown.forEach((r) => { t.amount += r.byDay[i]; t.cost += r.costByDay[i]; });
  });

  return (
    <div>
      <PageTitle title={mine ? 'My outlets' : 'Earnings'} subtitle={`Money made by every ${word}. Earned = what customers paid (GST included, after discounts); cancelled orders are left out.`} />

      {/* Filters sit above everything they change. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 18 }}>
        {PRESETS.map(([label, f]) => {
          const on = preset === label;
          return (
            <button key={label} onClick={() => setRange(f())} style={{ ...input, cursor: 'pointer', fontWeight: 600, background: on ? C.ink : '#fff', color: on ? '#fff' : C.ink, border: on ? `1px solid ${C.ink}` : input.border }}>
              {label}
            </button>
          );
        })}
        <input type="date" aria-label="From" value={from} max={to} onChange={(e) => e.target.value && setRange([e.target.value, to])} style={input} />
        <span style={{ color: C.muted, fontSize: 'var(--fs-13, 13px)' }}>to</span>
        <input type="date" aria-label="To" value={to} min={from} max={ago(0)} onChange={(e) => e.target.value && setRange([from, e.target.value])} style={input} />
      </div>

      {/* Tap one name to see only that one; tap more to lay them over each other. */}
      {all.length > 1 && (
        <div role="group" aria-label={`Choose ${word}s`} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 18, maxHeight: 200, overflowY: 'auto' }}>
          <button type="button" aria-pressed={!some.length} onClick={() => setPicked([])} style={chip(!some.length)}>All {word}s ({all.length})</button>
          {all.map((r) => {
            const on = picked.includes(r.id);
            return (
              <button key={r.id} type="button" aria-pressed={on} onClick={() => toggle(r.id)} style={chip(on)}>
                <span style={{ width: 11, height: 11, borderRadius: 3, background: colour[r.id], flexShrink: 0 }} />
                {r.name}
              </button>
            );
          })}
          <span style={{ fontSize: 'var(--fs-13, 13px)', color: C.muted }}>Tap one to see it alone, or more to compare them.</span>
        </div>
      )}

      {error && <Problem onRetry={load}>{error}</Problem>}
      {!data && !error && <div style={{ color: C.muted, fontSize: 'var(--fs-14, 14px)' }}>Loading earnings…</div>}

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14, marginBottom: 16 }}>
            <Card style={{ gridColumn: 'span 2', minWidth: 0 }}>
              <div style={{ fontSize: 'var(--fs-13, 13px)', color: C.muted }}>Total earned · {period}</div>
              <div style={{ fontSize: 40, fontWeight: 800, color: C.ink, lineHeight: 1.1, margin: '6px 0' }}>{rupees(sales)}</div>
              <Change change={change} pct={pct} prevFrom={data.prevFrom} />
            </Card>
            <Stat label="Profit" value={rupees(profit)} note={sales || expenses ? `After raw material ${rupees(rawCost)} and expenses ${rupees(expenses)}` : 'No sales'} warn={profit < 0} />
            <Stat label="Orders" value={sum('orders').toLocaleString('en-IN')} note={sum('orders') ? `Average ${rupees(sales / sum('orders'))} per order` : 'No orders'} />
            <Stat label="Stock in hand now" value={rupees(sum('stockValue'))} note={`Bought ${rupees(sum('bought'))} · wasted ${rupees(sum('wasted'))} in this period`} />
          </div>

          <Card style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
              <div style={{ fontSize: 17, fontWeight: 700, color: C.ink }}>{some.length === 1 ? `${some[0].name}: ` : ''}{sales ? `${rupees(total)} ${what}, ${period}` : `No earnings, ${period}`}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <ChartStyle value={show} options={[['earned', 'Earned'], ['profit', 'Profit']]} onChange={setShow} />
              <ChartStyle value={chart} options={[['wave', 'Wave'], ['plain', 'Lines']]} onChange={setChart} />
              </div>
            </div>
            <div style={{ fontSize: 'var(--fs-13, 13px)', color: C.muted, margin: '2px 0 12px' }}>{show === 'profit' ? 'Profit before expenses, per day' : 'Earned per day'}{lines.length > 1 ? `, one ${chart === 'wave' ? 'wave' : 'line'} per ${word}, laid over each other` : ''}. Point at a day to see the amounts.</div>
            {lines.length > 1 && chart !== 'wave' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', marginBottom: 10 }}>
                {lines.map((l) => (
                  <span key={l.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 'var(--fs-13, 13px)', color: C.ink }}>
                    <span style={{ width: 14, height: 3, borderRadius: 2, background: l.colour }} />
                    {l.name}
                  </span>
                ))}
              </div>
            )}
            {chart === 'wave' ? (
              <WaveChart labels={data.days.map((d) => dayLabel(d))} series={lines.map((l) => ({ name: l.name, colour: l.colour, values: l.values }))} format={rupees} height={280} clear />
            ) : (
              <LineChart days={data.days} lines={lines} />
            )}
          </Card>

          <ReportCharts
            sales={sales}
            gst={sales - sales / 1.05}
            rawCost={rawCost}
            expenses={expenses}
            profit={profit}
            days={Object.entries(perDay)}
            byMonth={byMonth}
            dishes={shown.length > 1 ? shown.map((r) => [r.name, { profit: net(r) }]) : []}
            best={[`Top ${word}s by profit`, 'What is left after GST, raw material and expenses']}
          />

          <Card style={{ padding: 0, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--fs-14, 14px)', minWidth: 760 }}>
              <thead>
                <tr style={{ background: C.bg, textAlign: 'right', color: C.muted, fontSize: 'var(--fs-12-5, 12.5px)' }}>
                  {[mine ? 'Outlet' : 'Restaurant', 'Earned', 'Change vs before', 'Profit', 'Orders', 'Stock in hand', 'Bought', 'Wasted'].map((h, i) => (
                    <th key={h} style={{ padding: '11px 14px', fontWeight: 600, textAlign: i ? 'right' : 'left' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...shown].sort((a, b) => b.sales - a.sales).map((r) => {
                  const ch = r.sales - r.prevSales;
                  const cell = { padding: '11px 14px', textAlign: 'right', borderTop: `1px solid ${C.line}`, whiteSpace: 'nowrap' };
                  return (
                    <tr key={r.id}>
                      <td style={{ ...cell, textAlign: 'left' }}>
                        <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: colour[r.id], marginRight: 8 }} />
                        {mine ? <b style={{ fontWeight: 600 }}>{r.name}</b> : <Link to={`/super/restaurants/${r.id}`} style={{ color: C.ink, fontWeight: 600, textDecoration: 'none' }}>{r.name}</Link>}
                        {!mine && r.status === 'suspended' && <span style={{ fontSize: 'var(--fs-12, 12px)', color: C.muted }}> · suspended</span>}
                        {mine && (r.id === mine.current || r.closed ? (
                          <span style={{ color: C.muted }}> · {r.closed ? 'closed, contact support' : 'open now'}</span>
                        ) : (
                          <button type="button" aria-label={`Open ${r.name}`} onClick={() => mine.onOpen(r)} style={{ ...input, marginLeft: 10, minHeight: 44, cursor: 'pointer', fontWeight: 600 }}>Open</button>
                        ))}
                      </td>
                      <td style={{ ...cell, fontWeight: 700 }}>{rupees(r.sales)}</td>
                      <td style={{ ...cell, color: ch < 0 ? C.accentInk : ch > 0 ? C.good : C.muted }}>
                        {ch === 0 ? '—' : `${ch > 0 ? '▲' : '▼'} ${rupees(Math.abs(ch))}${r.prevSales ? ` (${Math.round((Math.abs(ch) / r.prevSales) * 100)}%)` : ''}`}
                      </td>
                      <td style={{ ...cell, color: net(r) < 0 ? C.accentInk : C.ink }}>{rupees(net(r))}</td>
                      <td style={cell}>{r.orders}</td>
                      <td style={cell}>{rupees(r.stockValue)}</td>
                      <td style={cell}>{rupees(r.bought)}</td>
                      <td style={cell}>{rupees(r.wasted)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: C.muted, marginTop: 10 }}>
            "Before" is the same number of days just before the dates you picked. Profit = earned without 5% GST, minus raw material from each dish's recipe, minus the expenses typed in by the restaurant. Stock in hand = today's stock × cost.
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, note, warn }) {
  return (
    <Card style={{ minWidth: 0 }}>
      <div style={{ fontSize: 'var(--fs-13, 13px)', color: C.muted }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color: warn ? C.accentInk : C.ink, margin: '6px 0 4px' }}>{value}</div>
      <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: C.muted }}>{note}</div>
    </Card>
  );
}

function Change({ change, pct, prevFrom }) {
  if (!change) return <div style={{ fontSize: 'var(--fs-14, 14px)', color: C.muted }}>Same as the period before</div>;
  const up = change > 0;
  return (
    <div style={{ fontSize: 'var(--fs-14, 14px)', fontWeight: 600, color: up ? C.good : C.accentInk }}>
      {up ? '▲' : '▼'} {rupees(Math.abs(change))} {up ? 'more' : 'less'} than before{pct !== null ? ` (${up ? '+' : '−'}${Math.abs(pct)}%)` : ''}
      <span style={{ fontWeight: 400, color: C.muted }}> · from {dayLabel(prevFrom)}</span>
    </div>
  );
}

// Line chart drawn in SVG at the card's width. A crosshair snaps to the nearest day and
// one tooltip lists every line's amount for that day.
function LineChart({ days, lines }) {
  const box = useRef(null);
  const [w, setW] = useState(600);
  const [hover, setHover] = useState(null);
  useLayoutEffect(() => {
    const el = box.current;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = 280;
  const pad = { l: 52, r: 12, t: 10, b: 28 };
  const max = Math.max(1, ...lines.flatMap((l) => l.values));
  // Top of the scale: 4 even steps of 1, 2, 2.5 or 5 × a power of ten.
  const p10 = 10 ** Math.floor(Math.log10(max / 4));
  const nice = 4 * [1, 2, 2.5, 5, 10].map((m) => m * p10).find((s) => s * 4 >= max);
  const x = (i) => pad.l + (days.length === 1 ? (w - pad.l - pad.r) / 2 : (i * (w - pad.l - pad.r)) / (days.length - 1));
  const y = (v) => pad.t + (1 - Math.max(0, v) / nice) * (H - pad.t - pad.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * nice);
  const every = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor((w - pad.l) / 70))));
  const withYear = days[0]?.slice(0, 4) !== days[days.length - 1]?.slice(0, 4);

  function move(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const i = days.length === 1 ? 0 : Math.round(((e.clientX - r.left - pad.l) / (w - pad.l - pad.r)) * (days.length - 1));
    setHover(Math.min(days.length - 1, Math.max(0, i)));
  }

  return (
    <div ref={box} style={{ position: 'relative' }}>
      <svg width={w} height={H} role="img" aria-label="Money per day" onPointerMove={move} onPointerLeave={() => setHover(null)} style={{ display: 'block', touchAction: 'pan-y' }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={t ? '#e7e7e7' : '#c2c2c2'} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11.5" fill="#6B7280">{short(t)}</text>
          </g>
        ))}
        {days.map((d, i) => (i % every === 0 || i === days.length - 1) && (i === days.length - 1 || days.length - 1 - i >= every / 2) && (
          <text key={d} x={x(i)} y={H - 8} textAnchor={i === days.length - 1 && days.length > 1 ? 'end' : i === 0 && days.length > 1 ? 'start' : 'middle'} fontSize="11.5" fill="#6B7280">{dayLabel(d, withYear && i === 0)}</text>
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="#9CA3AF" strokeDasharray="3 3" />}
        {lines.map((l) => (
          <g key={l.id}>
            <polyline fill="none" stroke={l.colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={l.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
            {(days.length === 1 || hover !== null) && <circle cx={x(hover ?? 0)} cy={y(l.values[hover ?? 0])} r="4.5" fill={l.colour} stroke="#fff" strokeWidth="2" />}
          </g>
        ))}
      </svg>
      {hover !== null && (
        <div style={{ position: 'absolute', top: 8, left: Math.min(Math.max(x(hover) + 12, 0), w - 220), width: 208, background: '#fff', border: `1px solid ${C.line}`, borderRadius: 10, boxShadow: '0 6px 18px rgba(0,0,0,0.12)', padding: '9px 11px', fontSize: 'var(--fs-13, 13px)', pointerEvents: 'none' }}>
          <div style={{ fontWeight: 700, marginBottom: 4, color: C.ink }}>{dayLabel(days[hover], true)}</div>
          {[...lines].sort((a, b) => b.values[hover] - a.values[hover]).map((l) => (
            <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 6, color: C.ink }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: l.colour, flexShrink: 0 }} />
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name}</span>
              <b>{rupees(l.values[hover])}</b>
            </div>
          ))}
          {lines.length > 1 && (
            <div style={{ display: 'flex', borderTop: `1px solid ${C.line}`, marginTop: 4, paddingTop: 4, color: C.ink }}>
              <span style={{ flex: 1 }}>All</span>
              <b>{rupees(lines.reduce((t, l) => t + l.values[hover], 0))}</b>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
