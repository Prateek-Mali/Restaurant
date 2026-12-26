import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAction } from '../../hooks/useAction';
import { PRESETS, daysAgo } from '../../pages/admin/Reports';
import reportService from '../../services/reportService';
import { apiMessage } from '../../utils/apiMessage';
import { Problem } from '../Problem';
import { Field, Segments, field } from '../tmc/Admin';
import { D } from '../tmc/Customer';
import { IconButton, StaffButton, Switch } from '../tmc/Staff';

// Everything about reports by email, in one box: pick the days and what goes in, and send it now; or let the
// daily, weekly and monthly ones go by themselves. All go to the Owner email of My restaurant.
const PARTS = [
  ['profit', 'Profit or loss, with salary'], ['orders', 'Orders, discounts, cancelled'], ['pay', 'Cash, UPI and card'], ['days', 'Day by day'],
  ['dishes', 'Dishes ordered the most'], ['quiet', 'Dishes nobody ordered'], ['busy', 'Busiest time and tables'],
  ['expenses', 'Expenses list'], ['bills', 'All bills'], ['stock', 'Stock: low, expiring, to buy'],
];
const AUTO = [
  ['on', 'Every week', 'Sunday morning, for the week that just ended', reportService.setWeekly],
  ['monthly', 'Every month', 'The 1st, report of last month and the data for your CA', reportService.setMonthly],
  ['daily', 'Every day', 'Each morning, for yesterday', reportService.setDaily],
];
const PICK = 'Pick dates';
const DAYS = () => [PRESETS[0], ['Yesterday', () => [daysAgo(1), daysAgo(1)]], ...PRESETS.slice(1)];
const part = { display: 'flex', flexDirection: 'column', gap: 10, border: 0, margin: 0, padding: 0, minWidth: 0 };
const head = { padding: 0, margin: 0, fontSize: 18, fontWeight: 700 };

// This month and the 11 before it: ['2026-12', 'December 2026'].
const months = () => Array.from({ length: 12 }, (_, i) => {
  const [y, m] = daysAgo(0).split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 - i, 1));
  return [d.toISOString().slice(0, 7), `${d.toLocaleDateString('en-IN', { timeZone: 'UTC', month: 'long', year: 'numeric' })}${i ? '' : ' (so far)'}`];
});

