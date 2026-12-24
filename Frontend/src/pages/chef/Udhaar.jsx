import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import udhaarService from '../../services/udhaarService';
import { Problem } from '../../components/Problem';
import { useAction } from '../../hooks/useAction';
import { useAuth } from '../../hooks/useAuth';
import { formatCurrency } from '../../utils/formatCurrency';
import { newId } from '../../utils/offlineOrders';
import { paidByText, PAID_MODES } from '../../utils/payment';
import { waUrl } from '../../utils/whatsapp';
import { Btn, C, Card, Field, Modal, PageTitle } from '../super/ui';

const quiet = { color: C.muted, fontSize: 'var(--fs-13, 13px)' };
const line = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderTop: `1px solid ${C.line}`, color: C.ink };
const tall = { minHeight: 44 };
const stamp = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const owes = (c) => (c.due > 0 ? formatCurrency(c.due) : c.due < 0 ? `You owe ${formatCurrency(-c.due)}` : 'All paid');

// The udhaar (credit) book: who still has to pay, and how much. Admin and cashier.
export function Udhaar() {
  const { user } = useAuth();
  const inAdmin = useLocation().pathname.startsWith('/admin'); // the admin frame has its own margins
  const [people, setPeople] = useState(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(null); // id of the customer on screen
  const [adding, setAdding] = useState(false);

  function load() {
    setFailed(false);
    return udhaarService.list().then(setPeople).catch(() => setFailed(true));
  }
  useEffect(() => { load(); }, []);

  const q = search.trim().toLowerCase();
  const shown = (people || []).filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q));
  const owing = (people || []).filter((c) => c.due > 0);
  return (
    <div style={{ maxWidth: 760, ...(!inAdmin && { margin: '0 auto', padding: '20px clamp(14px, 4vw, 24px) 28px' }) }}>
      <PageTitle title="Udhaar" subtitle="Who pays later, and how much." action={<Btn kind="dark" onClick={() => setAdding(true)} style={{ ...tall, flexShrink: 0 }}>+ Customer</Btn>} />
      {failed && <Problem onRetry={load}>Could not load the udhaar book. Check the internet and try again.</Problem>}
      {people && (
        <Card style={{ marginBottom: 14, color: C.ink }}>
          <div style={quiet}>Still to come</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{formatCurrency(owing.reduce((sum, c) => sum + c.due, 0))}</div>
          <div style={quiet}>{owing.length ? `from ${owing.length} ${owing.length === 1 ? 'customer' : 'customers'}` : 'Nobody has to pay'}</div>
        </Card>
      )}
      {!people && !failed && <Card><span style={quiet}>Loading…</span></Card>}
      {people?.length === 0 && <Card><span style={{ color: C.ink }}>The book is empty. When a customer wants to pay later, pick <b>Udhaar</b> on their bill in Payments, or add them here.</span></Card>}
      {people?.length > 0 && (
        <Card>
          <Field label="Find by name or number" value={search} maxLength={60} onChange={(e) => setSearch(e.target.value)} />
          {!shown.length && <span style={quiet}>Nobody found.</span>}
          {shown.map((c) => (
            <button key={c._id} type="button" onClick={() => setOpen(c._id)} style={{ ...line, font: 'inherit', width: '100%', minHeight: 56, border: 0, borderTop: `1px solid ${C.line}`, background: 'none', textAlign: 'left', cursor: 'pointer' }}>
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}><b>{c.name}</b><span style={{ ...quiet, display: 'block' }}>{[c.phone, c.last && `last bill ${stamp(c.last)}`].filter(Boolean).join(', ')}</span></span>
              <b style={{ flexShrink: 0, color: c.due > 0 ? C.accentInk : C.muted }}>{owes(c)}</b>
            </button>
          ))}
        </Card>
      )}
      {open && <OneCustomer id={open} admin={user.role === 'admin'} restaurant={user.restaurant.name} onChanged={load} onClose={() => setOpen(null)} />}
      {adding && <CustomerForm admin={user.role === 'admin'} onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
    </div>
  );
}

