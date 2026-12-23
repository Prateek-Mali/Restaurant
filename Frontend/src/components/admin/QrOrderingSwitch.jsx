import { useEffect, useState } from 'react';
import tableService from '../../services/tableService';
import { useIsNew } from '../../hooks/useLook';
import { Switch } from '../tmc/Staff';
import { OnOff } from './Classic';
import { IconBox, Panel, col, small } from '../tmc/Admin';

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

  if (isNew)
    return (
      <Panel style={{ padding: '14px 18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <IconBox icon="qr-code" />
          <div style={{ ...col, flex: 1 }}>
            <span style={{ fontWeight: 700 }}>Customer QR ordering is {on ? 'on' : 'off'}</span>
            <span style={small}>{on ? 'Turn off when the kitchen is closed. Customers can still see the menu.' : 'Customers see the menu but must ask a waiter. Staff can still order.'}</span>
          </div>
          <Switch on={on} onClick={flip} label="Customer QR ordering" />
        </div>
      </Panel>
    );

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, background: '#fff', border: '1px solid var(--border, #E5E7EB)', borderRadius: 14, padding: '14px 18px', marginBottom: 20 }}>
      <div>
        <div style={{ fontWeight: 600, fontSize: 'var(--fs-14, 14px)', color: 'var(--text, #1F2937)' }}>Customer QR ordering: {on ? 'ON' : 'PAUSED'}</div>
        <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: 'var(--muted, #6B7280)', marginTop: 2 }}>
          {on ? 'Customers can order from their phone.' : 'Customers see the menu but must ask a waiter. Staff can still order.'}
        </div>
      </div>
      <OnOff on={on} onClick={flip} size={44} />
    </div>
  );
}
