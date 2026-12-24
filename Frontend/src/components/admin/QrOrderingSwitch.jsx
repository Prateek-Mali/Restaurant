import { useState } from 'react';
import tableService from '../../services/tableService';
import { useSwitch } from '../../hooks/useSwitch';
import { useIsNew } from '../../hooks/useLook';
import { Switch } from '../tmc/Staff';
import { OnOff } from './Classic';
import { IconBox, Panel, col, small } from '../tmc/Admin';

// Lets the admin or a waiter pause customer QR ordering. Staff can still take orders.
export function QrOrderingSwitch() {
  const sw = useSwitch(tableService.getQrOrdering, tableService.setQrOrdering, 'customer QR ordering');
  return (
    <SwitchCard
      {...sw}
      icon="qr-code"
      name="Customer QR ordering"
      text={sw.on ? 'Turn off when the kitchen is closed. Customers can still see the menu.' : 'Customers see the menu but must ask a waiter. Staff can still order.'}
    />
  );
}

// Admin only: customers check their mobile number with a code (OTP) before the first order.
export function PhoneCheckSwitch() {
  const [mode, setMode] = useState('');
  const keep = (r) => { setMode(r.mode); return r.on; };
  const sw = useSwitch(() => tableService.getPhoneCheck().then(keep), (on) => tableService.setPhoneCheck(on).then(keep), 'the mobile number check');
  const text = {
    off: 'SMS is not connected, so this cannot be used yet.',
    test: 'Test mode: no SMS is sent. Only the test number can order, so keep this off for real customers.',
    live: 'Customers get a code by SMS before their first order. Each SMS costs money.',
  }[mode];
  return <SwitchCard {...sw} icon="person" name="Mobile number check (OTP)" text={text} />;
}

function SwitchCard({ on, flip, busy, problem, icon, name, text }) {
  const isNew = useIsNew();
  if (on === null) return problem;

  if (isNew)
    return (
      <Panel style={{ padding: '14px 18px' }}>
        {problem}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <IconBox icon={icon} />
          <div style={{ ...col, flex: 1 }}>
            <span style={{ fontWeight: 700 }}>{name} is {on ? 'on' : 'off'}</span>
            <span style={small}>{text}</span>
          </div>
          <Switch on={on} onClick={flip} disabled={busy} label={name} />
        </div>
      </Panel>
    );

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, background: '#fff', border: '1px solid var(--border, #E5E7EB)', borderRadius: 14, padding: '14px 18px', marginBottom: 20 }}>
      {problem}
      <div>
        <div style={{ fontWeight: 600, fontSize: 'var(--fs-14, 14px)', color: 'var(--text, #1F2937)' }}>{name}: {on ? 'ON' : 'OFF'}</div>
        <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', color: 'var(--muted, #6B7280)', marginTop: 2 }}>{text}</div>
      </div>
      <OnOff on={on} onClick={flip} disabled={busy} size={44} />
    </div>
  );
}
