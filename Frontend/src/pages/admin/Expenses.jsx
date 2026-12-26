import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import reportService from '../../services/reportService';
import { Problem } from '../../components/Problem';
import { SalesNeeded } from '../../components/admin/SalesNeeded';
import { WASTED, useExpenses } from '../../hooks/useExpenses';
import { apiMessage } from '../../utils/apiMessage';
import { formatCurrency } from '../../utils/formatCurrency';
import { Btn, C, Card, ErrorText, Field, PageTitle } from '../super/ui';
import { day, daysAgo } from './Reports';

const two = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', columnGap: 12 };
const line = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 12px', padding: '10px 0', borderTop: `1px solid ${C.line}`, color: C.ink };
const tall = { minHeight: 44 };
const empty = () => ({ kind: '', amount: '', day: daysAgo(0), note: '' });

// Rent, electricity and other costs that come every month. Empty = not told yet, 0 = there is none.
const MONTHLY = [['rent', 'Rent'], ['electricity', 'Electricity'], ['other', 'Other']];
function MonthlyCosts({ monthly, onSaved }) {
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [times, setTimes] = useState(0);
  useEffect(() => { if (monthly && !form) setForm(Object.fromEntries(MONTHLY.map(([k]) => [k, monthly[k] === null ? '' : String(monthly[k])]))); }, [monthly]);
  if (!form) return null;
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await reportService.setFixedCosts(Object.fromEntries(MONTHLY.map(([k]) => [k, form[k] === '' ? null : Number(form[k])])));
      setTimes(times + 1);
      onSaved();
    } catch (err) {
      setError(apiMessage(err, 'Could not save. Check the internet and try again.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card style={{ marginBottom: 16 }}>
      <form onSubmit={save}>
        <div style={{ fontWeight: 700, color: C.ink, marginBottom: 4 }}>Every month</div>
        <div style={{ fontSize: 'var(--fs-13, 13px)', color: C.muted, marginBottom: 14 }}>Shared over the days, like salary. Enter 0 if you have no such cost. If you also add the rent or electricity bill below, it is not counted twice.</div>
        <div style={two}>
          {MONTHLY.map(([k, name]) => <Field key={k} label={`${name} (₹ a month)`} type="number" inputMode="decimal" min="0" max="10000000" step="0.01" value={form[k]} onChange={(e) => { setTimes(0); setForm({ ...form, [k]: e.target.value }); }} />)}
        </div>
        <ErrorText>{error}</ErrorText>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <Btn kind="primary" type="submit" disabled={busy} style={tall}>{busy ? 'Saving…' : 'Save monthly costs'}</Btn>
          <span role="status" style={{ color: C.good, fontWeight: 600 }}>{times > 0 && 'Saved'}</span>
        </div>
        <SalesNeeded again={times} style={{ color: C.ink, borderTop: `1px solid ${C.line}`, paddingTop: 14 }} />
      </form>
    </Card>
  );
}

// Rent, salary, gas and other running costs, one month at a time. Reports takes them off the profit.
export function Expenses() {
  const [back, setBack] = useState(0); // months before this one
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - back, 1);
  const { list, failed, reload, kinds, total, byKind, salary, fixed, wasted, monthly } = useExpenses(day(first), day(new Date(first.getFullYear(), first.getMonth() + 1, 0)));
  const month = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null); // id of the expense being changed
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const top = useRef(null);
  const set = (k) => (e) => { setSaved(''); setForm({ ...form, [k]: e.target.value }); };
  const stop = () => { setEditing(null); setForm(empty()); setError(''); };

  async function run(work, done, problem) {
    setBusy(true);
    setError('');
    setSaved('');
    try {
      await work();
      setSaved(done);
      reload();
      return true;
    } catch (err) {
      setError(apiMessage(err, problem));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function save(e) {
    e.preventDefault();
    const body = { ...form, amount: Number(form.amount) };
    const ok = await run(() => (editing ? reportService.changeExpense(editing, body) : reportService.addExpense(body)), `Saved: ${form.kind} ${formatCurrency(form.amount)}`, 'Could not save. Check the internet, look in the list below, then try again.');
    if (!ok) return;
    setEditing(null);
    setForm({ ...empty(), day: form.day });
    const [y, m] = form.day.split('-').map(Number); // show the month it was saved in
    setBack((now.getFullYear() - y) * 12 + now.getMonth() + 1 - m);
  }
  function change(x) {
    setEditing(x._id);
    setForm({ kind: x.kind, amount: String(x.amount), day: x.day, note: x.note });
    setError('');
    setSaved('');
    top.current.scrollIntoView({ block: 'center' });
  }
  async function remove(x) {
    if (!window.confirm(`Delete ${x.kind} ${formatCurrency(x.amount)}?`)) return;
    if ((await run(() => reportService.deleteExpense(x._id), 'Deleted', 'Could not delete. Check the internet and try again.')) && editing === x._id) stop();
  }

  return (
    <div style={{ maxWidth: 720 }}>
      <PageTitle title="Expenses" subtitle="Money spent to run the restaurant. Reports takes it off your profit." />
      <MonthlyCosts monthly={monthly} onSaved={reload} />
      <Card style={{ marginBottom: 16 }}>
        <form ref={top} onSubmit={save}>
          <div style={{ fontWeight: 700, color: C.ink, marginBottom: 12 }}>{editing ? 'Change expense' : 'Add an expense'}</div>
          <div style={two}>
            <label style={{ display: 'block', marginBottom: 14 }}>
              <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: C.body, marginBottom: 6 }}>What for</div>
              <select required value={form.kind} onChange={set('kind')} style={{ width: '100%', minHeight: 44, boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid ${C.line}`, fontSize: 'var(--fs-14, 14px)', color: C.ink, background: '#FFFFFF', fontFamily: 'inherit' }}>
                <option value="">Choose</option>
                {kinds.map((k) => <option key={k}>{k}</option>)}
              </select>
            </label>
            <Field label="Amount (₹)" type="number" inputMode="decimal" min="0.01" max="10000000" step="0.01" required value={form.amount} onChange={set('amount')} />
            <Field label="Date" type="date" required max={daysAgo(0)} value={form.day} onChange={set('day')} />
            <Field label="Note" maxLength={200} placeholder="Ramesh, December" value={form.note} onChange={set('note')} />
          </div>
          <div style={{ fontSize: 'var(--fs-13, 13px)', color: C.muted, marginBottom: 14 }}>Don't add vegetables, milk or other cooking items here. Reports already counts them from your recipes.{salary > 0 && ' Salaries set on the Staff page are counted too: add here only salary of people who are not on that page.'}</div>
          <ErrorText>{error}</ErrorText>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <Btn kind="primary" type="submit" disabled={busy} style={tall}>{busy ? 'Saving…' : editing ? 'Save change' : 'Add expense'}</Btn>
            {editing && <Btn onClick={stop} style={tall}>Cancel</Btn>}
            <span role="status" style={{ color: C.good, fontWeight: 600 }}>{saved}</span>
          </div>
        </form>
      </Card>

      <Card>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <div style={{ flex: '1 1 200px', color: C.ink }}>
            <div style={{ fontWeight: 700 }}>{month}</div>
            {list && <div style={{ fontWeight: 800, fontSize: 24 }}>{formatCurrency(total)}</div>}
          </div>
          <Btn onClick={() => setBack(back + 1)} style={tall}>Month before</Btn>
          <Btn onClick={() => setBack(back - 1)} disabled={back <= 0} style={tall}>Next month</Btn>
        </div>
        {failed ? (
          <Problem onRetry={reload} style={{ marginBottom: 0 }}>Could not load the expenses. Check the internet and try again.</Problem>
        ) : !list ? (
          <div style={{ color: C.muted }}>Loading…</div>
        ) : !list.length && !total ? (
          <div style={{ color: C.muted }}>No expenses in {month} yet.</div>
        ) : (
          <>
            {byKind.length > 1 && <div style={{ color: C.muted, marginBottom: 12 }}>{byKind.map(([k, n]) => `${k} ${formatCurrency(n)}`).join(', ')}</div>}
            {salary > 0 && <div style={line}><div style={{ flex: '1 1 180px' }}><b>Staff salary</b><div style={{ fontSize: 'var(--fs-13, 13px)', color: C.muted }}>{back ? 'Whole month' : 'So far this month'}, from the <Link to="/sonnet/staff" style={{ color: C.ink }}>Staff page</Link></div></div><b>{formatCurrency(salary)}</b></div>}
            {[...Object.entries(fixed).map(([k, n]) => [k, n, `${back ? 'Whole month' : 'So far this month'}, from Every month above`]), ...(wasted ? [[WASTED, wasted, 'Thrown away or missing at a count, from the Stock page']] : [])].map(([k, n, from]) => (
              <div key={k} style={line}><div style={{ flex: '1 1 180px' }}><b>{k}</b><div style={{ fontSize: 'var(--fs-13, 13px)', color: C.muted }}>{from}</div></div><b>{formatCurrency(n)}</b></div>
            ))}
            {list.map((x) => (
              <div key={x._id} style={line}>
                <div style={{ flex: '1 1 180px', minWidth: 0, overflowWrap: 'anywhere' }}>
                  <b>{x.kind}</b>
                  <div style={{ fontSize: 'var(--fs-13, 13px)', color: C.muted }}>
                    {new Date(`${x.day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                    {x.note && `, ${x.note}`}
                  </div>
                </div>
                <b>{formatCurrency(x.amount)}</b>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Btn onClick={() => change(x)} disabled={busy} style={tall}>Change</Btn>
                  <Btn kind="danger" onClick={() => remove(x)} disabled={busy} style={tall}>Delete</Btn>
                </div>
              </div>
            ))}
          </>
        )}
        <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 14, marginTop: 4 }}>
          <Link to="/sonnet/reports" style={{ color: C.ink, fontWeight: 600 }}>See profit after expenses in Reports</Link>
        </div>
      </Card>
    </div>
  );
}
