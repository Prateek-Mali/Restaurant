import { Btn, C } from '../../pages/super/ui';
import { formatCurrency } from '../../utils/formatCurrency';

export const emptyPart = { menuItem: '', variant: '', qty: 1 };
const box = { minHeight: 44, boxSizing: 'border-box', padding: '0 10px', borderRadius: 10, border: `1.5px solid ${C.line}`, background: '#fff', color: C.ink, font: 'inherit', minWidth: 0 };
const quiet = { color: C.muted, fontSize: 'var(--fs-13, 13px)' };

// The dishes inside a combo (in both dish forms). menu: all dishes; id: the dish being edited.
export function ComboPicker({ form, menu, id, onChange }) {
  const rows = form.combo;
  const dishes = menu.filter((d) => d._id !== id && !d.combo?.length);
  const find = (c) => dishes.find((d) => d._id === c.menuItem);
  function put(combo) {
    const marks = combo.map(find).filter(Boolean).map((d) => d.isVeg);
    const isVeg = marks.includes(false) ? false : marks.length && marks.every((v) => v === true) ? true : null;
    onChange({ ...form, combo, ...(marks.length && { isVeg }) }); // the food mark follows what is inside
  }
  const set = (i, patch) => put(rows.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const apart = rows.reduce((sum, c) => {
    const d = find(c);
    return sum + (d ? (d.variants?.length ? d.variants.find((v) => v.name === c.variant)?.price || 0 : d.price) * (Number(c.qty) || 0) : 0);
  }, 0);
  const saves = apart - Number(form.price || 0);

  if (form.variants.length && !rows.length) return <span style={quiet}>A dish with sizes can't be a combo.</span>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {rows.map((c, i) => {
        const d = find(c);
        return (
          <div key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <select required aria-label={`Combo dish ${i + 1}`} value={c.menuItem} onChange={(e) => set(i, { menuItem: e.target.value, variant: dishes.find((x) => x._id === e.target.value)?.variants?.[0]?.name || '' })} style={{ ...box, flex: '3 1 104px' }}>
              <option value="">Pick a dish</option>
              {dishes.map((x) => <option key={x._id} value={x._id}>{x.name}{x.isAvailable ? '' : ' (sold out)'}</option>)}
            </select>
            {d?.variants?.length > 0 && (
              <select aria-label={`Size of ${d.name}`} value={c.variant || ''} onChange={(e) => set(i, { variant: e.target.value })} style={{ ...box, flex: '1 1 72px' }}>
                {!d.variants.some((v) => v.name === c.variant) && <option value="">Pick a size</option>}
                {d.variants.map((v) => <option key={v.name}>{v.name}</option>)}
              </select>
            )}
            <input type="number" required min="1" max="20" step="1" aria-label={`How many of combo dish ${i + 1}`} value={c.qty} onChange={(e) => set(i, { qty: e.target.value })} style={{ ...box, width: 54 }} />
            <Btn aria-label={`Take combo dish ${i + 1} out`} onClick={() => put(rows.filter((_, j) => j !== i))} style={{ minHeight: 44, minWidth: 44, padding: 0 }}>×</Btn>
          </div>
        );
      })}
      {rows.length < 10 && <Btn onClick={() => put([...rows, emptyPart])} style={{ minHeight: 44, alignSelf: 'flex-start' }}>+ Add dish to combo</Btn>}
      <span style={quiet}>
        {!rows.length ? 'Sell dishes together at one price, like burger + cold drink for ₹149.' : apart > 0 && `Bought one by one: ${formatCurrency(apart)}. ${!Number(form.price) ? 'Type the combo price in Price.' : saves > 0 ? `The customer saves ${formatCurrency(saves)}.` : 'This combo is not cheaper.'}`}
      </span>
      {rows.length > 0 && form.variants.length > 0 && <span style={{ ...quiet, color: C.accentInk }}>A combo has one price. Remove the sizes.</span>}
    </div>
  );
}
