import { useEffect, useRef, useState } from 'react';
import reportService from '../../services/reportService';
import { Problem } from '../../components/Problem';
import { useAction } from '../../hooks/useAction';
import { useAuth } from '../../hooks/useAuth';
import { formatCurrency } from '../../utils/formatCurrency';
import { billList } from '../../utils/offlineOrders';
import { waUrl } from '../../utils/whatsapp';
import { Btn, C, Card, Field, Modal, PageTitle } from '../super/ui';
import { daysAgo } from './Reports';

const no = (n) => String(n).padStart(4, '0');
const dayName = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const stamp = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const quiet = { color: C.muted, fontSize: 'var(--fs-13, 13px)' };
const box = { font: 'inherit', fontSize: 16, color: C.ink, minHeight: 44, boxSizing: 'border-box', padding: '0 10px', borderRadius: 10, border: `1.5px solid ${C.line}`, background: '#FFFFFF' };
const HOURS = ['12 midnight', '1 am', '2 am', '3 am', '4 am', '5 am', '6 am'];

// Paid bills still waiting on this device: table bills, and Quick bill's own list.
function notUploaded(rid) {
  try {
    return billList.all(rid).length + (JSON.parse(localStorage.getItem(`qbQueue:${rid}`)) || []).length;
  } catch {
    return 0;
  }
}

const gapText = (gap) => (Math.abs(gap) < 0.01 ? 'Correct' : `${formatCurrency(Math.abs(gap))} ${gap < 0 ? 'missing' : 'extra'}`);
const shouldBe = (f, cash) => Math.round((Number(cash.opening || 0) + f.cash + (f.gotCash || 0) - Number(cash.paidOut || 0)) * 100) / 100;

// The report as groups of [name, value]. The page, the paper and the WhatsApp message all use it.
function reportOf(f, cash) {
  const rs = formatCurrency;
  const got = (f.gotCash || 0) + (f.gotUpi || 0) + (f.gotCard || 0); // empty on days closed before the udhaar book
  const counted = cash && cash.counted !== '' && cash.counted !== undefined;
  return [
    ['Bills', [
      ['Paid bills', f.bills],
      f.last && ['Bill numbers', f.first === f.last ? no(f.first) : `${no(f.first)} to ${no(f.last)}`],
      ['Guests', f.guests ? `${f.guests}${f.noGuests ? ` (not recorded on ${f.noGuests})` : ''}` : 'Not recorded'],
      ['Cancelled bills', f.cancelled ? `${f.cancelled} (${rs(f.cancelledAmount)})` : 0],
    ]],
    ['Money in', [
      ['Cash', rs(f.cash)], ['UPI', rs(f.upi)], ['Card', rs(f.card)], f.udhaar > 0 && ['Udhaar, to be paid later', rs(f.udhaar)], f.other > 0 && ['Not recorded', rs(f.other)],
      ['Total sales', rs(f.sales), true],
      ['GST in sales', rs(f.gst)], ['Discount given', rs(f.discount)],
    ]],
    ...(got ? [['Udhaar paid back (not sales)', [['Cash', rs(f.gotCash)], ['UPI', rs(f.gotUpi)], ['Card', rs(f.gotCard)]]]] : []),
    ['Money out', [['Expenses', rs(f.expenses)]]],
    ['Cash in the drawer', [
      ['In the morning', rs(Number(cash?.opening || 0))], ['Cash sales', `+ ${rs(f.cash)}`], f.gotCash > 0 && ['Udhaar paid back', `+ ${rs(f.gotCash)}`], ['Paid out', `− ${rs(Number(cash?.paidOut || 0))}`],
      ['Should be', rs(shouldBe(f, cash || {})), true],
      ['Counted', counted ? rs(Number(cash.counted)) : 'Not counted yet'],
      counted && ['Result', gapText(Number(cash.counted) - shouldBe(f, cash)), true],
      cash?.note && ['Note', cash.note],
    ]],
  ].map(([name, rows]) => [name, rows.filter(Boolean)]);
}

const warningsOf = (f) => [
  f.unpaid.length > 0 && `Not paid yet: ${f.unpaid.map((u) => `Table ${u.table ?? '(deleted)'} ${formatCurrency(u.amount)}`).join(', ')}`,
  f.missing.length > 0 && `Bill ${f.missing.length === 1 ? 'number' : 'numbers'} missing: ${f.missing.map(no).join(', ')}`,
].filter(Boolean);

