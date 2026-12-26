import { useEffect, useState } from 'react';
import reportService from '../services/reportService';

export const STAFF = 'Staff salary';

// Expenses between two days (YYYY-MM-DD). list is null while loading or when it did not load (failed).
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
  return {
    list,
    salary,
    failed,
    reload: () => setAgain((n) => n + 1),
    kinds: data?.kinds || [],
    total: Object.values(byKind).reduce((s, n) => s + n, 0),
    byKind: Object.entries(byKind).sort((a, b) => b[1] - a[1]), // biggest first
  };
}
