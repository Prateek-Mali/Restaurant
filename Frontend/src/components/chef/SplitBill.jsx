import { useState } from 'react';
import { formatCurrency } from '../../utils/formatCurrency';
import { PAY_MODES } from '../../utils/payment';
import { Btn, C, ErrorText, Modal } from '../../pages/super/ui';

const paise = (v) => Math.round(Number(v) * 100) || 0;
const quiet = { color: C.muted, fontSize: 'var(--fs-13, 13px)' };
const line = { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', color: C.ink };
const box = { font: 'inherit', fontSize: 16, minHeight: 44, width: 84, flexShrink: 0, boxSizing: 'border-box', padding: '0 10px', borderRadius: 10, border: `1.5px solid ${C.line}`, color: C.ink };

// One bill paid in more than one way (part cash, part UPI, or equal shares), and/or only some dishes of a table.
// billOf(orders): the page's own sum for these orders, with the discount. orders: the ticked ones.
// onPay({ orders, payments, dishes }): dishes is only there when friends pay for their own dishes.
export function SplitBill({ tab, orders, billOf, needsInternet, busy, error, onPay, onClose }) {
  const [byDish, setByDish] = useState(false);
  const [take, setTake] = useState({}); // "order id|line" → how many are paid now
  const [rows, setRows] = useState([{ mode: 'cash', amount: '' }, { mode: 'upi' }]); // the last one is always the rest, so the parts always fit

  const counts = (o) => o.items.map((l, i) => Math.min(take[`${o._id}|${i}`] || 0, l.quantity)); // the table may have changed meanwhile
  const picked = tab.orders.filter((o) => counts(o).some(Boolean));
  const paying = byDish ? picked.map((o) => ({ ...o, totalAmount: o.items.reduce((s, l, i) => s + l.price * counts(o)[i], 0) })) : orders;
  const b = billOf(paying);
  const due = paise(b.payable);
  const amounts = rows.slice(0, -1).map((r) => paise(r.amount));
  amounts.push(due - amounts.reduce((s, a) => s + a, 0));
  const ready = paying.length > 0 && rows.every((r, i) => r.mode && (amounts[i] > 0 || (rows.length === 1 && due === 0)));

  const setRow = (i, patch) => setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const share = (n) => setRows(Array.from({ length: n }, (_, i) => ({ mode: rows[i]?.mode, amount: String(Math.floor(due / n) / 100) })));
  const choose = (dish) => { setByDish(dish); setRows(dish ? [{}] : [{ mode: 'cash', amount: '' }, { mode: 'upi' }]); };
  const step = (o, i, by) => {
    const key = `${o._id}|${i}`;
    setTake({ ...take, [key]: Math.max(0, Math.min(o.items[i].quantity, (take[key] || 0) + by)) });
  };
  const pay = () => onPay({
    orders: paying,
    payments: rows.map((r, i) => ({ mode: r.mode, amount: amounts[i] / 100 })),
    dishes: byDish ? picked.map((o) => ({ id: o._id, total: o.totalAmount, take: counts(o) })) : undefined,
  });

  const toggle = (dish, name) => <Btn kind={byDish === dish ? 'dark' : 'ghost'} aria-pressed={byDish === dish} disabled={busy || (dish && needsInternet)} onClick={() => choose(dish)} style={{ minHeight: 44, flex: 1 }}>{name}</Btn>;
  const round = { width: 44, minHeight: 44, padding: 0, fontSize: 20 };
  return (
    <Modal title={`Split bill, Table ${tab.table.tableNumber}`} onClose={busy ? undefined : onClose}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>{toggle(false, 'Whole bill')}{toggle(true, 'Choose dishes')}</div>
      <div style={{ ...quiet, marginBottom: 12 }}>
        {needsInternet ? 'Choosing dishes needs internet. You can still split the payment of the whole bill.' : byDish ? 'Pick the dishes this person pays for. They get their own bill number, and the rest stays open.' : 'One bill, paid in more than one way.'}
      </div>

      {byDish && tab.orders.flatMap((o) => o.items.map((l, i) => {
        const n = counts(o)[i];
        return (
          <div key={`${o._id}|${i}`} style={{ ...line, borderBottom: `1px solid ${C.line}` }}>
            <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{l.name}<span style={{ ...quiet, display: 'block' }}>{formatCurrency(l.price)} each</span></span>
            <Btn aria-label={`One less ${l.name}`} disabled={busy || !n} onClick={() => step(o, i, -1)} style={round}>−</Btn>
            <span aria-live="polite" style={{ minWidth: 48, textAlign: 'center', fontWeight: 700 }}>{n} of {l.quantity}</span>
            <Btn aria-label={`One more ${l.name}`} disabled={busy || n >= l.quantity} onClick={() => step(o, i, 1)} style={round}>+</Btn>
          </div>
        );
      }))}
      {byDish && picked.some((o) => ['placed', 'preparing'].includes(o.status)) && <div style={{ ...quiet, color: C.warnInk, paddingTop: 8 }}>Some of these are still cooking. Paid dishes leave the kitchen screen.</div>}

      <div style={{ ...line, justifyContent: 'space-between', fontWeight: 800, fontSize: 18, paddingTop: 12 }}><span>To pay now</span><span>{formatCurrency(b.payable)}</span></div>
      {b.off > 0 && <div style={quiet}>{formatCurrency(b.total)} − {formatCurrency(b.off)} discount</div>}

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, margin: '10px 0' }}>
        <span style={quiet}>Equal parts:</span>
        {[2, 3, 4, 5].map((n) => <Btn key={n} aria-label={`${n} equal parts`} disabled={busy || due < n} onClick={() => share(n)} style={{ minHeight: 44, minWidth: 44, padding: 0 }}>{n}</Btn>)}
      </div>
      {rows.map((r, i) => {
        const last = i === rows.length - 1;
        return (
          <div key={i} style={{ ...line, gap: 6 }}>
            {last ? <b style={{ width: 84, flexShrink: 0, overflowWrap: 'anywhere', color: amounts[i] < 0 ? C.accentInk : C.ink }}>{formatCurrency(amounts[i] / 100)}</b>
              : <input type="number" inputMode="decimal" min="0" step="any" placeholder="₹" aria-label={`Amount ${i + 1}`} value={r.amount} disabled={busy} onChange={(e) => setRow(i, { amount: e.target.value })} style={box} />}
            <span style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(64px, 1fr))', gap: 6, flex: 1, minWidth: 0 }}>
              {PAY_MODES.map(([m, name]) => <Btn key={m} kind={r.mode === m ? 'dark' : 'ghost'} aria-label={`Part ${i + 1}: ${name}`} aria-pressed={r.mode === m} disabled={busy} onClick={() => setRow(i, { mode: m })} style={{ minHeight: 44, padding: '0 4px' }}>{name}</Btn>)}
            </span>
            {rows.length > 1 && <Btn aria-label={`Remove part ${i + 1}`} disabled={busy} onClick={() => setRows(rows.filter((_, n) => n !== i))} style={{ ...round, width: 28, border: 'none' }}>×</Btn>}
          </div>
        );
      })}
      {rows.length < 20 && <Btn disabled={busy} onClick={() => setRows([...rows.slice(0, -1), { ...rows.at(-1), amount: '' }, {}])} style={{ minHeight: 44, margin: '4px 0 12px' }}>+ Another way to pay</Btn>}
      {amounts.at(-1) < 0 && <ErrorText>The parts are more than the bill.</ErrorText>}
      <ErrorText>{error}</ErrorText>
      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
        <Btn onClick={onClose} disabled={busy} style={{ minHeight: 48 }}>Close</Btn>
        <Btn kind="dark" onClick={pay} disabled={busy || !ready || (byDish && needsInternet)} style={{ minHeight: 48, flex: 1, fontSize: 16 }}>{busy ? 'Saving…' : `Mark ${formatCurrency(b.payable)} as paid`}</Btn>
      </div>
    </Modal>
  );
}
