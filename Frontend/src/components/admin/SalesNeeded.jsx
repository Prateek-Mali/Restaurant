import { useEffect, useState } from 'react';
import reportService from '../../services/reportService';
import { notAdded } from '../../hooks/useExpenses';
import { formatCurrency } from '../../utils/formatCurrency';

// "Sales needed today to avoid a loss". again: a new value loads it again.
export function SalesNeeded({ again, style }) {
  const [need, setNeed] = useState(null);
  useEffect(() => {
    let on = true;
    reportService.getSalesNeeded().then((n) => on && setNeed(n)).catch(() => on && setNeed({ amount: null, why: 'Could not load it. Check the internet.', missing: [] }));
    return () => { on = false; };
  }, [again]);
  if (!need) return null;
  return (
    <div style={{ lineHeight: 1.4, ...style }}>
      <div>Sales needed today to avoid a loss</div>
      {need.amount === null ? <div style={{ fontWeight: 600 }}>{need.why}</div> : (
        <>
          <div style={{ fontWeight: 800, fontSize: 24 }}>{formatCurrency(need.amount)}</div>
          <div>{need.missing.length ? `The real number is higher: ${need.missing.map(notAdded).join(', ')}.` : 'For salary, monthly costs, GST and raw material.'}</div>
        </>
      )}
    </div>
  );
}
