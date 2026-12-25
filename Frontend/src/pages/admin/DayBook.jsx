import { useEffect, useRef, useState } from 'react';
import billService from '../../services/billService';
import { Problem } from '../../components/Problem';
import { useAction } from '../../hooks/useAction';
import { useNarrow } from '../../hooks/useNarrow';
import { formatCurrency } from '../../utils/formatCurrency';
import { printRecord } from '../../utils/printRecord';
import { saveFile } from '../../utils/saveFile';
import { Btn, C, Card } from '../super/ui';
import { PRESETS, daysAgo } from './Reports';

const quiet = { color: C.muted, fontSize: 'var(--fs-13, 13px)' };
const no = (n) => String(n).padStart(4, '0');
const dayName = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

// The Indian financial year, 1 April to 31 March. back: 1 = the one before.
function year(back) {
  const now = new Date();
  const y = now.getFullYear() - (now.getMonth() < 3 ? 1 : 0) - back;
  return [`Year ${y}-${String(y + 1).slice(2)} (April to March)`, () => [`${y}-04-01`, back ? `${y + 1}-03-31` : daysAgo(0)]];
}
const DATES = [...PRESETS, year(0), year(1)];

const cash = (gap) => (gap === undefined ? <span style={{ color: C.muted }}>Not counted</span> : Math.abs(gap) < 0.5 ? <span style={{ color: C.good }}>Correct</span> : <span style={{ color: gap < 0 ? C.accentInk : C.ink }}>{formatCurrency(Math.abs(gap))} {gap < 0 ? 'missing' : 'extra'}</span>);
const OTHER = 'Other or not recorded';
const ALL_COLUMNS = [
  ['Bills', (d) => d.bills],
  ['Guests', (d) => d.guests || (d.bills ? 'Not recorded' : 0)],
  ['Bill numbers', (d) => (d.first ? (d.first === d.last ? no(d.first) : `${no(d.first)} to ${no(d.last)}`) : '')],
  ...[['Sales', 'sales'], ['Discount', 'discount'], ['GST', 'gst'], ['Cash', 'cash'], ['UPI', 'upi'], ['Card', 'card'], [OTHER, 'other']].map(([name, k]) => [name, (d) => formatCurrency(d[k])]),
  ['Cancelled bills', (d) => d.cancelled],
  ['Expenses', (d) => formatCurrency(d.expenses)],
  ['Cash check', (d) => (d.total ? '' : cash(d.cashGap))],
];

