import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import billService from '../../services/billService';
import { BillPrint } from '../../components/BillPrint';
import { printBill } from '../../utils/printBill';
import { Problem } from '../../components/Problem';
import { SendBill } from '../../components/SendBill';
import { apiMessage } from '../../utils/apiMessage';
import { formatCurrency } from '../../utils/formatCurrency';
import { PAY_MODES, paidByText } from '../../utils/payment';
import { Btn, C, Card, ErrorText, Field, Modal, PageTitle } from '../super/ui';
import { BillsSwitch } from '../../components/admin/PageSwitch';
import { PageHead, page } from '../../components/tmc/Admin';
import { useIsNew } from '../../hooks/useLook';
import { DayBook } from './DayBook';
import { daysAgo } from './Reports';

const AFTER = { returned: 'Money returned', again: 'Billed again' };
const DATES = { today: ['Today', 0, 0], yesterday: ['Yesterday', 1, 1], week: ['Last 7 days', 6, 0], month: ['Last 30 days', 29, 0], all: ['All dates'], pick: ['Pick dates'] };
const SHOW = { '': 'All bills', paid: 'Only paid', cancelled: 'Only cancelled' };
const no = (b) => (b.billNo ? String(b.billNo).padStart(4, '0') : 'without a number');
const tableOf = (b) => (b.tableNumber === undefined ? b.area || 'Table not recorded' : `Table ${b.tableNumber}`);
const modeOf = (b) => paidByText(b) || 'Payment mode not recorded';
const when = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const quiet = { color: C.muted, fontSize: 'var(--fs-13, 13px)' };
const input = { font: 'inherit', fontSize: 16, color: C.ink, minHeight: 44, width: '100%', boxSizing: 'border-box', padding: '0 10px', borderRadius: 10, border: `1.5px solid ${C.line}`, background: '#FFFFFF' };

// Two views: every bill, or one line per day (?view=days). BillsSwitch moves between them and Quick bill.
export function Bills() {
  const isNew = useIsNew();
  const [params] = useSearchParams();
  const days = params.get('view') === 'days';
  const sub = days ? 'One line for each day, on the day the bill was paid.' : "Every paid bill, newest first. A bill can't be changed or deleted, only cancelled.";
  return (
    <div>
      {isNew ? (
        <div style={{ ...page, marginBottom: 18 }}>
          <PageHead title="Bills" sub={sub} />
          <BillsSwitch />
        </div>
      ) : (
        <>
          <BillsSwitch style={{ marginBottom: 20 }} />
          <PageTitle title="Bills" subtitle={sub} />
        </>
      )}
      {days ? <DayBook input={input} /> : <BillList />}
    </div>
  );
}

