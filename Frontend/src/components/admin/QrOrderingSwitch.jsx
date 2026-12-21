import { useEffect, useState } from 'react';
import tableService from '../../services/tableService';

// Lets the admin or a waiter pause customer QR ordering. Staff can still take orders.
export function QrOrderingSwitch() {
  const [on, setOn] = useState(null);

  useEffect(() => {
    tableService.getQrOrdering().then(setOn).catch(() => {});
  }, []);

  if (on === null) return null;

  async function flip() {
    setOn(await tableService.setQrOrdering(!on));
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, background: '#fff', border: '1px solid #E7DCCC', borderRadius: 14, padding: '14px 18px', marginBottom: 20 }}>
      <div>
        <div style={{ fontWeight: 700, fontSize: 14, color: '#2B2420' }}>Customer QR ordering: {on ? 'ON' : 'PAUSED'}</div>
        <div style={{ fontSize: 12.5, color: '#8C8073', marginTop: 2 }}>
          {on ? 'Customers can order from their phone.' : 'Customers see the menu but must ask a waiter. Staff can still order.'}
        </div>
      </div>
      <div
        onClick={flip}
        role="switch"
        aria-checked={on}
        style={{ width: 44, height: 24, borderRadius: 999, background: on ? '#DE5B33' : '#E7DCCC', display: 'flex', alignItems: 'center', justifyContent: on ? 'flex-end' : 'flex-start', padding: 2, cursor: 'pointer', boxSizing: 'border-box', flexShrink: 0 }}
      >
        <div style={{ width: 20, height: 20, borderRadius: 999, background: '#fff' }} />
      </div>
    </div>
  );
}
