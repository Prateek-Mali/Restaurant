import { formatCurrency } from '../../utils/formatCurrency';
import { VegMark, thumb } from './MenuItemCard';
import { useIsNew } from '../../hooks/useLook';
import { CartLineNew } from '../tmc/Customer';
import { DishNote } from './DishNote';

const step = { width: 34, height: 36, border: 0, background: 'transparent', color: 'var(--accent, #DC2626)', fontSize: 19, cursor: 'pointer', fontFamily: 'inherit' };
const link = { border: 0, background: 'transparent', padding: 0, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' };

function OldCartLineItem({ line, onInc, onDec, onNote, onRemove, onEdit }) {
  const { menuItem, quantity } = line;

  return (
    <div style={{ display: 'flex', gap: 12, padding: 14, marginBottom: 12, background: '#FFFFFF', border: '1px solid var(--border, #EDE6DC)', borderRadius: 14 }}>
      {menuItem.imageUrl && <img src={thumb(menuItem.imageUrl)} alt="" style={{ width: 60, height: 60, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 15.5, color: 'var(--text, #1F1A17)', lineHeight: 1.3 }}>
          <VegMark isVeg={menuItem.isVeg} />
          {line.label || menuItem.name}
        </div>
        <div style={{ fontSize: 13, color: 'var(--muted, #6B6259)', marginTop: 3 }}>{formatCurrency(line.price)} each</div>
        <div style={{ display: 'flex', gap: 16, marginTop: 8 }}>
          {(menuItem.variants?.length > 0 || menuItem.addons?.length > 0) && onEdit && (
            <button onClick={() => onEdit(line)} style={{ ...link, color: 'var(--accent, #DC2626)', fontWeight: 500 }}>Edit</button>
          )}
          <button onClick={() => onRemove(line.key)} style={{ ...link, color: 'var(--muted, #6B6259)' }}>Remove</button>
        </div>
        <DishNote dish={line.label} value={line.note} onChange={(note) => onNote(line.key, note)} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid var(--accent, #DC2626)', borderRadius: 10, background: '#FFFFFF' }}>
          <button onClick={() => onDec(line.key)} aria-label="Less" style={step}>−</button>
          <div style={{ minWidth: 16, textAlign: 'center', fontWeight: 600, fontSize: 15, color: 'var(--text, #1F1A17)' }}>{quantity}</div>
          <button onClick={() => onInc(line.key)} aria-label="More" style={step}>+</button>
        </div>
        <div style={{ fontWeight: 600, fontSize: 15.5, color: 'var(--text, #1F1A17)' }}>{formatCurrency(line.price * quantity)}</div>
      </div>
    </div>
  );
}


export function CartLineItem(props) {
  return useIsNew() ? <CartLineNew {...props} /> : <OldCartLineItem {...props} />;
}