const billNames = (list) => list.map((b) => `Bill ${b.billNo ? no(b.billNo) : 'without a number'}, ${formatCurrency(b.payable)}${b.cancelled ? ' (cancelled)' : ''}`).join('; ');
// What happened after the day was closed, kept apart from the closed figures.
const sinceOf = (s) => (s ? [
  s.added.length > 0 && `Added after closing: ${billNames(s.added)}`,
  s.cancelled.length > 0 && `Cancelled after closing: ${s.cancelled.map((b) => `Bill ${no(b.billNo)}, ${formatCurrency(b.payable)}`).join('; ')}`,
  s.udhaar && `Udhaar payments changed after closing: ${s.udhaar > 0 ? '+' : '−'} ${formatCurrency(Math.abs(s.udhaar))}`,
  s.expenses !== 0 && `Expenses changed after closing: ${s.expenses > 0 ? '+' : '−'} ${formatCurrency(Math.abs(s.expenses))}`,
].filter(Boolean) : []);

// Admin: count the cash, close the day, print or send the report.
export function CloseDay() {
  const { user, setUser } = useAuth();
  const rid = user.restaurant.id;
  const [day, setDay] = useState(daysAgo(0));
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState({});
  const [opening, setOpening] = useState(null); // the reason, while opening the day again
  const { run, busy, problem } = useAction();
  const last = useRef(0); // only the newest answer counts

  function load() {
    const mine = (last.current += 1);
    setData(null);
    setFailed(false);
    return reportService.getDay(day).then((d) => {
      if (mine !== last.current) return;
      setData(d);
      const text = (k) => String(d.cash?.[k] ?? '');
      setForm({ opening: text('opening'), paidOut: text('paidOut'), counted: text('counted'), note: d.cash?.note || '' });
    }).catch(() => mine === last.current && setFailed(true));
  }
  useEffect(() => { load(); }, [day]); // eslint-disable-line react-hooks/exhaustive-deps

  const f = data?.figures;
  const closed = data?.closed;
  const cash = closed ? data.cash : form;
  const report = f && reportOf(f, cash);
  const since = sinceOf(data?.since);
  const waiting = notUploaded(rid);
  const warnings = f ? warningsOf(f) : [];
  const head = closed ? `Closed ${stamp(closed.at)} by ${closed.by}` : 'Not closed yet';

  async function close(e) {
    e.preventDefault();
    const n = (k) => Number(form[k] || 0);
    if (warnings.length + (waiting ? 1 : 0) && !window.confirm('There are warnings on this page. Close the day anyway?')) return;
    if (await run(() => reportService.closeDay(day, { opening: n('opening'), paidOut: n('paidOut'), counted: n('counted'), note: form.note }), 'Could not close the day.')) load();
  }
  async function openAgain(e) {
    e.preventDefault();
    if (await run(() => reportService.openDay(day, opening), 'Could not open the day again.')) { setOpening(null); load(); }
  }
  async function changeEnd(e) {
    const hour = Number(e.target.value);
    if (!(await run(() => reportService.setDayEnd(hour), 'Could not change the time.', 'end'))) return;
    setUser({ ...user, restaurant: { ...user.restaurant, dayEndsAt: hour } });
    load();
  }
  const message = () => [
    `*${user.restaurant.name}*`, `Day report, ${dayName(day)}`, head,
    ...report.flatMap(([name, rows]) => ['', `*${name}*`, ...rows.map(([k, v]) => `${k}: ${v}`)]),
    ...(warnings.length + since.length ? ['', ...warnings, ...since] : []),
  ].join('\n');

  const amount = (k, label, required) => <Field label={label} type="number" inputMode="decimal" min="0" max="10000000" step="0.01" placeholder="₹0" required={required} value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />;
  return (
    <div style={{ maxWidth: 980 }}>
      <PageTitle title="Close day" subtitle="Count the cash at night, then close the day. The report is saved and does not change." />
      {problem}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end', marginBottom: 14 }}>
        <label style={quiet}>Day<br /><input type="date" required value={day} max={daysAgo(0)} onChange={(e) => e.target.value && setDay(e.target.value)} style={box} /></label>
        <label style={quiet}>The day ends at<br />
          <select value={data?.dayEndsAt ?? user.restaurant.dayEndsAt ?? 0} disabled={!data || busy('end')} onChange={changeEnd} style={box}>{HOURS.map((h, i) => <option key={h} value={i}>{h}</option>)}</select>
        </label>
        <span style={{ ...quiet, flex: '1 1 240px' }}>Open past midnight? Pick a later time once. Bills paid before it count on the day before, also in Bills and Reports.</span>
      </div>

      {failed && <Problem onRetry={load}>Could not load this day. Check the internet and try again.</Problem>}
      {!data && !failed && <Card><span style={quiet}>Loading…</span></Card>}
      {data && (warnings.length > 0 || waiting > 0 || since.length > 0) && (
        <div role="alert" style={{ background: C.warnSoft, color: C.warnInk, borderRadius: 14, padding: '12px 16px', marginBottom: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>
          {waiting > 0 && <div>{waiting} paid {waiting === 1 ? 'bill is' : 'bills are'} still on this device, not uploaded. Connect to the internet first.</div>}
          {[...warnings, ...since].map((w) => <div key={w}>{w}</div>)}
        </div>
      )}
      {data && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'start' }}>
          <Card style={{ flex: '1 1 340px', color: C.ink }}>
            <div className="bill-print">
              <style>{'@media print { body * { visibility: hidden; } .bill-print, .bill-print * { visibility: visible; } .bill-print { position: absolute; left: 0; top: 0; width: 80mm; font-size: 13px; } .paper-only { display: block !important; } } .paper-only { display: none; }'}</style>
              <div className="paper-only" style={{ fontWeight: 800, fontSize: 16 }}>{user.restaurant.name}</div>
              <div style={{ fontWeight: 700 }}>{dayName(day)}</div>
              <div style={{ ...quiet, color: closed ? C.good : C.muted, fontWeight: 600 }}>{head}</div>
              {report.map(([name, rows]) => (
                <section key={name} style={{ borderTop: `1px solid ${C.line}`, marginTop: 10, paddingTop: 10 }}>
                  <h2 style={{ margin: '0 0 4px', fontSize: 'inherit', fontWeight: 700 }}>{name}</h2>
                  <dl style={{ margin: 0 }}>
                    {rows.map(([k, v, strong]) => (
                      <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '3px 0', fontWeight: strong ? 700 : 400 }}>
                        <dt>{k}</dt><dd style={{ margin: 0, textAlign: 'right', overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums', color: k === 'Result' && String(v).endsWith('missing') ? C.accentInk : 'inherit' }}>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
              <div className="paper-only" style={{ marginTop: 10 }}>{[...warnings, ...since].map((w) => <div key={w}>{w}</div>)}</div>
            </div>
          </Card>
          <div style={{ flex: '1 1 300px' }}>
            {!closed && (
              <Card style={{ marginBottom: 14 }}>
                <form onSubmit={close}>
                  {amount('opening', 'Cash in the morning')}
                  {amount('paidOut', 'Cash paid out today')}
                  {amount('counted', 'Cash counted now', true)}
                  <Field label="Note" maxLength={200} placeholder="What was the cash paid out for?" value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} />
                  <Btn kind="primary" type="submit" disabled={busy()} style={{ width: '100%', minHeight: 48 }}>{busy() ? 'Closing…' : 'Close this day'}</Btn>
                </form>
              </Card>
            )}
            <Card>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <Btn kind="dark" onClick={() => window.print()} style={{ minHeight: 44, flex: 1 }}>Print</Btn>
                <Btn onClick={() => window.open(waUrl('', message()), '_blank', 'noopener')} style={{ minHeight: 44, flex: 1 }}>WhatsApp</Btn>
                {closed && <Btn kind="danger" onClick={() => setOpening('')} style={{ minHeight: 44, flex: 1 }}>Open again</Btn>}
              </div>
              {!closed && <div style={{ ...quiet, marginTop: 10 }}>These figures still change until you close the day.</div>}
              {data.history.map((h) => <div key={h.openedAt} style={{ ...quiet, marginTop: 10, overflowWrap: 'anywhere' }}>Closed {stamp(h.closedAt)} by {h.closedBy}. Opened again {stamp(h.openedAt)} by {h.openedBy}: {h.reason}</div>)}
            </Card>
          </div>
        </div>
      )}
      {opening !== null && (
        <Modal title="Open this day again?" onClose={busy() ? undefined : () => setOpening(null)}>
          <form onSubmit={openAgain}>
            <Field label="Reason" autoFocus maxLength={200} value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="Counted the cash wrong" />
            <div style={{ ...quiet, marginBottom: 12 }}>The closed report is kept in the history, with your name and the reason.</div>
            {problem}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <Btn onClick={() => setOpening(null)} disabled={busy()} style={{ minHeight: 44 }}>Keep closed</Btn>
              <Btn kind="primary" type="submit" disabled={busy() || opening.trim().length < 3} style={{ minHeight: 44 }}>Open again</Btn>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