// start: the dates of the page, { per, from, to }; per is '' when they were picked by hand.
export function EmailBox({ start, onClose }) {
  const box = useRef(null);
  const [saved, setSaved] = useState(null); // { on, daily, monthly, to, parts }
  const [failed, setFailed] = useState(false);
  const [what, setWhat] = useState('report');
  const [per, setPer] = useState(start.per || PICK);
  const [dates, setDates] = useState([start.from, start.to]);
  const [month, setMonth] = useState(() => months()[0][0]);
  const [said, setSaid] = useState('');
  const { run, busy, problem } = useAction();

  function load() {
    setFailed(false);
    reportService.getWeekly().then(setSaved).catch(() => setFailed(true));
  }
  useEffect(() => { box.current.showModal(); load(); }, []);
  useEffect(() => setSaid((now) => (now === 'Sending…' ? now : '')), [what, per, dates, month, saved?.parts]); // "Sent" belongs to what was sent

  function pickDays(name) {
    setPer(name);
    if (name !== PICK) setDates(DAYS().find(([n]) => n === name)[1]());
  }
  const tick = (key) => run(async () => {
    const parts = await reportService.setReportParts(saved.parts.includes(key) ? saved.parts.filter((p) => p !== key) : [...saved.parts, key]);
    setSaved((s) => ({ ...s, parts }));
  }, 'Could not save your choice.');
  const flip = (key, save) => run(async () => {
    const on = await save(!saved[key]);
    setSaved((s) => ({ ...s, [key]: on }));
  }, 'Could not change this.', key);

  const wrong = what === 'report' && (!dates[0] || !dates[1] || dates[0] > dates[1]);
  async function send() {
    setSaid('Sending…');
    try {
      const r = await (what === 'ca' ? reportService.sendCa(month) : reportService.sendWeekly({ from: dates[0], to: dates[1] }));
      setSaid(r.sent ? `Sent to ${r.to}. Look in Spam too.` : r.repeat ? r.reason : `Not sent. ${r.reason}`);
    } catch (err) {
      setSaid(apiMessage(err, 'Could not send. Check the internet and try again.'));
    }
  }
  const dateBox = (i, label) => <Field label={label} style={{ flex: '1 1 150px' }}><input type="date" max={daysAgo(0)} value={dates[i]} onChange={(e) => setDates(i ? [dates[0], e.target.value] : [e.target.value, dates[1]])} style={field} /></Field>;

  return (
    <dialog ref={box} aria-labelledby="email-box" onClose={onClose} onClick={(e) => e.target === box.current && box.current.close()} style={{ width: 620, maxWidth: 'calc(100vw - 20px)', maxHeight: 'calc(100dvh - 20px)', padding: 0, border: 0, borderRadius: 20, boxSizing: 'border-box', color: D.ink, fontSize: 17, lineHeight: 1.4 }}>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 id="email-box" style={{ margin: 0, fontSize: 24, fontWeight: 700, lineHeight: 1.2 }}>Email report</h2>
          <IconButton icon="close" label="Close" onClick={() => box.current.close()} />
        </div>
        {failed ? <Problem onRetry={load}>Could not load this. Check the internet and try again.</Problem> : !saved ? <span>Loading…</span> : (
          <>
            <Segments options={[['report', 'My report'], ['ca', 'Full data for CA']]} value={what} onChange={setWhat} />
            {what === 'ca' ? (
              <div style={part}>
                <Field label="Which month"><select value={month} onChange={(e) => setMonth(e.target.value)} style={field}>{months().map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></Field>
                <span style={{ color: D.mut }}>Every bill, every dish sold, GST, day totals and expenses. No customer names or numbers.</span>
              </div>
            ) : (
              <>
                <fieldset style={part}>
                  <legend style={{ ...head, marginBottom: 10 }}>Which days</legend>
                  <Segments options={[...DAYS().map(([n]) => [n, n]), [PICK, PICK]]} value={per} onChange={pickDays} />
                  {per === PICK && <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>{dateBox(0, 'From')}{dateBox(1, 'To')}</div>}
                </fieldset>
                <fieldset style={{ ...part, gap: 0 }}>
                  <legend style={{ ...head, marginBottom: 4 }}>What goes in it</legend>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', columnGap: 16 }}>
                    {PARTS.map(([key, name]) => (
                      <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, cursor: 'pointer' }}>
                        <input type="checkbox" checked={saved.parts.includes(key)} disabled={busy()} onChange={() => tick(key)} style={{ width: 22, height: 22, margin: 0, flexShrink: 0 }} />{name}
                      </label>
                    ))}
                  </div>
                  <span style={{ color: D.mut }}>The email is short, the lists are in the Excel file. Sales are always in it. The daily, weekly and monthly emails use the same ticks.</span>
                </fieldset>
              </>
            )}
            <div style={part}>
              <span style={{ overflowWrap: 'anywhere' }}>{saved.to ? <>Goes to <strong>{saved.to}</strong>, with an Excel file. </> : 'No owner email yet. '}<Link to="/sonnet/details" style={{ color: 'inherit', fontWeight: 600 }}>{saved.to ? 'Change it' : 'Add it in My restaurant'}</Link></span>
              <StaffButton icon="email" disabled={!saved.to || wrong || said === 'Sending…'} onClick={send} style={{ minHeight: 52, fontSize: 18 }}>Send now</StaffButton>
              <span role="status" style={{ overflowWrap: 'anywhere', fontWeight: 600 }}>{wrong ? 'The first day must be before the last day.' : said}</span>
            </div>
            <div style={{ ...part, gap: 4, borderTop: `1px solid ${D.line}`, paddingTop: 18 }}>
              <h3 style={head}>Send by itself</h3>
              <span style={{ color: D.mut }}>Turn these on and the email comes even if you never open this box.</span>
              {AUTO.map(([key, name, when, save]) => (
                <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 56 }}>
                  <span><strong style={{ fontWeight: 600 }}>{name}</strong><br /><span style={{ color: D.mut, fontSize: 16 }}>{when}</span></span>
                  <Switch on={saved[key]} label={`${name}: ${when}`} disabled={busy(key)} onClick={() => flip(key, save)} />
                </div>
              ))}
              {problem}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
