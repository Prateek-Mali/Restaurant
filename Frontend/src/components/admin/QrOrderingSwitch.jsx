import { useEffect, useState } from 'react';
import tableService from '../../services/tableService';
import { useIsNew } from '../../hooks/useLook';
import { Switch } from '../tmc/Staff';

// Lets the admin or a waiter pause customer QR ordering. Staff can still take orders.
export function QrOrderingSwitch() {
  const [on, setOn] = useState(null);
  const isNew = useIsNew();

  useEffect(() => {
    tableService.getQrOrdering().then(setOn).catch(() => {});
  }, []);

  if (on === null) return null;

  async function flip() {
    setOn(await tableService.setQrOrdering(!on));
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, background: '#fff', border: '1px solid var(--border, #E5E7EB)', borderRadius: isNew ? 18 : 14, padding: '14px 18px', marginBottom: 20 }}>
      <div>
        <div style={{ fontWeight: 600, fontSize: 'var(--fs-14, 14px)', color: 'var(--text, #1F2937)' }}>Customer QR ordering: {on ? 'ON' : 'PAUSED'}</div>
        <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: 'var(--muted, #6B7280)', marginTop: 2 }}>
          {on ? 'Customers can order from their phone.' : 'Customers see the menu but must ask a waiter. Staff can still order.'}
        </div>
      </div>
      {isNew ? <Switch on={on} onClick={flip} label="Customer QR ordering" /> : <div
        onClick={flip}
        role="switch"
        aria-checked={on}
        style={{ width: 44, height: 24, borderRadius: 999, background: on ? 'var(--green, #15803D)' : 'var(--border, #E5E7EB)', display: 'flex', alignItems: 'center', justifyContent: on ? 'flex-end' : 'flex-start', padding: 2, cursor: 'pointer', boxSizing: 'border-box', flexShrink: 0 }}
      >
        <div style={{ width: 20, height: 20, borderRadius: 999, background: '#fff' }} />
      </div>}
    </div>
  );
}
