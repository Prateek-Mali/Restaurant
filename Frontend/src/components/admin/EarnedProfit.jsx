import { INK_WAVE, WaveChart } from './WaveChart';
import { useInk } from '../../hooks/useLook';
import { formatCurrency } from '../../utils/formatCurrency';

// Money earned and profit as two waves on one scale. Profit here is before expenses (rent, salary).
const BLUE = ['#2F95DC', '#A9DAF5'];
const INK = [INK_WAVE, '#D98A00']; // two colours that also a colour-blind person can tell apart
export function EarnedProfit({ labels, earned, profit, note, height = 320 }) {
  const c = useInk() ? INK : BLUE;
  return (
  <WaveChart
    grid
    title="Earned and profit"
    labels={labels}
    series={[{ name: 'Earned', colour: c[0], values: earned }, { name: 'Profit', colour: c[1], values: profit }]}
    format={formatCurrency}
    note={note}
    height={height}
  />
  );
}

// Rows of the earnings answer added up per day, or per month when there are more than 31 days.
export function moneyPerDay(days, rows) {
  const byMonth = days.length > 31;
  const t = {};
  days.forEach((d, i) => {
    const x = (t[byMonth ? `${d.slice(0, 7)}-01` : d] ??= { amount: 0, cost: 0, gst: 0 });
    rows.forEach((r) => { x.amount += r.byDay[i]; x.cost += r.costByDay[i]; x.gst += r.gstByDay?.[i] || 0; });
  });
  return { days: Object.entries(t), byMonth };
}

// days: [['YYYY-MM-DD', { amount, cost, gst }]] → what EarnedProfit draws.
export const wavesOf = (days, byMonth) => ({
  labels: days.map(([d]) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', byMonth ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' })),
  earned: days.map(([, v]) => v.amount),
  profit: days.map(([, v]) => v.amount - v.gst - v.cost),
});
