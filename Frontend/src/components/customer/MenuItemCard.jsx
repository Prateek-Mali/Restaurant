import { OldPrice } from '../OldPrice';
import { lowest } from '../../utils/happyHour';
import { formatCurrency } from '../../utils/formatCurrency';
import { useIsNew } from '../../hooks/useLook';
import { DishCard, VegMarkNew } from '../tmc/Customer';

const stripeOn = 'repeating-linear-gradient(135deg,#EFE6D8 0px,#EFE6D8 8px,#E4D6C2 8px,#E4D6C2 16px)';
const stripeOff = 'repeating-linear-gradient(135deg,#ECECEC 0px,#ECECEC 8px,#E0E0E0 8px,#E0E0E0 16px)';

// Wikimedia links give the full original (often 4 MB+); ask for a small copy instead.
export const thumb = (url) => (url?.includes('Special:FilePath') && !url.includes('?') ? `${url}?width=200` : url);

// Indian-standard food mark: green dot = veg, red = non-veg.
function OldVegMark({ isVeg }) {
  if (isVeg !== true && isVeg !== false) return null;
  const c = isVeg ? 'var(--green, #15803D)' : 'var(--nonveg, #C62828)';
  return (
    <span title={isVeg ? 'Veg' : 'Non-veg'} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 13, height: 13, border: `1.5px solid ${c}`, borderRadius: 3, marginRight: 6, verticalAlign: 'middle', flexShrink: 0 }}>
      <span style={{ width: 6, height: 6, borderRadius: 999, background: c }} />
    </span>
  );
}

const stepBtn = { width: 36, height: 40, border: 0, background: 'transparent', color: 'var(--accent, #DC2626)', fontSize: 20, cursor: 'pointer', fontFamily: 'inherit' };

function OldMenuItemCard({ item, quantity, onAdd, onInc, onDec, lang }) {
  const hi = lang === 'hi';
  const available = item.isAvailable;
  const hasOptions = item.variants?.length > 0 || item.addons?.length > 0;
  const price = lowest(item);
  const subtitle = hi ? item.nameHi && item.name : item.nameHi;

  return (
    <div style={{ display: 'flex', gap: 14, padding: 14, marginBottom: 14, background: '#FFFFFF', border: '1px solid var(--border, #EDE6DC)', borderRadius: 16, opacity: available ? 1 : 0.55 }}>
      <div style={{ width: 96, height: 96, borderRadius: 12, flexShrink: 0, position: 'relative', background: available ? stripeOn : stripeOff, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {/* The dish's first letter shows when there is no photo, or the photo link is broken. */}
        <span style={{ fontWeight: 700, fontSize: 30, color: '#B9A58C' }}>{item.name?.[0]?.toUpperCase()}</span>
        {item.imageUrl && (
          <img src={thumb(item.imageUrl)} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        )}
        {!available && (
          <div style={{ position: 'absolute', bottom: 6, left: 6, right: 6, textAlign: 'center', background: 'var(--text, #1F1A17)', color: '#fff', fontSize: 10, fontWeight: 600, letterSpacing: 0.4, textTransform: 'uppercase', borderRadius: 6, padding: '3px 0' }}>Sold out</div>
        )}
      </div>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontWeight: 600, fontSize: 16.5, color: 'var(--text, #1F1A17)', lineHeight: 1.3 }}>
          <VegMark isVeg={item.isVeg} />
          {(hi && item.nameHi) || item.name}
        </div>
        {subtitle && <div style={{ fontSize: 13, color: 'var(--muted, #6B6259)', marginTop: 2 }}>{subtitle}</div>}
        <div style={{ fontSize: 13, color: 'var(--muted, #6B6259)', lineHeight: 1.45, marginTop: 4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {(hi && item.descriptionHi) || item.description}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 'auto', paddingTop: 10 }}>
          <div style={{ minWidth: 0 }}>
            <span style={{ fontWeight: 700, fontSize: 18, color: 'var(--text, #1F1A17)' }}>{formatCurrency(price)}</span>
            <OldPrice item={item} />
            {hasOptions && <span style={{ fontSize: 12, color: 'var(--muted, #6B6259)', marginLeft: 6 }}>{item.variants?.length ? 'onwards' : 'customisable'}</span>}
            {item.stock != null && item.stock <= 5 && <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--accent-dark, #B91C1C)' }}>Only {item.stock} left</div>}
          </div>

          {!available || !onAdd ? null : quantity > 0 && !hasOptions ? (
            <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid var(--accent, #DC2626)', borderRadius: 10, background: '#FFFFFF', flexShrink: 0 }}>
              <button onClick={() => onDec(item._id)} aria-label="Less" style={stepBtn}>−</button>
              <div style={{ minWidth: 18, textAlign: 'center', fontWeight: 600, fontSize: 15, color: 'var(--text, #1F1A17)' }}>{quantity}</div>
              <button onClick={() => onInc(item._id)} aria-label="More" style={stepBtn}>+</button>
            </div>
          ) : (
            <button onClick={() => onAdd(item)} style={{ flexShrink: 0, height: 44, minWidth: 72, padding: '0 16px', border: '1.5px solid var(--accent, #DC2626)', borderRadius: 10, background: '#FFFFFF', color: 'var(--accent, #DC2626)', fontWeight: 600, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' }}>
              {quantity > 0 ? `Add · ${quantity}` : 'Add'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}


export function MenuItemCard(props) {
  return useIsNew() ? <DishCard {...props} /> : <OldMenuItemCard {...props} />;
}

export function VegMark(props) {
  return useIsNew() ? (
    <span style={{ display: 'inline-flex', marginRight: 6, verticalAlign: 'middle' }}>
      <VegMarkNew isVeg={props.isVeg} />
    </span>
  ) : (
    <OldVegMark {...props} />
  );
}
