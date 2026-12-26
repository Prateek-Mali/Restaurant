import { useRef, useState } from 'react';
import { D, bare } from '../../components/tmc/Customer';
import { IconButton, StaffButton } from '../../components/tmc/Staff';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { AMBER, Empty, Field, GREEN, IconBox, PageHead, Panel, Pill, RED, Segments, Table, col, field, line, page, small, td } from '../../components/tmc/Admin';
import { expiry, shelfOf, qtyText, isLow, whatsappLink } from '../../services/ingredientService';
import { PurchaseOrders } from './PurchaseOrders';
import { formatCurrency } from '../../utils/formatCurrency';

const KIND = {
  received: { icon: 'received', color: GREEN, word: 'Received' },
  waste: { icon: 'delete', color: RED, word: 'Wasted' },
  count: { icon: 'count-stock', color: D.ink, word: 'Counted' },
};
export const logMoney = (l) => Math.abs(l.qty) * (l.cost || 0);
export const change = (l) => `${l.type === 'received' || (l.type === 'count' && l.qty > 0) ? '+' : '−'}${qtyText(Math.abs(l.qty))} ${l.unit}`;
const when = (d) => new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const waButton = { ...bare, width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, flexShrink: 0, color: GREEN, background: D.soft };

// Ingredients & stock screen of the 2nd design. Ingredients.jsx holds the data and the saving.
export function StockTmc({ items, history, days, setDays, units, form, set, editingId, problem, busy, restaurantName, onSave, onStartDates, onEdit, onCancelEdit, onReceived, onWaste, onCount, onRemove, low, bySupplier, onReload }) {
  const [open, setOpen] = useState(false); // the add form
  const [all, setAll] = useState(false); // full history
  const card = useRef(null);
  const showForm = open || !!editingId;
  const list = items || [];
  const noDate = list.filter((i) => i.stock > 0 && !i.useBy && shelfOf(i));
  const soon = list.filter((i) => expiry(i)).sort((a, b) => (a.useBy < b.useBy ? -1 : 1));
  const editing = list.find((i) => i._id === editingId);
  const sum = (f) => formatCurrency(history.filter(f).reduce((s, l) => s + logMoney(l), 0));

  return (
    <div style={page}>
      {problem}
      <PageHead title="Ingredients & stock" sub="Goes down by itself when dishes are cooked">
        <StaffButton icon="add" onClick={() => { onCancelEdit(); setOpen(true); setTimeout(() => card.current?.querySelector('input')?.focus()); }}>Add ingredient</StaffButton>
      </PageHead>

      {showForm && (
        <Panel title={editingId ? `Edit ${form.name}` : 'Add ingredient'} icon="stock">
          <form
            ref={card}
            onSubmit={async (e) => {
              e.preventDefault();
              if (await onSave()) setOpen(false);
            }}
            style={{ ...col, gap: 14 }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              <Field label="Name"><input required placeholder="Paneer" value={form.name} onChange={set('name')} style={field} /></Field>
              <Field label="Counted in"><select value={form.unit} onChange={set('unit')} style={field}>{units.map((u) => <option key={u}>{u}</option>)}</select></Field>
              <Field label="In stock now"><input type="number" min="0" step="any" value={form.stock} onChange={set('stock')} style={field} /></Field>
              <Field label="Alert at"><input type="number" min="0" step="any" value={form.alertAt} onChange={set('alertAt')} style={field} /></Field>
              <Field label={`Cost (₹ per ${form.unit})`}><input type="number" min="0" step="any" value={form.cost} onChange={set('cost')} style={field} /></Field>
              <Field label="Keeps how many days"><input type="number" min="0" max="3650" step="1" placeholder={`Empty = usual${editingId ? `, ${editing?.usualDays ?? 'not known'}` : ''}`} value={form.shelfDays} onChange={set('shelfDays')} style={field} /></Field>
              <Field label="Use before (can be empty)"><input type="date" value={form.useBy} onChange={set('useBy')} style={field} /></Field>
              <Field label="Supplier"><input value={form.supplierName} onChange={set('supplierName')} style={field} /></Field>
              <Field label="Supplier WhatsApp"><input type="tel" value={form.supplierPhone} onChange={set('supplierPhone')} style={field} /></Field>
            </div>
            {editing?.usualDays > 0 && <span style={small}>{editing.name} usually keeps {editing.usualDays} days (from {editing.usualFrom}). The date on the packet always wins.</span>}
            <div style={line}>
              <StaffButton type="submit" icon="yes" disabled={busy()} style={{ minWidth: 160 }}>Save</StaffButton>
              <StaffButton kind="second" onClick={() => { onCancelEdit(); setOpen(false); }}>Cancel</StaffButton>
            </div>
          </form>
        </Panel>
      )}

      <Panel title="Purchase and waste history" icon="time" right={<Segments options={[[7, '7 days'], [30, '30 days'], [90, '90 days']]} value={days} onChange={setDays} />}>
        <div style={{ ...line, gap: 8 }}>
          <Pill icon="received" color={GREEN}>Bought {sum((l) => l.type === 'received')}</Pill>
          <Pill icon="delete" color={RED}>Wasted {sum((l) => l.type === 'waste')}</Pill>
          <Pill icon="count-stock" color={AMBER}>Missing at count {sum((l) => l.type === 'count' && l.qty < 0)}</Pill>
        </div>
        {!history.length && <Empty>Nothing yet. Received, waste and counts show up here.</Empty>}
        {!all && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: 14 }}>
            {history.slice(0, 3).map((l) => (
              <div key={l._id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <IconBox icon={KIND[l.type].icon} color={KIND[l.type].color} />
                <span style={col}>
                  <span style={{ fontWeight: 600 }}>{l.name} {change(l)}</span>
                  <span style={small}>{KIND[l.type].word}{l.note ? `: ${l.note}` : ''}, {when(l.createdAt)}</span>
                </span>
              </div>
            ))}
          </div>
        )}
        {all && history.length > 0 && (
          <Table bare cols={[['When', '20%'], ['What', '15%'], ['Ingredient', '18%'], ['Quantity', '13%'], ['Money', '11%'], ['Note', '13%'], ['By', '10%']]}>
            {history.map((l) => (
              <tr key={l._id}>
                <td style={td}>{when(l.createdAt)}</td>
                <td style={{ ...td, fontWeight: 600, color: KIND[l.type].color }}>{KIND[l.type].word}</td>
                <td style={td}>{l.name}</td>
                <td style={td}>{change(l)}</td>
                <td style={td}>{formatCurrency(logMoney(l))}</td>
                <td style={{ ...td, color: D.mut }}>{l.note || '–'}</td>
                <td style={{ ...td, color: D.mut }}>{l.by || '–'}</td>
              </tr>
            ))}
          </Table>
        )}
        {history.length > 3 && <StaffButton kind="quiet" icon={all ? 'less' : 'open-list'} style={{ alignSelf: 'flex-start' }} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${history.length}`}</StaffButton>}
      </Panel>

      <PurchaseOrders items={list} restaurantName={restaurantName} onReceived={onReload} />

      {noDate.length > 0 && (
        <div style={{ ...line, gap: 12 }}>
          <span style={{ flex: '1 1 260px' }}>{noDate.length} products in stock have no use-before date, so nothing warns you when they expire. New stock gets its date by itself.</span>
          <StaffButton kind="second" icon="time" disabled={busy()} onClick={onStartDates}>Start dates from today</StaffButton>
        </div>
      )}

      {soon.length > 0 && (
        <div style={{ ...line, gap: 8 }}>
          <b style={{ fontWeight: 700, marginRight: 4 }}>Use first</b>
          {soon.map((i) => <Pill key={i._id} icon="time" color={expiry(i).late ? RED : AMBER} background="var(--brass-light, #F9E7C3)">{i.name}, {expiry(i).text}</Pill>)}
        </div>
      )}

      {low.length > 0 && (
        <div style={{ ...line, gap: 8 }}>
          <b style={{ fontWeight: 700, marginRight: 4 }}>Buy soon</b>
          {low.map((i) => <Pill key={i._id} icon="problem" color={AMBER} background="var(--brass-light, #F9E7C3)">{i.name}, {qtyText(i.stock)} {i.unit}</Pill>)}
          {Object.entries(bySupplier).map(([phone, s]) => (
            <a key={phone} href={whatsappLink(phone, s.name, s.items, restaurantName)} target="_blank" rel="noreferrer" style={{ minHeight: 44, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', borderRadius: 12, fontWeight: 600, color: GREEN, border: `1.5px solid ${D.line}`, background: '#FFFFFF', textDecoration: 'none' }}>
              <TmcIcon name="whatsapp" size={19} />Order from {s.name || phone}
            </a>
          ))}
        </div>
      )}

      <Table min={1040} cols={[['Ingredient', '20%'], ['In stock', '11%'], ['Alert at', '8%'], ['Cost', '12%'], ['Supplier', '15%'], ['', '34%']]}>
        {items === null && <tr><td colSpan={6} style={td}><Empty>Loading…</Empty></td></tr>}
        {items && !list.length && <tr><td colSpan={6} style={td}><Empty>No ingredients yet. Add your costly ones: paneer, chicken, oil, milk.</Empty></td></tr>}
        {list.map((i) => (
          <tr key={i._id}>
            <td style={{ ...td, fontWeight: 600 }}><span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><TmcIcon name="stock" size={20} /><span style={col}>{i.name}{shelfOf(i) > 0 && <span style={{ ...small, fontWeight: 400 }}>Keeps {shelfOf(i)} days</span>}{expiry(i) && <span style={{ ...small, color: expiry(i).late ? RED : AMBER }}>{expiry(i).text}</span>}</span></span></td>
            <td style={td}>
              <span style={{ fontWeight: 600, color: i.stock < 0 ? RED : isLow(i) ? AMBER : D.ink }}>{qtyText(i.stock)} {i.unit}</span>
              {/* The bar is full at 3 times the alert level; without an alert level there is nothing to compare with. */}
              {i.alertAt > 0 && (
                <span style={{ display: 'block', height: 8, borderRadius: 4, background: D.soft, marginTop: 4 }}>
                  <span style={{ display: 'block', height: 8, borderRadius: 4, width: `${Math.max(3, Math.min(100, (i.stock / (i.alertAt * 3)) * 100))}%`, background: isLow(i) ? D.brass : GREEN }} />
                </span>
              )}
            </td>
            <td style={{ ...td, color: D.mut }}>{i.alertAt ? `${qtyText(i.alertAt)} ${i.unit}` : '–'}</td>
            <td style={td}>{i.cost ? `${formatCurrency(i.cost)} / ${i.unit}` : '–'}</td>
            <td style={td}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {i.supplierPhone && <a href={whatsappLink(i.supplierPhone, i.supplierName, [i], restaurantName)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${i.supplierName || i.supplierPhone}`} title={i.supplierPhone} style={waButton}><TmcIcon name="whatsapp" size={20} /></a>}
                {i.supplierName || i.supplierPhone || '–'}
              </span>
            </td>
            <td style={td}>
              <span style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                <StaffButton kind="quiet" icon="add" disabled={busy(i._id)} onClick={() => onReceived(i)} style={{ padding: '0 12px' }}>Received</StaffButton>
                <IconButton icon="delete" label={`Waste ${i.name}`} color={AMBER} disabled={busy(i._id)} onClick={() => onWaste(i)} />
                <IconButton icon="count-stock" label={`Count ${i.name}`} disabled={busy(i._id)} onClick={() => onCount(i)} />
                <IconButton icon="edit" label={`Edit ${i.name}`} onClick={() => onEdit(i)} />
                <IconButton icon="close" label={`Delete ${i.name}`} color={RED} disabled={busy(i._id)} onClick={() => onRemove(i)} />
              </span>
            </td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
