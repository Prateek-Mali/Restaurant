import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAction } from '../../hooks/useAction';
import { useSwitch } from '../../hooks/useSwitch';
import { daysAgo } from '../../pages/admin/Reports';
import reportService from '../../services/reportService';
import { apiMessage } from '../../utils/apiMessage';
import { Panel, field } from '../tmc/Admin';
import { StaffButton, Switch } from '../tmc/Staff';

// The three emails that go by themselves to the Owner email of My restaurant, each with a switch and a button to send it now:
// DailyEmail, every morning: yesterday. WeeklyEmail, on Sunday: the week's profit or loss. The admin picks what goes in it.
// CaEmail, on the 1st: the raw data of the month for the accountant.
const PARTS = [
  ['profit', 'Profit or loss'], ['orders', 'Orders, discounts, cancelled'], ['pay', 'Cash, UPI and card'], ['days', 'Day by day'],
  ['dishes', 'Dishes sold'], ['expenses', 'Expenses list'], ['bills', 'All bills'], ['stock', 'Low stock'],
];
const row = { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' };

function Goes({ to }) {
  return <span style={{ overflowWrap: 'anywhere' }}>{to ? <>Goes to the owner email: <strong>{to}</strong>. </> : 'No owner email yet. '}<Link to="/sonnet/details" style={{ color: 'inherit', fontWeight: 600 }}>{to ? 'Change it' : 'Add it in My restaurant'}</Link></span>;
}

function SendNow({ to, send, children }) {
  const [said, setSaid] = useState('');
  async function go() {
    setSaid('Sending…');
    try {
      const r = await send();
      setSaid(r.sent ? `Sent to ${r.to}. Look in Spam too.` : `Not sent. ${r.reason}`);
    } catch (err) {
      setSaid(apiMessage(err, 'Could not send. Check the internet and try again.'));
    }
  }
  return (
    <>
      <StaffButton kind="second" icon="email" disabled={!to || said === 'Sending…'} onClick={go}>{children}</StaffButton>
      <span role="status" style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{said}</span>
    </>
  );
}

export function DailyEmail() {
  const [to, setTo] = useState('');
  const read = () => reportService.getWeekly().then((d) => { setTo(d.to); return d.daily === true; });
  const power = useSwitch(read, reportService.setDaily, 'the daily report');

  return (
    <Panel icon="email" title="Daily report by email" right={power.on !== null && <Switch on={power.on} label="Daily report by email" disabled={power.busy} onClick={power.flip} />}>
      <span>{power.on ? 'On. Every morning the owner gets yesterday’s report, with an Excel file.' : 'Off. Turn it on to send yesterday’s report every morning, with an Excel file.'}</span>
      {power.on !== null && (
        <>
          <Goes to={to} />
          <div style={row}><SendNow to={to} send={() => reportService.sendWeekly({ from: daysAgo(1), to: daysAgo(1) })}>Email yesterday now</SendNow></div>
        </>
      )}
      {power.problem}
    </Panel>
  );
}

export function WeeklyEmail() {
  const [to, setTo] = useState('');
  const [parts, setParts] = useState([]);
  const read = () => reportService.getWeekly().then((d) => { setTo(d.to); setParts(d.parts || []); return d.on; });
  const power = useSwitch(read, reportService.setWeekly, 'the weekly report');
  const { run, busy, problem } = useAction();
  const pick = (key) => run(async () => setParts(await reportService.setReportParts(parts.includes(key) ? parts.filter((p) => p !== key) : [...parts, key])), 'Could not save your choice.');

  return (
    <Panel icon="email" title="Weekly report by email" right={power.on !== null && <Switch on={power.on} label="Weekly report by email" disabled={power.busy} onClick={power.flip} />}>
      <span>{power.on ? 'On. Every Sunday morning the owner gets the week that just ended, Sunday to Saturday, with an Excel file.' : 'Off. Turn it on to send the week that just ended every Sunday morning, with an Excel file.'}</span>
      {power.on !== null && (
        <>
          <Goes to={to} />
          <fieldset style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
            <legend style={{ padding: 0, fontWeight: 600 }}>What goes in the email and Excel</legend>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', columnGap: 16 }}>
              {PARTS.map(([key, name]) => (
                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, cursor: 'pointer' }}>
                  <input type="checkbox" checked={parts.includes(key)} disabled={busy()} onChange={() => pick(key)} style={{ width: 22, height: 22, margin: 0, flexShrink: 0 }} />{name}
                </label>
              ))}
            </div>
            <span>Total earned is always in it. The daily report and Email these dates use the same choice.</span>
          </fieldset>
          {problem}
          <div style={row}><SendNow to={to} send={() => reportService.sendWeekly({ from: daysAgo(6), to: daysAgo(0) })}>Email last 7 days now</SendNow></div>
        </>
      )}
      {power.problem}
    </Panel>
  );
}

// This month and the 11 before it: ['2026-12', 'December 2026'].
const months = () => Array.from({ length: 12 }, (_, i) => {
  const [y, m] = daysAgo(0).split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 - i, 1));
  return [d.toISOString().slice(0, 7), `${d.toLocaleDateString('en-IN', { timeZone: 'UTC', month: 'long', year: 'numeric' })}${i ? '' : ' (so far)'}`];
});

export function CaEmail() {
  const [to, setTo] = useState('');
  const [month, setMonth] = useState(() => months()[0][0]);
  const read = () => reportService.getWeekly().then((d) => { setTo(d.to); return d.monthly === true; });
  const power = useSwitch(read, reportService.setMonthly, 'the month-end data');

  return (
    <Panel icon="email" title="Month-end data for your CA" right={power.on !== null && <Switch on={power.on} label="Month-end data for your CA" disabled={power.busy} onClick={power.flip} />}>
      <span>{power.on ? 'On. On the 1st of every month the owner gets the full data of the month before, in an Excel file.' : 'Off. Turn it on to send the full data of the month on the 1st of the next month, in an Excel file.'} It has every bill, every dish sold, GST, day totals and expenses, and no customer names or numbers.</span>
      {power.on !== null && (
        <>
          <Goes to={to} />
          <div style={row}>
            <select aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ ...field, width: 240, maxWidth: '100%' }}>{months().map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select>
            <SendNow key={month} to={to} send={() => reportService.sendCa(month)}>Email this month</SendNow>
          </div>
        </>
      )}
      {power.problem}
    </Panel>
  );
}
