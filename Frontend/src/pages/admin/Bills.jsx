import { useEffect, useState } from 'react';
import billService from '../../services/billService';
import { Problem } from '../../components/Problem';
import { apiMessage } from '../../utils/apiMessage';
import { formatCurrency } from '../../utils/formatCurrency';
import { Btn, C, Card, ErrorText, Field, Modal, PageTitle } from '../super/ui';

const MODE = { cash: 'Cash', upi: 'UPI', card: 'Card' };
const AFTER = { returned: 'Money returned', again: 'Billed again' };
const no = (b) => String(b.billNo).padStart(4, '0');
const when = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const quiet = { color: C.muted, fontSize: 'var(--fs-13, 13px)' };

// Every bill, newest first. A bill can't be edited or deleted, only cancelled with a reason.
export function Bills() {
  const [bills, setBills] = useState([]);
  const [more, setMore] = useState(true);
  const [state, setState] = useState('loading'); // 'loading' | 'failed' | 'ready'
  const [cancelling, setCancelling] = useState(null);

  function load(before) {
    setState('loading');
    billService.list(before)
      .then((d) => { setBills((b) => (before ? [...b, ...d.bills] : d.bills)); setMore(d.more); setState('ready'); })
      .catch(() => setState('failed'));
  }
  useEffect(() => load(), []);

  return (
    <div>
      <PageTitle title="Bills" subtitle="Every paid bill, newest first. A bill can't be changed or deleted, only cancelled." />
      <Card style={{ padding: '6px 20px' }}>
        {state === 'ready' && !bills.length && <div style={{ ...quiet, padding: '14px 0' }}>No bills yet. The next bill that is paid shows here.</div>}
        {bills.map((b, i) => (
          <div key={b._id} style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 16px', padding: '12px 0', borderTop: i ? `1px solid ${C.line}` : 0, color: C.ink }}>
            <div style={{ flex: '1 1 190px', minWidth: 0 }}>
              <div style={{ fontWeight: 700 }}>Bill {no(b)}, Table {b.tableNumber}</div>
              <div style={quiet}>{when(b.paidAt)}, {MODE[b.payMode] || b.payMode}{b.settledByName ? `, ${b.settledByName}` : ''}</div>
              {b.cancelled && <div style={{ color: C.accentInk, fontSize: 'var(--fs-13, 13px)', overflowWrap: 'anywhere' }}><b>Cancelled</b> by {b.cancelled.byName}, {when(b.cancelled.at)}. {AFTER[b.cancelled.after]}. Reason: {b.cancelled.reason}</div>}
            </div>
            <div style={{ fontWeight: 700, textDecoration: b.cancelled ? 'line-through' : 'none' }}>{formatCurrency(b.payable)}</div>
            {!b.cancelled && <Btn kind="danger" style={{ minHeight: 44 }} onClick={() => setCancelling(b)}>Cancel bill</Btn>}
          </div>
        ))}
        {state === 'loading' && <div style={{ ...quiet, padding: '14px 0' }}>Loading…</div>}
        {state === 'failed' && <Problem onRetry={() => load(bills.at(-1)?.billNo)}>Could not load the bills. Check the internet and try again.</Problem>}
      </Card>
      {state === 'ready' && more && <Btn style={{ marginTop: 14, minHeight: 44 }} onClick={() => load(bills.at(-1).billNo)}>Show older bills</Btn>}
      {cancelling && (
        <CancelBill
          bill={cancelling}
          onClose={() => setCancelling(null)}
          onDone={(done) => { setBills((l) => l.map((b) => (b._id === done._id ? done : b))); setCancelling(null); }}
        />
      )}
    </div>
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
      onDone(await billService.cancel(bill.billNo, { reason, after }));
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
        {choice('again', 'Bill again', `The bill was wrong. Its orders go back to Payments, Table ${bill.tableNumber}, and get a new bill number.`)}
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