// One customer: take money, remind on WhatsApp, and every bill and payment.
function OneCustomer({ id, admin, restaurant, onChanged, onClose }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState('');
  const [editing, setEditing] = useState(false);
  const sending = useRef(newId()); // the same id until it is saved, so a second try never counts twice
  const { run, busy, problem } = useAction();

  function load() {
    setFailed(false);
    return udhaarService.one(id).then(setData).catch(() => setFailed(true));
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const again = () => { load(); onChanged(); };

  const c = data?.customer;
  if (editing) return <CustomerForm admin={admin} customer={c} onClose={() => setEditing(false)} onDone={() => { setEditing(false); again(); }} />;

  async function pay(e) {
    e.preventDefault();
    if (!(await run(() => udhaarService.pay(id, { amount: Number(amount), mode, clientId: sending.current }), 'Could not save this payment.'))) return;
    sending.current = newId();
    setAmount('');
    setMode('');
    again();
  }
  async function undo(p) {
    if (!window.confirm(`Delete the payment of ${formatCurrency(p.amount)}? ${c.name} will owe it again.`)) return;
    if (await run(() => udhaarService.deletePayment(p._id), 'Could not delete this payment.')) again();
  }
  async function remove() {
    if (!window.confirm(`Remove ${c.name} from the udhaar book?`)) return;
    if (await run(() => udhaarService.remove(id), 'Could not remove this customer.')) { onChanged(); onClose(); }
  }
  const remind = () => window.open(waUrl(c.phone, `Hello ${c.name}, ${formatCurrency(c.due)} is still to be paid at ${restaurant}. Please pay when you can. Thank you!`), '_blank', 'noopener');

  const history = data && [
    ...data.bills.map((b) => ({ key: b._id, at: b.paidAt, text: `Bill ${b.billNo}${b.cancelled ? ' (cancelled)' : ''}`, amount: b.udhaar.amount, off: !!b.cancelled })),
    ...data.payments.map((p) => ({ key: p._id, at: p.at, text: `Paid by ${paidByText({ payMode: p.mode })}`, by: p.by, amount: -p.amount, p })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  return (
    <Modal title={c ? c.name : 'Udhaar'} onClose={busy() ? undefined : onClose}>
      {problem}
      {failed && <Problem onRetry={load}>Could not load this customer. Check the internet and try again.</Problem>}
      {!data && !failed && <div style={{ ...quiet, marginBottom: 12 }}>Loading…</div>}
      {data && (
        <>
          <div style={{ color: C.ink, marginBottom: 14 }}>
            <div style={{ fontSize: 28, fontWeight: 700, color: c.due > 0 ? C.accentInk : C.ink }}>{owes(c)}</div>
            <div style={quiet}>{c.due < 0 ? 'They paid for a bill that was cancelled later.' : c.phone || 'No mobile number'}</div>
          </div>
          {c.due > 0 && (
            <form onSubmit={pay} style={{ borderTop: `1px solid ${C.line}`, paddingTop: 14, marginBottom: 14 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'end' }}>
                <div style={{ flex: 1, minWidth: 0 }}><Field label="Money received" type="number" inputMode="decimal" min="0.01" max={c.due} step="0.01" required placeholder="₹" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
                <Btn onClick={() => setAmount(String(c.due))} style={{ ...tall, marginBottom: 14 }}>All</Btn>
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                {PAID_MODES.map(([m, name]) => <Btn key={m} kind={mode === m ? 'dark' : 'ghost'} aria-pressed={mode === m} onClick={() => setMode(m)} style={{ ...tall, flex: 1 }}>{name}</Btn>)}
              </div>
              <Btn kind="primary" type="submit" disabled={busy() || !mode || !(Number(amount) > 0)} style={{ width: '100%', minHeight: 48 }}>{busy() ? 'Saving…' : 'Save payment'}</Btn>
            </form>
          )}
          <div style={{ color: C.ink, fontWeight: 700, marginBottom: 6 }}>Bills and payments</div>
          {!history.length && !c.oldDue && <div style={quiet}>Nothing yet.</div>}
          {history.map((h) => (
            <div key={h.key} style={{ ...line, opacity: h.off ? 0.6 : 1 }}>
              <span style={{ minWidth: 0 }}>{h.text}<span style={{ ...quiet, display: 'block' }}>{stamp(h.at)}{h.by ? `, ${h.by}` : ''}</span></span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <b style={{ color: h.amount < 0 ? C.good : C.ink, textDecoration: h.off ? 'line-through' : 'none' }}>{h.amount < 0 ? '− ' : ''}{formatCurrency(Math.abs(h.amount))}</b>
                {admin && h.p && <Btn kind="danger" aria-label={`Delete payment of ${formatCurrency(h.p.amount)}`} disabled={busy()} onClick={() => undo(h.p)} style={{ ...tall, padding: '0 12px' }}>Delete</Btn>}
              </span>
            </div>
          ))}
          {c.oldDue > 0 && <div style={line}><span>Old udhaar, before this app</span><b>{formatCurrency(c.oldDue)}</b></div>}
        </>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
        <Btn onClick={onClose} disabled={busy()} style={{ ...tall, flex: 1 }}>Close</Btn>
        {c?.due > 0 && c.phone && <Btn onClick={remind} style={{ ...tall, flex: 1 }}>Remind on WhatsApp</Btn>}
        {admin && c && <Btn onClick={() => setEditing(true)} disabled={busy()} style={{ ...tall, flex: 1 }}>Edit</Btn>}
        {admin && c && !c.due && <Btn kind="danger" onClick={remove} disabled={busy()} style={{ ...tall, flex: 1 }}>Remove</Btn>}
      </div>
    </Modal>
  );
}

// Add or change a customer. Only an admin can write what was owed in the paper book.
function CustomerForm({ admin, customer, onClose, onDone }) {
  const [form, setForm] = useState({ name: customer?.name || '', phone: customer?.phone || '', oldDue: String(customer?.oldDue || '') });
  const { run, busy, problem } = useAction();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  async function save(e) {
    e.preventDefault();
    const body = { name: form.name, phone: form.phone, ...(admin && { oldDue: Number(form.oldDue || 0) }) };
    if (await run(() => (customer ? udhaarService.change(customer._id, body) : udhaarService.add(body)), 'Could not save this customer.')) onDone();
  }
  return (
    <Modal title={customer ? `Edit ${customer.name}` : 'New udhaar customer'} onClose={busy() ? undefined : onClose}>
      {problem}
      <form onSubmit={save}>
        <Field label="Name" autoFocus required maxLength={60} value={form.name} onChange={set('name')} />
        <Field label="Mobile number (optional)" type="tel" inputMode="tel" autoComplete="off" maxLength={20} value={form.phone} onChange={set('phone')} hint="Lets you send a WhatsApp reminder" />
        {admin && <Field label="Old udhaar from your paper book (optional)" type="number" inputMode="decimal" min="0" max="10000000" step="0.01" placeholder="₹0" value={form.oldDue} onChange={set('oldDue')} />}
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn onClick={onClose} disabled={busy()} style={{ minHeight: 48 }}>Cancel</Btn>
          <Btn kind="dark" type="submit" disabled={busy() || form.name.trim().length < 2} style={{ minHeight: 48, flex: 1 }}>{busy() ? 'Saving…' : 'Save'}</Btn>
        </div>
      </form>
    </Modal>
  );
}
