import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useSwitch } from '../../hooks/useSwitch';
import reportService from '../../services/reportService';
import { Panel } from '../tmc/Admin';
import { StaffButton, Switch } from '../tmc/Staff';

// The switch of the Sunday email with last week's profit or loss, and a button to get it now.
export function WeeklyEmail() {
  const { user } = useAuth();
  const power = useSwitch(reportService.getWeekly, reportService.setWeekly, 'the weekly report');
  const [said, setSaid] = useState('');
  async function sendNow() {
    setSaid('Sending…');
    const r = await reportService.sendWeekly().catch(() => null);
    setSaid(!r ? 'Could not send. Check the internet and try again.' : r.sent ? `Sent to ${user.email}. Look in Spam too.` : `Not sent. ${r.reason}`);
  }
  return (
    <Panel icon="email" title="Weekly report by email" right={power.on !== null && <Switch on={power.on} label="Weekly report by email" disabled={power.busy} onClick={power.flip} />}>
      <span>{power.on ? 'On. Every Sunday morning the admins of this restaurant get last week’s profit or loss, with an Excel file.' : 'Off. Turn it on to get last week’s profit or loss every Sunday morning, with an Excel file.'}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <StaffButton kind="second" icon="email" disabled={said === 'Sending…'} onClick={sendNow}>Email me last week now</StaffButton>
        <span role="status">{said}</span>
      </div>
      {power.problem}
    </Panel>
  );
}
