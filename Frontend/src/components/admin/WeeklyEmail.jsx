import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSwitch } from '../../hooks/useSwitch';
import reportService from '../../services/reportService';
import { apiMessage } from '../../utils/apiMessage';
import { Panel } from '../tmc/Admin';
import { StaffButton, Switch } from '../tmc/Staff';

// The Sunday email with last week's profit or loss: the switch, and a button to send it now.
// It goes to the Owner email of My restaurant.
export function WeeklyEmail() {
  const [to, setTo] = useState('');
  const [said, setSaid] = useState('');
  const read = () => reportService.getWeekly().then((d) => { setTo(d.to); return d.on; });
  const power = useSwitch(read, reportService.setWeekly, 'the weekly report');

  async function sendNow() {
    setSaid('Sending…');
    try {
      const r = await reportService.sendWeekly();
      setSaid(r.sent ? `Sent to ${r.to}. Look in Spam too.` : `Not sent. ${r.reason}`);
    } catch (err) {
      setSaid(apiMessage(err, 'Could not send. Check the internet and try again.'));
    }
  }

  return (
    <Panel icon="email" title="Weekly report by email" right={power.on !== null && <Switch on={power.on} label="Weekly report by email" disabled={power.busy} onClick={power.flip} />}>
      <span>{power.on ? 'On. Every Sunday morning the owner gets last week’s profit or loss, with an Excel file.' : 'Off. Turn it on to send last week’s profit or loss every Sunday morning, with an Excel file.'}</span>
      {power.on !== null && (
        <>
          <span style={{ overflowWrap: 'anywhere' }}>{to ? <>Goes to the owner email: <strong>{to}</strong>. </> : 'No owner email yet. '}<Link to="/sonnet/details" style={{ color: 'inherit', fontWeight: 600 }}>{to ? 'Change it' : 'Add it in My restaurant'}</Link></span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <StaffButton kind="second" icon="email" disabled={!to || said === 'Sending…'} onClick={sendNow}>Email last week now</StaffButton>
            <span role="status" style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{said}</span>
          </div>
        </>
      )}
      {power.problem}
    </Panel>
  );
}
