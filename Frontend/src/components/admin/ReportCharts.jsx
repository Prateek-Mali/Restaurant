import { formatCurrency } from '../../utils/formatCurrency';
import { WaveChart, ChartStyle, useChartStyle, WAVE } from './WaveChart';

// Simple charts for Reports, drawn with plain divs (no chart library).
const card = { background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 16, padding: 20 };
const title = { fontWeight: 600, fontSize: 'var(--fs-15, 15px)', color: 'var(--text, #1F2937)', marginBottom: 4 };
const sub = { fontSize: 'var(--fs-12-5, 12.5px)', color: 'var(--muted, #6B7280)', marginBottom: 14 };
const COST = 'var(--amber, #B45309)';
const GST = 'var(--blue, #2563EB)';
const PROFIT = 'var(--green, #15803D)';
const SPENT = '#8B5CF6';
const LOSS = 'var(--accent-dark, #B91C1C)';
const share = (part, whole) => (whole > 0 ? Math.max(0, (part / whole) * 100) : 0);

function Dot({ color, label, value }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--fs-13-5, 13.5px)', color: 'var(--text, #1F2937)' }}>
      <span style={{ width: 10, height: 10, borderRadius: 3, background: color, flexShrink: 0 }} />
      <span style={{ flex: 1 }}>{label}</span>
      <b style={{ fontWeight: 600 }}>{value}</b>
    </div>
  );
}

// days: [['YYYY-MM-DD', { amount, cost }]], dishes: [[name, { amount, profit }]]
// Super admin's Earnings also gives: expenses (already taken off profit), byMonth (one day per month), best (what the last card lists).
export function ReportCharts({ sales, gst, rawCost, profit, days, dishes, expenses = 0, byMonth, best: bestText = ['Top 5 dishes by profit', 'Profit = sales without GST − raw material'] }) {
  const [style, setStyle] = useChartStyle();
  if (!sales) return null;
  const parts = [
    { label: 'Raw material', value: rawCost, color: COST },
    ...(expenses ? [{ label: 'Expenses (rent, salary…)', value: expenses, color: SPENT }] : []),
    { label: 'GST (goes to government)', value: gst, color: GST },
    { label: profit >= 0 ? 'Your profit' : 'Loss', value: Math.abs(profit), color: profit >= 0 ? PROFIT : LOSS },
  ];
  const daily = [...days].sort((a, b) => a[0].localeCompare(b[0])).slice(-31);
  const top = Math.max(...daily.map(([, v]) => v.amount), 1);
  const best = [...dishes].sort((a, b) => b[1].profit - a[1].profit).slice(0, 5);
  const bestTop = Math.max(...best.map(([, v]) => Math.abs(v.profit)), 1);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16, marginBottom: 20 }}>
      <div style={card}>
        <div style={title}>Where every ₹100 of sales goes</div>
        <div style={sub}>Out of {formatCurrency(sales)} sales</div>
        <div style={{ display: 'flex', height: 26, borderRadius: 8, overflow: 'hidden', background: 'var(--soft, #F3F4F6)', marginBottom: 14 }}>
          {parts.map((p) => (
            <div key={p.label} title={`${p.label}: ${formatCurrency(p.value)}`} style={{ width: `${share(p.value, sales)}%`, background: p.color }} />
          ))}
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          {parts.map((p) => (
            <Dot key={p.label} color={p.color} label={`${p.label} · ₹${Math.round(share(p.value, sales))} of ₹100`} value={formatCurrency(p.value)} />
          ))}
        </div>
        {rawCost === 0 && <div style={{ ...sub, marginTop: 12, marginBottom: 0 }}>Raw material is ₹0 because no recipe costs are set yet (Stock page).</div>}
      </div>

      <div style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
          <div style={title}>Sales and profit by {byMonth ? 'month' : 'day'}</div>
          <ChartStyle value={style} options={[['wave', 'Wave'], ['plain', 'Bars']]} onChange={setStyle} />
        </div>
        <div style={sub}>{style === 'wave' ? 'Light wave = sales · dark wave = profit · tap to see the amounts' : 'Full bar = sales · green part = profit'}{expenses ? ' · profit here is before expenses' : ''}</div>
        {style === 'wave' ? (
          <WaveChart
            labels={daily.map(([d]) => new Date(`${d}T00:00:00`).toLocaleDateString([], byMonth ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }))}
            series={[
              { name: 'Sales', colour: WAVE.main, values: daily.map(([, v]) => v.amount) },
              { name: 'Profit', colour: WAVE.dark, values: daily.map(([, v]) => v.amount / 1.05 - v.cost) },
            ]}
            format={formatCurrency}
          />
        ) : (<>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 150 }}>
          {daily.map(([d, v]) => {
            const p = v.amount / 1.05 - v.cost;
            return (
              <div key={d} title={`${d}: sales ${formatCurrency(v.amount)}, profit ${formatCurrency(p)}`} style={{ flex: 1, minWidth: 0, height: `${share(v.amount, top)}%`, minHeight: 2, background: 'var(--border-strong, #D1D5DB)', borderRadius: '5px 5px 0 0', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', overflow: 'hidden' }}>
                <div style={{ height: `${share(p, v.amount)}%`, background: PROFIT }} />
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
          {daily.map(([d]) => (
            <div key={d} style={{ flex: 1, minWidth: 0, textAlign: 'center', fontSize: 'var(--fs-11, 11px)', color: 'var(--muted, #6B7280)', overflow: 'hidden', whiteSpace: 'nowrap' }}>
              {byMonth ? new Date(`${d}T00:00:00`).toLocaleDateString([], { month: daily.length > 6 ? 'narrow' : 'short' }) : daily.length <= 10 ? new Date(`${d}T00:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' }) : Number(d.slice(8))}
            </div>
          ))}
        </div>
        </>)}
      </div>

      {best.length > 0 && <div style={card}>
        <div style={title}>{bestText[0]}</div>
        <div style={sub}>{bestText[1]}</div>
        <div style={{ display: 'grid', gap: 10 }}>
          {best.map(([name, v]) => (
            <div key={name}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-13-5, 13.5px)', color: 'var(--text, #1F2937)', marginBottom: 4 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                <b style={{ fontWeight: 600, color: v.profit >= 0 ? PROFIT : LOSS }}>{formatCurrency(v.profit)}</b>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: 'var(--soft, #F3F4F6)' }}>
                <div style={{ width: `${share(Math.abs(v.profit), bestTop)}%`, height: '100%', borderRadius: 4, background: v.profit >= 0 ? PROFIT : LOSS }} />
              </div>
            </div>
          ))}
        </div>
      </div>}
    </div>
  );
}
