import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useSwitch } from '../../hooks/useSwitch';
import reportService from '../../services/reportService';
import { apiMessage } from '../../utils/apiMessage';
import { D } from '../tmc/Customer';
import { Panel } from '../tmc/Admin';
import { StaffButton, Switch } from '../tmc/Staff';

// The Sunday email with last week's profit or loss: the switch, who gets it, and a button to send it now.
export function WeeklyEmail() {
  const { user } = useAuth();
  const [saved, setSaved] = useState(''); // '' = the admin logins
  const [to, setTo] = useState('');
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  const read = () => reportService.getWeekly().then((d) => { setSaved(d.to); setTo(d.to); return d.on; });
  const power = useSwitch(read, reportService.setWeekly, 'the weekly report');
  const changed = to.trim().toLowerCase() !== saved;

  async function run(work, wait) {
    setBusy(true);
    setSaid(wait);
    await work().then(setSaid, (err) => setSaid(apiMessage(err, 'That did not work. Check the internet and try again.')));
    setBusy(false);
  }
  const save = (e) => {
    e.preventDefault();
    run(async () => { const now = await reportService.setWeeklyTo(to); setSaved(now); setTo(now); return now ? `Saved. The report goes to ${now}.` : 'Saved. The report goes to the admin logins.'; }, 'Saving…');
  };
  const sendNow = () => run(async () => { const r = await reportService.sendWeekly(); return r.sent ? `Sent to ${saved || user.email}. Look in Spam too.` : `Not sent. ${r.reason}`; }, 'Sending…');

  return (
    <Panel icon="email" title="Weekly report by email" right={power.on !== null && <Switch on={power.on} label="Weekly report by email" disabled={power.busy} onClick={power.flip} />}>
      <span>{power.on ? 'On. Every Sunday morning you get last week’s profit or loss, with an Excel file.' : 'Off. Turn it on to get last week’s profit or loss every Sunday morning, with an Excel file.'}</span>
      {power.on !== null && (
        <>
          <form onSubmit={save} style={{ display: 'flex', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 240px', maxWidth: 420, fontWeight: 600 }}>
              Send report to
              <input type="email" value={to} maxLength={100} placeholder={user.email} onChange={(e) => setTo(e.target.value)} style={{ font: 'inherit', fontWeight: 500, color: D.ink, background: '#FFFFFF', border: `1px solid ${D.line}`, borderRadius: 12, minHeight: 48, padding: '0 12px', width: '100%', boxSizing: 'border-box' }} />
            </label>
            <StaffButton type="submit" disabled={!changed || busy}>Save email</StaffButton>
          </form>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <StaffButton kind="second" icon="email" disabled={changed || busy} onClick={sendNow}>Email last week now</StaffButton>
            <span role="status">{said || (changed ? 'Save the email first.' : '')}</span>
          </div>
        </>
      )}
      {power.problem}
    </Panel>
  );
}
