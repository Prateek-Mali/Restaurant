import { useRef, useState } from 'react';
import { D, bare } from '../../components/tmc/Customer';
import { StaffButton } from '../../components/tmc/Staff';
import { TmcIcon } from '../../components/tmc/TmcIcon';
import { useNarrow } from '../../hooks/useNarrow';
import { AMBER, Empty, Field, Fold, GREEN, IconBox, IconInput, More, PageHead, Panel, Pill, RED, Segments, Table, col, field, line, page, plainInput, small, stay, stayEnd, td } from '../../components/tmc/Admin';
import { expiry, shelfOf, notStocked, qtyText, isLow, whatsappLink } from '../../services/ingredientService';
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
export function StockTmc({ items, history, days, setDays, units, form, set, editingId, problem, busy, restaurantName, onSave, onStartDates, onEdit, onCancelEdit, onReceived, onWaste, onCount, onRemove, low, recount, bySupplier, onReload }) {
  const [open, setOpen] = useState(false); // the add form
  const [all, setAll] = useState(false); // full history
  const [search, setSearch] = useState('');
  const [allLow, setAllLow] = useState(false);
  const [allCount, setAllCount] = useState(false);
  const phone = useNarrow();
  const card = useRef(null);
  const showForm = open || !!editingId;
  const list = items || [];
  const q = search.trim().toLowerCase();
  const shown = list.filter((i) => !q || i.name.toLowerCase().includes(q) || (i.supplierName || '').toLowerCase().includes(q));
  const none = list.filter(notStocked);
  const noDate = list.filter((i) => i.stock > 0 && !i.useBy && shelfOf(i));
  const soon = list.filter((i) => expiry(i)).sort((a, b) => (a.useBy < b.useBy ? -1 : 1));
  const editing = list.find((i) => i._id === editingId);
  const sum = (f) => formatCurrency(history.filter(f).reduce((s, l) => s + logMoney(l), 0));

  // The parts of one ingredient: cells of the table, or a card on a phone.
  const nameOf = (i) => <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, minWidth: 0 }}><TmcIcon name="stock" size={20} /><span style={{ ...col, overflowWrap: 'anywhere' }}>{i.name}{shelfOf(i) > 0 && <span style={{ ...small, fontWeight: 400 }}>Keeps {shelfOf(i)} days</span>}{expiry(i) && <span style={{ ...small, color: expiry(i).late ? RED : AMBER }}>{expiry(i).text}</span>}</span></span>;
  const stockOf = (i) => (
    <>
      <span style={{ fontWeight: 600, color: i.stock < 0 ? RED : isLow(i) ? (i.stock ? AMBER : RED) : i.stock ? D.ink : D.mut }}>{qtyText(i.stock)} {i.unit}</span>
      {/* The bar is full at 3 times the alert level; without an alert level there is nothing to compare with. */}
      {i.alertAt > 0 && (
        <span style={{ display: 'block', height: 8, borderRadius: 4, background: D.soft, marginTop: 4 }}>
          <span style={{ display: 'block', height: 8, borderRadius: 4, width: `${Math.max(3, Math.min(100, (i.stock / (i.alertAt * 3)) * 100))}%`, background: isLow(i) ? D.brass : GREEN }} />
        </span>
      )}
    </>
  );
  const supplierOf = (i) => (
    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {i.supplierPhone && <a href={whatsappLink(i.supplierPhone, i.supplierName, [i], restaurantName)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${i.supplierName || i.supplierPhone}`} title={i.supplierPhone} style={waButton}><TmcIcon name="whatsapp" size={20} /></a>}
      {i.supplierName || i.supplierPhone || '–'}
    </span>
  );
  const actionsOf = (i, wide) => (
    <span style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
      <StaffButton kind="quiet" icon="add" disabled={busy(i._id)} onClick={() => onReceived(i)} style={{ padding: '0 12px', ...(wide && { flex: 1 }) }}>Received</StaffButton>
      <More label={`More for ${i.name}`} disabled={busy(i._id)} options={[['Waste', () => onWaste(i), !(i.stock > 0)], ['Count', () => onCount(i)], ['Edit', () => onEdit(i)], ['Delete', () => onRemove(i)]]} />
    </span>
  );

  return (
    <div style={page}>
      {problem}
      <PageHead title="Ingredients & stock" sub="Goes down by itself when dishes are cooked">
        <StaffButton icon="add" onClick={() => { onCancelEdit(); setOpen(true); setTimeout(() => card.current?.querySelector('input')?.focus()); }}>Add ingredient</StaffButton>
      </PageHead>

      {recount.length > 0 && (
        <div style={{ ...line, gap: 8 }}>
          <b style={{ fontWeight: 700, marginRight: 4 }}>Count again</b>
          {(allCount ? recount : recount.slice(0, 10)).map((i) => <StaffButton key={i._id} kind="second" icon="count-stock" disabled={busy(i._id)} onClick={() => onCount(i)}>{i.name}, {qtyText(i.stock)} {i.unit}</StaffButton>)}
          {recount.length > 10 && <StaffButton kind="quiet" onClick={() => setAllCount(!allCount)}>{allCount ? 'Show less' : `Show all ${recount.length}`}</StaffButton>}
          <span style={{ ...small, flex: '1 1 100%' }}>These show less than zero, so the count is wrong. Count what is there and tap the name.</span>
        </div>
      )}

      {low.length > 0 && (
        <div style={{ ...line, gap: 8 }}>
          <b style={{ fontWeight: 700, marginRight: 4 }}>Buy soon</b>
          {(allLow ? low : low.slice(0, 10)).map((i) => <Pill key={i._id} icon="problem" color={i.stock > 0 ? AMBER : RED} background="var(--brass-light, #F9E7C3)">{i.name}, {qtyText(i.stock)} {i.unit}</Pill>)}
          {low.length > 10 && <StaffButton kind="quiet" onClick={() => setAllLow(!allLow)}>{allLow ? 'Show less' : `Show all ${low.length}`}</StaffButton>}
          {Object.entries(bySupplier).map(([phone, s]) => (
            <a key={phone} href={whatsappLink(phone, s.name, s.items, restaurantName)} target="_blank" rel="noreferrer" style={{ minHeight: 44, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', borderRadius: 12, fontWeight: 600, color: GREEN, border: `1.5px solid ${D.line}`, background: '#FFFFFF', textDecoration: 'none' }}>
              <TmcIcon name="whatsapp" size={19} />Order from {s.name || phone}
            </a>
          ))}
        </div>
      )}

      {soon.length > 0 && (
        <div style={{ ...line, gap: 8 }}>
          <b style={{ fontWeight: 700, marginRight: 4 }}>Use first</b>
          {soon.map((i) => <Pill key={i._id} icon="time" color={expiry(i).late ? RED : AMBER} background="var(--brass-light, #F9E7C3)">{i.name}, {expiry(i).text}</Pill>)}
        </div>
      )}

      {noDate.length > 0 && (
        <div style={{ ...line, gap: 12 }}>
          <span style={{ flex: '1 1 260px' }}>{noDate.length} products in stock have no use-before date, so nothing warns you when they expire. New stock gets its date by itself.</span>
          <StaffButton kind="second" icon="time" disabled={busy()} onClick={onStartDates}>Start dates from today</StaffButton>
        </div>
      )}

      {none.length > 0 && (
        <Fold title={`Not stocked (${none.length})`} icon="stock">
          <span style={small}>Nothing in stock and no alert level, so these are not counted as low. To be warned, tap More, Edit, and fill in Warn me below.</span>
          <div style={{ ...line, gap: 8 }}>{none.map((i) => <Pill key={i._id}>{i.name}</Pill>)}</div>
        </Fold>
      )}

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
              <Field label="Warn me below"><input type="number" min="0" step="any" value={form.alertAt} onChange={set('alertAt')} style={field} /></Field>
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

      <Fold title="Purchase and waste history" icon="time">
        <div style={{ maxWidth: 340 }}><Segments options={[[7, '7 days'], [30, '30 days'], [90, '90 days']]} value={days} onChange={setDays} /></div>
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
      </Fold>

      <PurchaseOrders items={list} restaurantName={restaurantName} onReceived={onReload} />

      <IconInput icon="search" style={{ maxWidth: 420, width: '100%' }}>
        <input className="tmc-bare" type="search" aria-label="Search ingredient" placeholder="Search ingredient or supplier" value={search} onChange={(e) => setSearch(e.target.value)} style={plainInput} />
      </IconInput>

      {items === null && <Panel><Empty>Loading…</Empty></Panel>}
      {items && !shown.length && <Panel><Empty>{list.length ? 'Nothing found with this name.' : 'No ingredients yet. Add your costly ones: paneer, chicken, oil, milk.'}</Empty></Panel>}
      {phone && shown.map((i) => (
        <Panel key={i._id} style={{ padding: 14, gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>{nameOf(i)}<span style={{ textAlign: 'right', minWidth: 96 }}>{stockOf(i)}</span></div>
          {(i.cost > 0 || i.supplierName || i.supplierPhone) && <div style={{ ...line, justifyContent: 'space-between' }}><span>{i.cost ? `${formatCurrency(i.cost)} / ${i.unit}` : ''}</span>{supplierOf(i)}</div>}
          {actionsOf(i, true)}
        </Panel>
      ))}
      {!phone && shown.length > 0 && (
        <Table keep="both" min={900} cols={[['Ingredient', '22%'], ['In stock', '12%'], ['Warn me below', '16%'], ['Cost', '11%'], ['Supplier'], ['', 256]]}>
          {shown.map((i) => (
            <tr key={i._id}>
              <td style={{ ...td, ...stay, background: '#FFFFFF' }}>{nameOf(i)}</td>
              <td style={td}>{stockOf(i)}</td>
              <td style={{ ...td, color: D.mut }}>{i.alertAt ? `${qtyText(i.alertAt)} ${i.unit}` : '–'}</td>
              <td style={td}>{i.cost ? `${formatCurrency(i.cost)} / ${i.unit}` : '–'}</td>
              <td style={td}>{supplierOf(i)}</td>
              <td style={{ ...td, ...stayEnd, background: '#FFFFFF' }}>{actionsOf(i)}</td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
