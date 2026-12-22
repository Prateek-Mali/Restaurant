import { formatCurrency } from '../../utils/formatCurrency';

const stripeOn = 'repeating-linear-gradient(135deg,#EFE6D8 0px,#EFE6D8 8px,#E4D6C2 8px,#E4D6C2 16px)';
const stripeOff = 'repeating-linear-gradient(135deg,#ECECEC 0px,#ECECEC 8px,#E0E0E0 8px,#E0E0E0 16px)';

// Wikimedia links give the full original (often 4 MB+); ask for a small copy instead.
export const thumb = (url) => (url?.includes('Special:FilePath') && !url.includes('?') ? `${url}?width=200` : url);

// Indian-standard food mark: green dot = veg, red = non-veg.
export function VegMark({ isVeg }) {
  if (isVeg !== true && isVeg !== false) return null;
  const c = isVeg ? '#1E8E3E' : '#C62828';
  return (
    <span title={isVeg ? 'Veg' : 'Non-veg'} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 13, height: 13, border: `1.5px solid ${c}`, borderRadius: 3, marginRight: 6, verticalAlign: 'middle', flexShrink: 0 }}>
      <span style={{ width: 6, height: 6, borderRadius: 999, background: c }} />
    </span>
  );
}

export function MenuItemCard({ item, quantity, onAdd, onInc, onDec, lang }) {
  const hi = lang === 'hi';
  const available = item.isAvailable;
  const hasOptions = item.variants?.length > 0 || item.addons?.length > 0;

  return (
    <div style={{ display: 'flex', gap: 12, padding: '14px 0', borderBottom: '1px solid #E7DCCC', opacity: available ? 1 : 0.55 }}>
      <div
        style={{
          width: 72,
          height: 72,
          borderRadius: 14,
          flexShrink: 0,
          position: 'relative',
          background: available ? stripeOn : stripeOff,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* The dish's first letter shows when there is no photo, or the photo link is broken. */}
        <span style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 26, color: '#B9A58C' }}>{item.name?.[0]?.toUpperCase()}</span>
        {item.imageUrl && (
          <img
            src={thumb(item.imageUrl)}
            alt=""
            loading="lazy"
            onError={(e) => (e.currentTarget.style.display = 'none')}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
        {!available && (
          <div
            style={{
              position: 'absolute',
              bottom: 4,
              left: 4,
              right: 4,
              textAlign: 'center',
              background: '#2B2420',
              color: '#fff',
              fontSize: 8,
              fontWeight: 700,
              letterSpacing: 0.4,
              textTransform: 'uppercase',
              borderRadius: 5,
              padding: '2px 0',
            }}
          >
            Sold out
          </div>
        )}
      </div>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 3 }}>
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: 15, color: '#2B2420' }}>
          <VegMark isVeg={item.isVeg} />
          {(hi && item.nameHi) || item.name}
        </div>
        <div
          style={{
            fontSize: 12.5,
            color: '#8C8073',
            lineHeight: 1.35,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {(hi && item.descriptionHi) || item.description}
        </div>
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 700, fontSize: 14, color: '#DE5B33', marginTop: 2 }}>
          {item.variants?.length ? item.variants.map((v) => `${v.name} ${formatCurrency(v.price)}`).join(' · ') : formatCurrency(item.price)}
          {item.stock != null && item.stock <= 5 && (
            <span style={{ marginLeft: 8, fontSize: 11.5, fontWeight: 700, color: '#C24A26' }}>Only {item.stock} left</span>
          )}
        </div>
      </div>

      <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center' }}>
        {!available || !onAdd ? null : hasOptions ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
            <div
              onClick={() => onAdd(item)}
              style={{ width: 32, height: 32, borderRadius: 999, background: '#F2EAE0', color: '#DE5B33', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 19, fontWeight: 600, cursor: 'pointer' }}
            >
              +
            </div>
            {quantity > 0 && <div style={{ fontSize: 11, fontWeight: 700, color: '#DE5B33' }}>{quantity} added</div>}
          </div>
        ) : quantity > 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#F2EAE0', borderRadius: 999, padding: '4px 8px' }}>
            <div
              onClick={() => onDec(item._id)}
              style={{ width: 22, height: 22, borderRadius: 999, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 700, color: '#2B2420', cursor: 'pointer' }}
            >
              –
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#2B2420', minWidth: 12, textAlign: 'center' }}>{quantity}</div>
            <div
              onClick={() => onInc(item._id)}
              style={{ width: 22, height: 22, borderRadius: 999, background: '#DE5B33', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 700, color: '#fff', cursor: 'pointer' }}
            >
              +
            </div>
          </div>
        ) : (
          <div
            onClick={() => onAdd(item)}
            style={{ width: 32, height: 32, borderRadius: 999, background: '#F2EAE0', color: '#DE5B33', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 19, fontWeight: 600, cursor: 'pointer' }}
          >
            +
          </div>
        )}
      </div>
    </div>
  );
}
