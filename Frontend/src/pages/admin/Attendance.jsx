import { useEffect, useState } from 'react';
import shiftService from '../../services/shiftService';
import { Problem } from '../../components/Problem';
import { Switch } from '../../components/tmc/Staff';
import { useSwitch } from '../../hooks/useSwitch';
import { useAction } from '../../hooks/useAction';
import { clock, dayIn } from '../../utils/bookingTime';
import { roleLabel } from '../../utils/roles';
import { saveFile } from '../../utils/saveFile';
import { Btn, C, Card, ErrorText, Field, PageTitle } from '../super/ui';

const LONGEST = 16 * 3600 * 1000; // the server's limit too: open longer = End work was forgotten
const FAR = 300; // metres: worth a look
const dayOf = (at) => new Date(at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const niceDay = (at) => new Date(at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });
const forInput = (at) => (at ? `${dayOf(at)}T${new Date(at).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })}` : '');
const fromInput = (v) => (v ? new Date(`${v}:00+05:30`).toISOString() : null);
const hours = (ms) => { const m = Math.round(ms / 60000); return `${Math.floor(m / 60)} h ${m % 60} min`; };
const lengthOf = (s) => (s.outAt ? new Date(s.outAt) - new Date(s.inAt) : 0);
const forgot = (s) => !s.outAt && Date.now() - new Date(s.inAt) > LONGEST;
// A name that starts like a formula must stay text in Excel.
const cell = (v) => `"${String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
const quiet = { color: C.muted, fontSize: 16 };
const tap = { minHeight: 44 };
const input = { font: 'inherit', fontSize: 16, color: C.ink, minHeight: 44, padding: '0 10px', borderRadius: 10, border: `1.5px solid ${C.line}`, background: '#FFFFFF', boxSizing: 'border-box' };

// Who worked when: the staff press Start work and End work, the admin sees and corrects it here.
export function Attendance() {
  const [month, setMonth] = useState(() => dayIn(0).slice(0, 7));
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState(null); // { id?, user, name, inAt, outAt }
  const [wrong, setWrong] = useState('');
  const [sure, setSure] = useState('');
  const { run, busy, problem } = useAction();
  const power = useSwitch(shiftService.getOn, shiftService.setOn, 'attendance');

  function load() {
    setFailed(false);
    return shiftService.list(month).then(setData).catch(() => setFailed(true));
  }
  useEffect(() => {
    setData(null);
    setForm(null);
    load();
  }, [month, power.on]);

  const shifts = data?.shifts || [];
  // Everyone with a login, and people who worked but whose login was removed.
  const everyone = new Map((data?.staff || []).map((u) => [u.id, { ...u, days: new Set(), ms: 0 }]));
  for (const s of shifts) {
    if (!everyone.has(s.user)) everyone.set(s.user, { id: s.user, name: s.name, role: '', days: new Set(), ms: 0 });
    const who = everyone.get(s.user);
    who.days.add(dayOf(s.inAt));
    who.ms += lengthOf(s);
    if (!s.outAt && !forgot(s)) who.now = true;
  }
  const people = [...everyone.values()];

  async function save(e) {
    e.preventDefault();
    if (!form.id && !form.user) return setWrong('Choose a staff member');
    if (!form.inAt || (!form.id && !form.outAt)) return setWrong('Enter the start and the end');
    setWrong('');
    const body = { inAt: fromInput(form.inAt), outAt: fromInput(form.outAt) };
    if (await run(() => (form.id ? shiftService.update(form.id, body) : shiftService.add({ ...body, user: form.user })), 'Could not save the work time.', 'save', 'Work time saved')) {
      setForm(null);
      load();
    }
    return undefined;
  }
  const remove = (s) => run(() => shiftService.remove(s._id), 'Could not remove the work time.', s._id, 'Work time removed').then((ok) => { setSure(''); if (ok) load(); });
  function download() {
    const rows = [['Name', 'Day', 'Start', 'End', 'Hours', 'Start: metres away', 'End: metres away', 'Changed by']];
    for (const s of [...shifts].reverse()) rows.push([s.name, dayOf(s.inAt), clock(s.inAt), s.outAt ? clock(s.outAt) : '', s.outAt ? (lengthOf(s) / 3600000).toFixed(2) : '', s.inAway, s.outAway, s.fixedBy]);
    saveFile(new Blob([`\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv' }), `attendance-${month}.csv`);
  }
  const away = (m, what) => m > FAR && <div style={{ color: C.accentInk, fontWeight: 600 }}>{what} {m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`} away from the restaurant</div>;

  const editor = form && (
    <form onSubmit={save} style={{ marginTop: 14 }}>
      <strong>{form.id ? `Change the time of ${form.name}` : 'Add a work time'}</strong>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', columnGap: 12, marginTop: 10 }}>
        {!form.id && (
          <label style={{ display: 'block', marginBottom: 14, fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: C.body }}>
            Staff member
            <select value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })} style={{ ...input, display: 'block', width: '100%', marginTop: 6 }}>
              <option value="">Choose</option>
              {(data?.staff || []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
        )}
        <Field label="Start" type="datetime-local" value={form.inAt} onChange={(e) => setForm({ ...form, inAt: e.target.value })} />
        <Field label="End" type="datetime-local" value={form.outAt} onChange={(e) => setForm({ ...form, outAt: e.target.value })} />
      </div>
      <ErrorText>{wrong}</ErrorText>
      <div style={{ display: 'flex', gap: 8 }}>
        <Btn kind="primary" type="submit" style={tap} disabled={busy('save')}>{busy('save') ? 'Saving…' : 'Save'}</Btn>
        <Btn style={tap} onClick={() => setForm(null)}>Cancel</Btn>
      </div>
    </form>
  );

  return (
    <div className="attendance" style={{ maxWidth: 860, color: C.ink, fontSize: 16 }}>
      <PageTitle title="Attendance" subtitle="See when your staff started and ended work. Every correction you make is saved in Activity." />
      {problem}
      {power.problem}
      {power.on !== null && (
        <Card style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 20px', marginBottom: 16 }}>
          <span style={{ flex: 1 }}><strong>Attendance is {power.on ? 'on' : 'off'}</strong><span style={{ ...quiet, display: 'block' }}>{power.on ? 'Staff see Start work and End work on their screen. Turning it off ends the work that is running now.' : 'Staff see nothing about it. Turn it on if you want them to press Start work and End work.'}</span></span>
          <Switch on={power.on} label="Attendance" disabled={power.busy} onClick={power.flip} />
        </Card>
      )}
      {(power.on || shifts.length > 0) && <>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <input type="month" aria-label="Month" value={month} max={dayIn(0).slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} style={input} />
        <Btn style={tap} disabled={!data} onClick={() => { setWrong(''); setForm({ user: '', inAt: '', outAt: '' }); }}>Add a work time</Btn>
        <Btn style={tap} disabled={!shifts.length} onClick={download}>Download for Excel</Btn>
      </div>
      {failed && <Problem onRetry={load}>Could not load the attendance. Check the internet and try again.</Problem>}
      {!data && !failed && <div style={quiet}>Loading…</div>}
      {form && !form.id && <Card style={{ marginBottom: 16, paddingTop: 6 }}>{editor}</Card>}
      {data && (
        <>
          <Card style={{ padding: '4px 20px', marginBottom: 16 }}>
            {people.map((p, i) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: i ? `1px solid ${C.line}` : 0 }}>
                <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}><strong>{p.name}</strong><span style={{ ...quiet, display: 'block' }}>{p.role ? roleLabel(p.role) : 'Login removed'}{p.now && <strong style={{ color: C.good }}>, working now</strong>}</span></span>
                <span style={{ textAlign: 'right' }}><strong>{hours(p.ms)}</strong><span style={{ ...quiet, display: 'block' }}>{p.days.size} {p.days.size === 1 ? 'day' : 'days'}</span></span>
              </div>
            ))}
          </Card>
          <Card style={{ padding: '4px 20px' }}>
            {!shifts.length && <div style={{ ...quiet, padding: '12px 0' }}>No work times in this month yet.</div>}
            {shifts.map((s, i) => (
              <div key={s._id} style={{ padding: '12px 0', borderTop: i ? `1px solid ${C.line}` : 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 240px', minWidth: 0, overflowWrap: 'anywhere' }}>
                    <strong>{s.name}</strong>, {niceDay(s.inAt)}
                    <div style={quiet}>{clock(s.inAt)} to {s.outAt ? `${dayOf(s.outAt) === dayOf(s.inAt) ? '' : `${niceDay(s.outAt)}, `}${clock(s.outAt)} (${hours(lengthOf(s))})` : forgot(s) ? '?' : 'now'}{s.fixedBy && `, changed by ${s.fixedBy}`}</div>
                    {forgot(s) && <div style={{ color: C.accentInk, fontWeight: 600 }}>End work was not pressed. These hours do not count until you enter the end.</div>}
                    {away(s.inAway, 'Started')}
                    {away(s.outAway, 'Ended')}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {sure === s._id ? (
                      <>
                        <Btn kind="danger" style={tap} disabled={busy(s._id)} onClick={() => remove(s)}>Yes, remove</Btn>
                        <Btn style={tap} onClick={() => setSure('')}>Keep</Btn>
                      </>
                    ) : (
                      <>
                        <Btn style={tap} onClick={() => { setWrong(''); setForm({ id: s._id, name: s.name, inAt: forInput(s.inAt), outAt: forInput(s.outAt) }); }}>Change</Btn>
                        <Btn style={tap} onClick={() => setSure(s._id)}>Remove</Btn>
                      </>
                    )}
                  </div>
                </div>
                {form?.id === s._id && editor}
              </div>
            ))}
          </Card>
        </>
      )}
      </>}
    </div>
  );
}
