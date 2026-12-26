import { useEffect, useState } from 'react';
import { D } from '../../components/tmc/Customer';
import { IconButton, StaffButton } from '../../components/tmc/Staff';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { AMBER, Empty, ErrorLine, Field, Fold, GREEN, Pill, RED, col, field, line, small } from '../../components/tmc/Admin';
import ingredientService, { qtyText, isLow, whatsappLink } from '../../services/ingredientService';
import { formatCurrency } from '../../utils/formatCurrency';
import { askBox } from '../../utils/askBox';
import { say } from '../../utils/say';
import { apiMessage } from '../../utils/apiMessage';

const when = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const total = (o, k) => o.items.reduce((s, i) => s + i[k] * (i.cost || 0), 0);
// Enough to reach 3 times the alert level, the same "full" as the stock bar.
const suggest = (i) => { const n = Math.ceil(i.alertAt * 3 - i.stock); return n > 0 ? qtyText(n) : ''; };
const rowsFor = (list) => list.map((i) => ({ id: i._id, qty: suggest(i) }));
const box = { border: `1px solid ${D.line}`, borderRadius: 14, padding: 14, ...col, gap: 10 };
const lineGrid = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 76px 44px', gap: 8, alignItems: 'center' };

// Order goods from a supplier: write the list, send it on WhatsApp, and tap Goods came to add it to the stock.
export function PurchaseOrders({ items, restaurantName, onReceived }) {
  const [orders, setOrders] = useState([]);
  const [draft, setDraft] = useState(null); // { name, phone, rows: [{ id, qty }] }
  const [coming, setComing] = useState(null); // { id, rows: [{ ingredient, qty, cost }] }
  const [past, setPast] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => ingredientService.orders().then(setOrders).catch(() => setError('Could not load purchase orders. Please reload the page.'));
  useEffect(() => {
    load();
  }, []);

  const low = items.filter(isLow);
  const suppliers = [...new Map(items.filter((i) => i.supplierName).map((i) => [i.supplierName, i.supplierPhone || ''])).entries()];
  const byId = Object.fromEntries(items.map((i) => [i._id, i]));
  const open = orders.filter((o) => o.status === 'open');
  const done = orders.filter((o) => o.status !== 'open');

  async function run(action, done) {
    setBusy(true);
    setError('');
    try {
      await action();
      say(done);
      await load();
      return true;
    } catch (err) {
      setError(apiMessage(err, 'Could not save. Please check the internet and try again.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  // Picking a saved supplier fills in the phone and their low items.
  function setName(name) {
    const phone = suppliers.find(([n]) => n === name)?.[1];
    if (phone === undefined) return setDraft({ ...draft, name });
    const theirs = low.filter((i) => i.supplierName === name);
    setDraft({ name, phone, rows: theirs.length ? rowsFor(theirs) : draft.rows });
  }
  const setRow = (k, change) => setDraft({ ...draft, rows: draft.rows.map((r, i) => (i === k ? { ...r, ...change } : r)) });
  const setCame = (k, change) => setComing({ ...coming, rows: coming.rows.map((r, i) => (i === k ? { ...r, ...change } : r)) });

  async function save(e) {
    e.preventDefault();
    if (await run(() => ingredientService.createOrder({ supplierName: draft.name, supplierPhone: draft.phone, items: draft.rows.map((r) => ({ ingredient: r.id, qty: Number(r.qty) })) }), 'Order saved')) setDraft(null);
  }
  async function receive(e) {
    e.preventDefault();
    if (await run(() => ingredientService.receiveOrder(coming.id, coming.rows.map((r) => ({ ...r, qty: Number(r.qty) || 0, cost: Number(r.cost) || 0 }))), 'Goods added to stock')) {
      setComing(null);
      onReceived();
    }
  }

  return (
    <Fold title={`Purchase orders${open.length ? ` (${open.length} open)` : ''}`} icon="received">
      {!draft && <div><StaffButton icon="add" disabled={!items.length} onClick={() => { setError(''); setDraft({ name: '', phone: '', rows: low.length ? rowsFor(low) : [{ id: '', qty: '' }] }); }}>New order</StaffButton></div>}
      {draft && (
        <form onSubmit={save} style={box}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', gap: 12 }}>
            <Field label="Supplier">
              <input list="po-suppliers" value={draft.name} maxLength={80} onChange={(e) => setName(e.target.value)} style={field} />
              <datalist id="po-suppliers">{suppliers.map(([n]) => <option key={n} value={n} />)}</datalist>
            </Field>
            <Field label="Supplier WhatsApp"><input type="tel" value={draft.phone} maxLength={20} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} style={field} /></Field>
          </div>
          {draft.rows.map((r, k) => (
            <div key={k} style={lineGrid}>
              <select required aria-label={`Ingredient ${k + 1}`} value={r.id} onChange={(e) => setRow(k, { id: e.target.value, qty: r.qty || (byId[e.target.value]?.alertAt ? suggest(byId[e.target.value]) : '') })} style={field}>
                <option value="">Choose ingredient</option>
                {items.map((i) => <option key={i._id} value={i._id} disabled={i._id !== r.id && draft.rows.some((x) => x.id === i._id)}>{i.name} ({i.unit})</option>)}
              </select>
              <input required type="number" min="0.001" step="any" inputMode="decimal" aria-label={`Quantity ${k + 1}`} placeholder={byId[r.id]?.unit || 'How much'} value={r.qty} onChange={(e) => setRow(k, { qty: e.target.value })} style={field} />
              <IconButton icon="close" label={`Remove line ${k + 1}`} color={RED} disabled={draft.rows.length === 1} onClick={() => setDraft({ ...draft, rows: draft.rows.filter((_, i) => i !== k) })} />
            </div>
          ))}
          <div style={{ ...line, justifyContent: 'space-between' }}>
            <StaffButton kind="quiet" icon="add" onClick={() => setDraft({ ...draft, rows: [...draft.rows, { id: '', qty: '' }] })}>Add ingredient</StaffButton>
            <b style={{ fontWeight: 700 }}>About {formatCurrency(draft.rows.reduce((s, r) => s + (Number(r.qty) || 0) * (byId[r.id]?.cost || 0), 0))}</b>
          </div>
          <div style={line}>
            <StaffButton type="submit" icon="yes" disabled={busy}>{busy ? 'Saving…' : 'Save order'}</StaffButton>
            <StaffButton kind="second" onClick={() => { setDraft(null); setError(''); }}>Cancel</StaffButton>
          </div>
        </form>
      )}
      <ErrorLine>{error}</ErrorLine>

      {!open.length && !draft && <Empty>No open orders. Make one, send it on WhatsApp, and tap "Goods came" when it arrives.</Empty>}
      {open.map((o) => (
        <div key={o._id} style={box}>
          <div style={{ ...line, justifyContent: 'space-between' }}>
            <span style={col}>
              <b style={{ fontWeight: 700 }}>{o.supplierName || 'No supplier name'}</b>
              <span style={small}>{when(o.createdAt)}{o.by ? `, ${o.by}` : ''}, about {formatCurrency(total(o, 'qty'))}</span>
            </span>
            <Pill icon="time" color={AMBER} background="var(--brass-light, #F9E7C3)">Waiting</Pill>
          </div>
          {coming?.id === o._id ? (
            <form onSubmit={receive} style={{ ...col, gap: 10 }}>
              <span style={small}>Change what is different. Put 0 if it did not come.</span>
              {o.items.map((i, k) => (
                <div key={i.ingredient} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  <Field label={`${i.name} (${i.unit})`}><input required type="number" min="0" step="any" inputMode="decimal" value={coming.rows[k].qty} onChange={(e) => setCame(k, { qty: e.target.value })} style={field} /></Field>
                  <Field label={`₹ per ${i.unit}`}><input type="number" min="0" step="any" inputMode="decimal" value={coming.rows[k].cost} onChange={(e) => setCame(k, { cost: e.target.value })} style={field} /></Field>
                </div>
              ))}
              <div style={line}>
                <StaffButton type="submit" icon="yes" disabled={busy}>{busy ? 'Saving…' : 'Add to stock'}</StaffButton>
                <StaffButton kind="second" onClick={() => setComing(null)}>Back</StaffButton>
              </div>
            </form>
          ) : (
            <>
              <span>{o.items.map((i) => `${i.name} ${qtyText(i.qty)} ${i.unit}`).join(', ')}</span>
              <div style={{ ...line, gap: 8 }}>
                <StaffButton icon="received" onClick={() => { setError(''); setComing({ id: o._id, rows: o.items.map((i) => ({ ingredient: i.ingredient, qty: qtyText(i.qty), cost: i.cost || '' })) }); }}>Goods came</StaffButton>
                {o.supplierPhone && (
                  <a href={whatsappLink(o.supplierPhone, o.supplierName, o.items, restaurantName)} target="_blank" rel="noreferrer" style={{ minHeight: 44, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', borderRadius: 12, fontWeight: 600, color: GREEN, border: `1.5px solid ${D.line}`, textDecoration: 'none' }}>
                    <TmcIcon name="whatsapp" size={19} />WhatsApp
                  </a>
                )}
                <StaffButton kind="quiet" icon="close" disabled={busy} onClick={async () => (await askBox({ title: 'Cancel this order?', text: 'The supplier is not told.', ok: 'Cancel the order' })) && run(() => ingredientService.cancelOrder(o._id), 'Order cancelled')}>Cancel order</StaffButton>
              </div>
            </>
          )}
        </div>
      ))}

      {past && done.map((o) => (
        <div key={o._id} style={{ ...col, borderTop: `1px solid ${D.line}`, paddingTop: 10 }}>
          <span style={{ ...line, justifyContent: 'space-between' }}>
            <b style={{ fontWeight: 600 }}>{o.supplierName || 'No supplier name'}, {when(o.closedAt || o.createdAt)}</b>
            {o.status === 'received' ? <Pill icon="yes" color={GREEN}>Received {formatCurrency(total(o, 'received'))}</Pill> : <Pill icon="close" color={RED}>Cancelled</Pill>}
          </span>
          <span style={small}>{o.items.map((i) => `${i.name} ${qtyText(o.status === 'received' ? i.received : i.qty)}${o.status === 'received' && i.received !== i.qty ? ` of ${qtyText(i.qty)}` : ''} ${i.unit}`).join(', ')}</span>
        </div>
      ))}
      {done.length > 0 && <StaffButton kind="quiet" icon={past ? 'less' : 'open-list'} style={{ alignSelf: 'flex-start' }} onClick={() => setPast(!past)}>{past ? 'Hide past orders' : `Past orders (${done.length})`}</StaffButton>}
    </Fold>
  );
}