// Newest first. A bill can't be edited or deleted, only cancelled with a reason.
function BillList() {
  const [f, setF] = useState({ dates: 'month', from: daysAgo(6), to: daysAgo(0), table: '', mode: '', staff: '', show: '' });
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState({ tables: [], staff: [] });
  const [bills, setBills] = useState([]);
  const [totals, setTotals] = useState(null);
  const [more, setMore] = useState(false);
  const [state, setState] = useState('loading'); // 'loading' | 'failed' | 'ready'
  const [open, setOpen] = useState(null);
  const last = useRef(0); // only the newest answer counts, when filters change fast

  const typed = search.trim();
  const [, start, end] = DATES[f.dates];
  const range = f.dates === 'pick' ? { from: f.from, to: f.to } : f.dates === 'all' ? {} : { from: daysAgo(start), to: daysAgo(end) };
  // A bill number is looked up in all dates, so the other filters wait.
  const wanted = JSON.stringify(typed ? { no: typed } : { ...range, table: f.table, mode: f.mode, staff: f.staff, show: f.show });

  function load(before) {
    const mine = (last.current += 1);
    setState('loading');
    if (!before) setBills([]);
    billService.list(JSON.parse(wanted), before)
      .then((d) => {
        if (mine !== last.current) return;
        setBills((b) => (before ? [...b, ...d.bills] : d.bills));
        if (d.totals) setTotals(d.totals);
        setMore(d.more);
        setState('ready');
      })
      .catch(() => mine === last.current && setState('failed'));
  }
  useEffect(() => {
    const wait = setTimeout(load, typed ? 300 : 0); // not on every key while typing
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);
  useEffect(() => { billService.filters().then(setOptions).catch(() => {}); }, []); // without it the lists only say "All"

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const pick = (label, k, list) => (
    <select aria-label={label} value={f[k]} onChange={set(k)} disabled={!!typed} style={{ ...input, opacity: typed ? 0.55 : 1 }}>
      {list.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select>
  );
  const t = totals;
  const numbers = t && !typed && state !== 'failed' && [
    ['Bills', t.bills, t.cancelled > 0 && `${t.cancelled} cancelled, not added`],
    ['Guests', t.guests || 'Not recorded', t.guests > 0 && t.noGuests > 0 && `Not recorded on ${t.noGuests} ${t.noGuests === 1 ? 'bill' : 'bills'}`],
    ['Sales', formatCurrency(t.sales)], ['GST in sales', formatCurrency(t.gst)], ['Discount', formatCurrency(t.discount)],
    ['Cash', formatCurrency(t.cash)], ['UPI', formatCurrency(t.upi)], ['Card', formatCurrency(t.card)],
    t.other > 0 && ['Other or not recorded', formatCurrency(t.other)],
  ].filter(Boolean);

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, marginBottom: 14 }}>
        <input aria-label="Search bill number" placeholder="Bill number" value={search} onChange={(e) => setSearch(e.target.value)} maxLength={30} style={input} />
        {pick('Dates', 'dates', Object.entries(DATES).map(([k, [name]]) => [k, name]))}
        {f.dates === 'pick' && !typed && <input type="date" aria-label="From" required max={f.to} value={f.from} onChange={(e) => e.target.value && set('from')(e)} style={input} />}
        {f.dates === 'pick' && !typed && <input type="date" aria-label="To" required min={f.from} value={f.to} onChange={(e) => e.target.value && set('to')(e)} style={input} />}
        {pick('Table', 'table', [['', 'All tables'], ...options.tables.map((n) => [n, `Table ${n}`])])}
        {pick('Paid by', 'mode', [['', 'All payments'], ...PAY_MODES, ['none', 'Not recorded']])}
        {pick('Staff', 'staff', [['', 'All staff'], ...options.staff.map((s) => [s._id, s.name])])}
        {pick('Paid or cancelled', 'show', Object.entries(SHOW))}
      </div>
      {numbers && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(max(150px, 22%), 1fr))', gap: 8, marginBottom: 14 }}>
          {numbers.map(([label, value, note]) => (
            <Card key={label} style={{ padding: '10px 14px' }}>
              <div style={quiet}>{label}</div>
              <div style={{ fontWeight: 700, fontSize: 18, color: C.ink, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
              {note && <div style={quiet}>{note}</div>}
            </Card>
          ))}
        </div>
      )}
      <Card style={{ padding: '6px 20px' }}>
        {state === 'ready' && !bills.length && <div style={{ ...quiet, padding: '14px 0' }}>{typed ? `No bill with number ${typed}.` : 'No bills here. Try other dates or filters.'}</div>}
        {bills.map((b, i) => (
          <button key={b._id} type="button" onClick={() => setOpen(b)} style={{ font: 'inherit', textAlign: 'left', width: '100%', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 16, padding: '12px 0', border: 0, borderTop: i ? `1px solid ${C.line}` : 0, color: C.ink }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 700 }}>Bill {no(b)}, {tableOf(b)}</span>
              <span style={{ ...quiet, display: 'block' }}>{b.fromOldOrders ? when(b.paidAt) : `Came ${new Date(b.orderedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}, paid ${when(b.paidAt)}`}, {modeOf(b)}{b.settledByName ? `, ${b.settledByName}` : ''}{b.guestPhone ? `, ${b.guestPhone}` : ''}{b.fromOldOrders ? '. Made from old orders' : ''}</span>
              {b.cancelled && <span style={{ display: 'block', color: C.accentInk, fontSize: 'var(--fs-13, 13px)', overflowWrap: 'anywhere' }}><b>Cancelled</b>: {b.cancelled.reason}</span>}
            </span>
            <span style={{ fontWeight: 700, textDecoration: b.cancelled ? 'line-through' : 'none' }}>{formatCurrency(b.payable)}</span>
          </button>
        ))}
        {state === 'loading' && <div style={{ ...quiet, padding: '14px 0' }}>Loading…</div>}
        {state === 'failed' && <Problem onRetry={() => load(bills.at(-1))}>Could not load the bills. Check the internet and try again.</Problem>}
      </Card>
      {state === 'ready' && more && <Btn style={{ marginTop: 14, minHeight: 44 }} onClick={() => load(bills.at(-1))}>Show older bills</Btn>}
      {open && <OneBill bill={open} onClose={() => setOpen(null)} onCancelled={() => { setOpen(null); load(); }} />}
    </div>
  );
}

