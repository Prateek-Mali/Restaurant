import { useEffect, useState } from 'react';
import reportService from '../services/reportService';

export const STAFF = 'Staff salary';
export const WASTED = 'Food wasted';
// A cost nobody told us, or sold dishes without a recipe: the real count, never "dish costs".
export const noRecipe = (n) => (n === 1 ? '1 dish has no recipe' : `${n} dishes have no recipe`);
export const notAdded = (m) => (m.endsWith('no recipe') ? m : `${m} not added`);
// The name of the profit number, the same as in the emails (profitName in backend/src/utils/costs.js), change both together.
export const profitName = (missing, loss) => `${loss ? 'Loss' : 'Profit'} ${missing.length ? `so far, ${notAdded(missing[0])}` : 'after expenses'}`;

// Everything taken off the profit between two days (YYYY-MM-DD), worked out by the server: expenses, salary, monthly costs, wasted food. list is null while loading or when it did not load (failed).
export function useExpenses(from, to) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let on = true;
    setFailed(false);
    reportService.getExpenses(from, to).then((d) => on && setData({ ...d, key: from + to })).catch(() => on && setFailed(true));
    return () => { on = false; };
  }, [from, to, again]);
  const list = !failed && data?.key === from + to ? data.expenses : null;
  const byKind = {};
  (list || []).forEach((e) => (byKind[e.kind] = (byKind[e.kind] || 0) + e.amount));
  const salary = (list && data.salary) || 0; // from the Staff page, spread over the days
  if (salary) byKind[STAFF] = salary;
  const fixed = (list && data.fixed) || {}; // rent, electricity and other monthly costs, spread over the days
  Object.entries(fixed).forEach(([k, n]) => (byKind[k] = (byKind[k] || 0) + n));
  const wasted = (list && data.wasted) || 0;
  if (wasted) byKind[WASTED] = wasted;
  return {
    list,
    salary,
    fixed,
    wasted,
    perDay: (list && data.perDay) || {}, // day → ₹, all of it together
    missing: (list && data.missing) || [], // costs nobody told us, like 'rent'
    monthly: data?.monthly || null, // { rent, electricity, other } ₹ a month, null = not told
    failed,
    reload: () => setAgain((n) => n + 1),
    kinds: data?.kinds || [],
    total: Object.values(byKind).reduce((s, n) => s + n, 0),
    byKind: Object.entries(byKind).sort((a, b) => b[1] - a[1]), // biggest first
  };
}