// One line per day, warnings, and the bills as a file for the accountant.
export function DayBook({ input }) {
  const [picked, setPicked] = useState('This month'); // a name from DATES, or '' for own dates
  const [[from, to], setRange] = useState(() => DATES.find(([name]) => name === 'This month')[1]());
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const { run, busy, problem } = useAction();
  const narrow = useNarrow(900);
  const slides = useNarrow(1440); // the table is wider than the page
  const last = useRef(0); // only the newest answer counts

  function load() {
    const mine = (last.current += 1);
    setData(null);
    setFailed(false);
    billService.days(from, to).then((d) => mine === last.current && setData(d)).catch(() => mine === last.current && setFailed(true));
  }
  useEffect(load, [from, to]);

  function pickDate(i, value) {
    if (!value) return;
    const next = i ? [from > value ? value : from, value] : [value, to < value ? value : to];
    setPicked('');
    setRange(next);
  }
  const download = (rows) => run(async () => saveFile(await billService.csv(from, to, rows), `${rows}-${from}-to-${to}.csv`), 'Could not download the file.', 'file');

  const days = data?.days || [];
  const total = days.reduce((t, d) => { ['bills', 'guests', 'sales', 'discount', 'gst', 'cash', 'upi', 'card', 'other', 'cancelled', 'expenses'].forEach((k) => (t[k] = (t[k] || 0) + d[k])); return t; }, { total: true });
  const columns = ALL_COLUMNS.filter(([name]) => name !== OTHER || total.other > 0);
  const warn = data && [
    data.missingCount > 0 && `Bill ${data.missingCount === 1 ? 'number' : 'numbers'} missing: ${data.missing.map(no).join(', ')}${data.missingCount > data.missing.length ? ` and ${data.missingCount - data.missing.length} more` : ''}. Every number should have a bill, so check this.`,
    ...data.different.map((d) => `${dayName(d.day)}: bills say ${formatCurrency(d.bills)}, but paid orders say ${formatCurrency(d.sales)}. Check this day.`),
  ].filter(Boolean);

  return (
    <div>
      {problem}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, marginBottom: 14 }}>
        <select aria-label="Dates" value={picked} onChange={(e) => { setPicked(e.target.value); const found = DATES.find(([name]) => name === e.target.value); if (found) setRange(found[1]()); }} style={input}>
          {DATES.map(([name]) => <option key={name}>{name}</option>)}
          <option value="">Own dates</option>
        </select>
        <input type="date" aria-label="From" value={from} onChange={(e) => pickDate(0, e.target.value)} style={input} />
        <input type="date" aria-label="To" value={to} onChange={(e) => pickDate(1, e.target.value)} style={input} />
        <Btn kind="dark" disabled={busy('file')} onClick={() => download('bills')} style={{ minHeight: 44 }}>{busy('file') ? 'Downloading…' : 'Download bills'}</Btn>
        <Btn disabled={busy('file')} onClick={() => download('dishes')} style={{ minHeight: 44 }}>Download dishes</Btn>
        <Btn disabled={busy('record')} onClick={() => run(async () => printRecord(await billService.record(from, to)), 'Could not make the record.', 'record')} style={{ minHeight: 44 }}>{busy('record') ? 'Making…' : 'Print GST record'}</Btn>
      </div>
      <div style={{ ...quiet, marginBottom: 14 }}>The GST record is made from your saved bills, for your CA or a tax officer. In the print window you can also save it as a PDF.</div>

      {failed && <Problem onRetry={load}>Could not load the day book. Check the internet and try again.</Problem>}
      {!data && !failed && <Card><span style={quiet}>Loading…</span></Card>}
      {warn?.length > 0 && (
        <div role="alert" style={{ background: C.warnSoft, color: C.warnInk, borderRadius: 14, padding: '12px 16px', marginBottom: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>
          {warn.slice(0, 10).map((w) => <div key={w}>{w}</div>)}
          {warn.length > 10 && <div>And {warn.length - 10} more days.</div>}
        </div>
      )}
      {data?.old.orders > 0 && <div style={{ ...quiet, marginBottom: 14 }}>{data.old.orders} older {data.old.orders === 1 ? 'order' : 'orders'} ({formatCurrency(data.old.sales)}) in these dates {data.old.orders === 1 ? 'was' : 'were'} paid before the bill book started, so {data.old.orders === 1 ? 'it is' : 'they are'} not in these lines. Reports and the downloaded file have {data.old.orders === 1 ? 'it' : 'them'}.</div>}
      {data && !days.length && <Card><span style={quiet}>Nothing in these dates.</span></Card>}
      {days.length > 0 && slides && !narrow && <div style={{ ...quiet, marginBottom: 8 }}>Slide the table sideways to see expenses and the cash check.</div>}
      {days.length > 0 && (narrow ? (
        [{ ...total, day: 'All these days' }, ...days].map((d) => (
          <Card key={d.day} style={{ padding: '12px 16px', marginBottom: 8, color: C.ink }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontWeight: 700, marginBottom: 6 }}><span>{d.total ? d.day : dayName(d.day)}</span><span>{formatCurrency(d.sales)}</span></div>
            <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '1fr auto', gap: '3px 12px' }}>
              {columns.filter(([name]) => name !== 'Sales').map(([name, get]) => [name, get(d)]).filter(([, v]) => v !== '').map(([name, v]) => [<dt key={name} style={quiet}>{name}</dt>, <dd key={`${name}v`} style={{ margin: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{v}</dd>])}
            </dl>
          </Card>
        ))
      ) : (
        <Card style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', color: C.ink, fontVariantNumeric: 'tabular-nums', fontSize: 'var(--fs-13, 13px)' }}>
            <thead><tr>{['Day', ...columns.map(([name]) => name)].map((h, i) => <th key={h} scope="col" style={{ ...cell(i), color: C.muted, fontWeight: 600 }}>{h}</th>)}</tr></thead>
            <tbody>
              {days.map((d) => <tr key={d.day}><th scope="row" style={cell(0)}>{dayName(d.day)}</th>{columns.map(([name, get]) => <td key={name} style={cell(1)}>{get(d)}</td>)}</tr>)}
            </tbody>
            <tfoot><tr><th scope="row" style={{ ...cell(0), fontWeight: 700 }}>Total</th>{columns.map(([name, get]) => <td key={name} style={{ ...cell(1), fontWeight: 700 }}>{get(total)}</td>)}</tr></tfoot>
          </table>
        </Card>
      ))}
    </div>
  );
}

// The day stays in view when the table slides sideways.
const cell = (i) => ({ whiteSpace: i ? 'normal' : 'nowrap', padding: '11px 8px', textAlign: i ? 'right' : 'left', borderBottom: `1px solid ${C.line}`, fontWeight: i ? 400 : 600, ...(i ? {} : { position: 'sticky', left: 0, background: '#FFFFFF' }) });