// One bill in full, as it was on that day: print it again, send it, or cancel it.
function OneBill({ bill, onClose, onCancelled }) {
  const [cancelling, setCancelling] = useState(false);
  if (cancelling) return <CancelBill bill={bill} onClose={() => setCancelling(false)} onDone={onCancelled} />;
  const c = bill.cancelled;
  const paper = { ...bill, restaurant: bill.seller, date: bill.paidAt };
  const facts = [
    ['Came', when(bill.orderedAt)], bill.guestPhone && ['Mobile number', bill.guestPhone], ['Paid', bill.fromOldOrders ? 'Time not recorded' : when(bill.paidAt)], ['Paid by', modeOf(bill)], ['Guests', bill.guests || 'Not recorded'], ['Settled by', bill.settledByName || 'Not recorded'],
    bill.offlineNo && ['Number on paper bill', bill.offlineNo], bill.printedTotal !== undefined && ['Total on paper bill', formatCurrency(bill.printedTotal)],
    c && ['Cancelled', `${when(c.at)}, ${c.byName}`], c && ['After that', AFTER[c.after]], c && ['Reason', c.reason],
  ].filter(Boolean);
  return (
    <Modal title={`Bill ${no(bill)}`} onClose={onClose} width={400}>
      {bill.fromOldOrders && <div style={{ ...quiet, marginBottom: 12 }}>Made from old orders. The restaurant's name, address and GSTIN were copied when this record was made, so they may have been different on that day.</div>}
      <dl style={{ margin: '0 0 16px', display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 16px', color: C.ink }}>
        {facts.map(([k, v]) => [<dt key={k} style={quiet}>{k}</dt>, <dd key={`${k}v`} style={{ margin: 0, textAlign: 'right', overflowWrap: 'anywhere' }}>{v}</dd>])}
      </dl>
      <BillPrint bill={paper} mark={c ? 'CANCELLED' : 'DUPLICATE'} />
      {!c && <SendBill bill={paper} />}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
        <Btn kind="dark" onClick={() => printBill()} style={{ minHeight: 44, flex: 1 }}>Print again</Btn>
        {!c && <Btn kind="danger" onClick={() => setCancelling(true)} style={{ minHeight: 44 }}>Cancel bill</Btn>}
        <Btn onClick={onClose} style={{ minHeight: 44 }}>Close</Btn>
      </div>
    </Modal>
  );
}

function CancelBill({ bill, onClose, onDone }) {
  const [after, setAfter] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onDone(await billService.cancel(bill, { reason, after }));
    } catch (err) {
      setError(apiMessage(err, 'Could not cancel the bill. Check the internet and try again.'));
      setBusy(false);
    }
  }

  const choice = (value, title, text) => (
    <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: 12, marginBottom: 8, borderRadius: 10, border: `1.5px solid ${after === value ? C.ink : C.line}`, cursor: 'pointer', color: C.ink }}>
      <input type="radio" name="after" checked={after === value} onChange={() => setAfter(value)} style={{ marginTop: 3 }} />
      <span><b>{title}</b><br /><span style={quiet}>{text}</span></span>
    </label>
  );
  return (
    <Modal title={`Cancel bill ${no(bill)}, ${formatCurrency(bill.payable)}?`} onClose={busy ? undefined : onClose}>
      <form onSubmit={submit}>
        {choice('returned', 'Money returned', 'You gave the money back. The bill leaves your sales.')}
        {choice('again', 'Bill again', `The bill was wrong. Its orders go back to Payments, ${tableOf(bill)}, and get a new bill number.`)}
        <Field label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Wrong table" />
        <div style={{ ...quiet, marginBottom: 12 }}>This can't be undone. The bill stays in the list as Cancelled.</div>
        <ErrorText>{error}</ErrorText>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <Btn onClick={onClose} disabled={busy} style={{ minHeight: 44 }}>Keep bill</Btn>
          <Btn kind="primary" type="submit" disabled={busy || !after || reason.trim().length < 3} style={{ minHeight: 44 }}>{busy ? 'Cancelling…' : 'Cancel bill'}</Btn>
        </div>
      </form>
    </Modal>
  );
}
