import { useState } from 'react';
import { formatCurrency } from '../../utils/formatCurrency';

// Cash only, optional and never saved: how much to give back.
export function CashChange({ due }) {
  const [gave, setGave] = useState('');
  const back = Math.round((Number(gave) - due) * 100) / 100;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600 }}>
        Customer gave ₹
        <input type="number" min="0" step="any" inputMode="decimal" placeholder="optional" value={gave} onChange={(e) => setGave(e.target.value)} style={{ width: 120, boxSizing: 'border-box', height: 46, padding: '0 10px', fontSize: 17 }} />
      </label>
      <b role="status" style={{ fontSize: 19, color: back < 0 ? '#A3341F' : '#1E6B41' }}>{!(Number(gave) > 0) ? '' : back < 0 ? `${formatCurrency(-back)} short` : back ? `Give back ${formatCurrency(back)}` : 'Exact amount'}</b>
    </div>
  );
}
