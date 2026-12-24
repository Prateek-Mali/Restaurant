import { useEffect, useState } from 'react';
import customerService from '../../services/customerService';
import { formatCurrency } from '../../utils/formatCurrency';

const box = { font: 'inherit', width: 150, height: 44, boxSizing: 'border-box', padding: '0 10px', borderRadius: 10, border: '1px solid var(--border-strong, #C9C4B8)', background: '#FFFFFF', color: 'inherit' };
export const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
export const isPhone = (v) => /^[6-9]\d{9}$/.test(v);

// The customer's number for the bill, optional. Shows which visit this is, and the reward when it is due.
export function CustomerPhone({ value, onChange, used, onReward }) {
  const [found, setFound] = useState(null); // { phone, visit, reward } or { phone, failed }
  useEffect(() => {
    if (!isPhone(value)) return undefined;
    let current = true;
    customerService.visits(value).then((d) => current && setFound({ phone: value, ...d }), () => current && setFound({ phone: value, failed: true }));
    return () => { current = false; };
  }, [value]);
  const it = found?.phone === value ? found : null;
  return (
    <div>
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        Mobile (optional)
        <input type="tel" inputMode="numeric" autoComplete="off" maxLength={10} placeholder="10 digits" value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} style={box} />
      </label>
      <div role="status">
        {it && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 6 }}>
            <span>{it.failed ? "Can't check visits now. The number is still saved." : it.reward ? <b>{nth(it.visit)} visit: {formatCurrency(it.reward)} off</b> : it.visit === 1 && !it.paidToday ? 'First visit' : `${nth(it.visit)} visit`}</span>
            {it.reward > 0 && <button type="button" disabled={used} onClick={() => onReward(it.reward)} style={{ font: 'inherit', fontWeight: 700, minHeight: 44, padding: '0 14px', borderRadius: 10, border: 0, background: used ? 'var(--soft, #F0EEE9)' : '#1E6B41', color: used ? 'inherit' : '#FFFFFF', cursor: used ? 'default' : 'pointer' }}>{used ? 'Added' : 'Use reward'}</button>}
          </div>
        )}
      </div>
    </div>
  );
}
