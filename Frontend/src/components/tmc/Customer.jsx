// Customer phone parts of the TMC final design ("Elements: customer phone"), with the design's
// sizes. Only drawn when the New look is on; the old parts stay for Classic and Chilli.
import { useState } from 'react';
import { formatCurrency } from '../../utils/formatCurrency';
import { TmcIcon } from './TmcIcon';
import { WAIT_SVG } from './waitArt';

export const D = {
  ink: 'var(--text, #1B1A17)',
  mut: 'var(--muted, #66625A)',
  soft: 'var(--soft, #F5F3EE)',
  bd: 'var(--border-strong, #C9C4B8)',
  line: 'var(--border, #E9E6DF)',
  a: 'var(--accent, #1B1A17)',
  brass: 'var(--brass, #F2A625)',
  linen: 'var(--linen, #EFECE5)',
};
// The design's button reset.
export const bare = { font: 'inherit', border: 0, color: 'inherit', background: 'transparent', cursor: 'pointer', padding: 0, boxSizing: 'border-box' };

const thumb = (url) => (url?.includes('Special:FilePath') && !url.includes('?') ? `${url}?width=480` : url);

// Veg: green square with a dot. Non-veg: brown-red square with a triangle. 14 to 16.
export function VegMarkNew({ isVeg, size = 14 }) {
  if (isVeg !== true && isVeg !== false) return null;
  const c = isVeg ? '#1E7F3C' : '#9C2B1B';
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={isVeg ? 'Veg' : 'Non-veg'} style={{ flexShrink: 0 }}>
      <rect x="3" y="3" width="34" height="34" rx="4" fill="#FFFFFF" stroke={c} strokeWidth="5" />
      {isVeg ? <circle cx="20" cy="20" r="9" fill={c} /> : <path d="M20 10 L30 28 L10 28 Z" fill={c} />}
    </svg>
  );
}

// Quantity: 44 touch area on each side, on linen.
export function Qty({ value, onLess, onMore }) {
  const b = { ...bare, width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center' };
  return (
    <div style={{ display: 'flex', alignItems: 'center', background: D.linen, color: D.ink, borderRadius: 12, flexShrink: 0 }}>
      <button type="button" aria-label="One less" onClick={onLess} style={b}><TmcIcon name="less" size={17} stroke={3} /></button>
      <div style={{ fontWeight: 700, fontSize: 17, textAlign: 'center', minWidth: 14 }}>{value}</div>
      <button type="button" aria-label="One more" onClick={onMore} style={b}><TmcIcon name="add" size={17} stroke={3} /></button>
    </div>
  );
}

// Main button: 58 high, corner 16, price on the right.
export function MainButton({ children, price, onClick, disabled, type = 'button', style }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} style={{ ...bare, display: 'flex', alignItems: 'center', justifyContent: price != null ? 'space-between' : 'center', gap: 12, fontSize: 17, fontWeight: 600, width: '100%', minHeight: 58, borderRadius: 16, padding: '0 20px', background: disabled ? D.bd : D.a, color: '#FFFFFF', cursor: disabled ? 'default' : 'pointer', textDecoration: 'none', ...style }}>
      <span>{children}</span>
      {price != null && <span style={{ fontWeight: 700 }}>{formatCurrency(price)}</span>}
    </button>
  );
}

// Second button: 54 high, 1 px line.
export function SecondButton({ children, onClick, style }) {
  return (
    <button type="button" onClick={onClick} style={{ ...bare, fontWeight: 600, fontSize: 16, width: '100%', minHeight: 54, border: `1px solid ${D.bd}`, borderRadius: 16, background: '#FFFFFF', color: D.ink, ...style }}>
      {children}
    </button>
  );
}

// Close and back: 44 round on linen.
export function RoundButton({ icon, label, onClick }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} style={{ ...bare, width: 44, height: 44, borderRadius: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', background: D.soft, color: D.ink, flexShrink: 0 }}>
      <TmcIcon name={icon} size={20} stroke={2} />
    </button>
  );
}

// A dish. Lead dish: full width, photo 176. Small dish: two in a row, photo 132.
// The plus becomes the number (on black) once it is in the cart; sold out is grey with a white label.
export function DishCard({ item, quantity = 0, onAdd, lead, lang }) {
  const hi = lang === 'hi';
  const sold = !item.isAvailable;
  const hasOptions = item.variants?.length > 0 || item.addons?.length > 0;
  const price = item.variants?.length ? Math.min(...item.variants.map((v) => v.price)) : item.price;
  const name = (hi && item.nameHi) || item.name;
  const other = hi ? item.nameHi && item.name : item.nameHi;
  const h = lead ? 176 : 132;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9, width: '100%', minWidth: 0, gridColumn: lead ? 'span 2' : undefined }}>
      <div style={{ position: 'relative', height: h, borderRadius: 14, overflow: 'hidden', background: D.soft, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontFamily: 'var(--font-head, serif)', fontSize: 40, color: D.bd }}>{item.name?.[0]?.toUpperCase()}</span>
        {item.imageUrl && (
          <img src={thumb(item.imageUrl)} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: sold ? 'grayscale(1) opacity(.55)' : undefined }} />
        )}
        {sold ? (
          <span style={{ position: 'absolute', left: 8, bottom: 8, background: '#FFFFFF', borderRadius: 99, padding: '4px 11px', fontWeight: 600, fontSize: 14, color: D.ink }}>Sold out</span>
        ) : onAdd ? (
          <button type="button" aria-label={quantity ? `${quantity} in cart, add one more` : `Add ${item.name}`} onClick={() => onAdd(item)} style={{ ...bare, position: 'absolute', right: 8, bottom: 8, width: 44, height: 44, borderRadius: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 16, boxShadow: '0 2px 8px rgba(27,26,23,.22)', background: quantity ? D.a : '#FFFFFF', color: quantity ? '#FFFFFF' : D.ink }}>
            {quantity ? quantity : <TmcIcon name="add" size={20} stroke={2.2} />}
          </button>
        ) : null}
      </div>
      <div style={{ display: 'flex', gap: 7, alignItems: 'flex-start' }}>
        <div style={{ paddingTop: 4, display: 'flex' }}><VegMarkNew isVeg={item.isVeg} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 16, lineHeight: 1.3, color: D.ink }}>{name}</div>
          {other && <div style={{ color: D.mut, fontSize: 14 }}>{other}</div>}
          {lead && ((hi && item.descriptionHi) || item.description) && (
            <div style={{ color: D.mut, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{(hi && item.descriptionHi) || item.description}</div>
          )}
          <div style={{ fontWeight: 500, color: D.ink }}>
            {formatCurrency(price)}
            {hasOptions && item.variants?.length ? ' onwards' : ''}
          </div>
          {item.stock != null && item.stock <= 5 && !sold && <div style={{ fontSize: 14, color: 'var(--accent-dark, #A3341F)' }}>Only {item.stock} left</div>}
        </div>
      </div>
    </div>
  );
}

// Cart bar: 58 high, floats 14 above the bottom. Yellow count, words, total.
export function CartBarNew({ totalQuantity, subtotal, onClick }) {
  return (
    <div style={{ position: 'sticky', bottom: 14, padding: '0 16px', boxSizing: 'border-box', zIndex: 30 }}>
      <button type="button" onClick={onClick} style={{ ...bare, display: 'flex', alignItems: 'center', gap: 11, fontWeight: 600, fontSize: 16, width: '100%', minHeight: 58, borderRadius: 16, background: D.a, color: '#FFFFFF', padding: '0 16px', boxShadow: '0 4px 16px rgba(27,26,23,.25)' }}>
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, minWidth: 27, height: 27, padding: '0 6px', boxSizing: 'border-box', borderRadius: 14, background: D.brass, color: '#1B1A17' }}>{totalQuantity}</span>
        <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>View cart</span>
        <span style={{ fontWeight: 700 }}>{formatCurrency(subtotal)}</span>
      </button>
    </div>
  );
}

// Cart line: 76 photo, corner 12; the size can be tapped to change it.
export function CartLineNew({ line, onInc, onDec, onEdit }) {
  const { menuItem, quantity } = line;
  const canEdit = (menuItem.variants?.length > 0 || menuItem.addons?.length > 0) && onEdit;
  const extra = [line.variant, ...(line.addons || []).map((a) => `+ ${a}`)].filter(Boolean).join(', ');
  return (
    <div style={{ display: 'flex', gap: 14, width: '100%', padding: '12px 0', borderBottom: `1px solid ${D.line}` }}>
      <div style={{ width: 76, height: 76, borderRadius: 12, background: D.soft, overflow: 'hidden', flexShrink: 0 }}>
        {menuItem.imageUrl && <img src={thumb(menuItem.imageUrl)} alt="" style={{ width: 76, height: 76, objectFit: 'cover', display: 'block' }} onError={(e) => (e.currentTarget.style.display = 'none')} />}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontWeight: 600, fontSize: 16, color: D.ink }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}><VegMarkNew isVeg={menuItem.isVeg} />{menuItem.name}</span>
          <span style={{ whiteSpace: 'nowrap' }}>{formatCurrency(line.price * quantity)}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', gap: 10 }}>
          {canEdit ? (
            <button type="button" onClick={() => onEdit(line)} style={{ ...bare, color: D.mut, textDecoration: 'underline', textUnderlineOffset: 3, textAlign: 'left', minHeight: 44 }}>{extra || 'Change'}</button>
          ) : (
            <span style={{ color: D.mut }}>{formatCurrency(line.price)} each</span>
          )}
          <Qty value={quantity} onLess={() => onDec(line.key)} onMore={() => onInc(line.key)} />
        </div>
      </div>
    </div>
  );
}

// Bill lines: linen paper card; the total is 28 bold.
export function BillLines({ rows, total, totalLabel = 'Total' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, background: D.soft, borderRadius: 16, padding: '16px 18px', width: '100%', boxSizing: 'border-box', color: D.ink }}>
      {rows.map(([label, value, quiet], i) => (
        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, color: quiet ? D.mut : D.ink }}>
          <span>{label}</span>
          <span style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{value}</span>
        </div>
      ))}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
        <span style={{ fontWeight: 600, fontSize: 17 }}>{totalLabel}</span>
        <span style={{ fontWeight: 700, fontSize: 28 }}>{formatCurrency(total)}</span>
      </div>
    </div>
  );
}

const STEPS = ['Placed', 'Cooking', 'Ready', 'Served'];

// Order progress: four 5 px bars, yellow up to now.
export function Progress({ stage }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 6, width: '100%' }}>
      {STEPS.map((s, i) => (
        <div key={s} style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 14, fontWeight: i === stage ? 700 : 500, color: i <= stage ? D.ink : D.mut }}>
          <div style={{ height: 5, borderRadius: 3, background: i <= stage ? D.brass : D.line }} />
          {s}
        </div>
      ))}
    </div>
  );
}

// Waiting pictures: 0 order placed (ticket), 1 cooking (pan), 2+ ready (cover lifts).
export function WaitPicture({ stage }) {
  const key = stage <= 0 ? 'placed' : stage === 1 ? 'cooking' : 'ready';
  return <div className="tmc-wait" style={{ width: '100%', maxWidth: 360, margin: '0 auto', background: '#1B1A17', borderRadius: 14, overflow: 'hidden' }} dangerouslySetInnerHTML={{ __html: WAIT_SVG[key] }} />;
}

const BANNER = { placed: 'Order placed', preparing: 'Cooking your food', ready: 'Food is ready', served: 'Served, enjoy' };

// Order banner on the menu: 46 high, goes back to the waiting screen.
export function OrderBanner({ status, onClick }) {
  return (
    <button type="button" onClick={onClick} style={{ ...bare, display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600, width: '100%', minHeight: 46, padding: '0 18px', background: D.a, color: '#FFFFFF', flexShrink: 0 }}>
      <span className="tmc-dot" style={{ width: 9, height: 9, borderRadius: 5, background: D.brass }} />
      <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>{BANNER[status] || 'Order in progress'}</span>
      <TmcIcon name="next" size={18} />
    </button>
  );
}

// Call waiter choices: 112 high, corner 16.
export function WaiterChoices({ onPick }) {
  return (
    <div style={{ display: 'flex', gap: 10 }}>
      {[['water', 'Water', 'water'], ['bill', 'Bill', 'bill'], ['help', 'Help', 'help']].map(([reason, label, icon]) => (
        <button key={reason} type="button" onClick={() => onPick(reason)} style={{ ...bare, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, fontWeight: 600, flex: 1, minWidth: 0, background: D.soft, borderRadius: 16, minHeight: 112, color: D.ink }}>
          <TmcIcon name={icon} size={30} stroke={1.6} />
          {label}
        </button>
      ))}
    </div>
  );
}

// Bottom sheet frame shared by the choose-size and call-waiter sheets.
export function Sheet({ title, onClose, children, footer }) {
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(27,26,23,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 50 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: '88vh', display: 'flex', flexDirection: 'column', background: 'var(--bg, #FAF9F6)', borderRadius: '22px 22px 0 0', boxSizing: 'border-box', color: D.ink }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 18px 10px' }}>
          <div style={{ fontFamily: 'var(--font-head, inherit)', fontWeight: 500, fontSize: 24, lineHeight: 1.2 }}>{title}</div>
          <RoundButton icon="close" label="Close" onClick={onClose} />
        </div>
        <div style={{ overflowY: 'auto', padding: '0 18px 14px' }}>{children}</div>
        {footer && <div style={{ padding: '12px 18px 20px', borderTop: `1px solid ${D.line}` }}>{footer}</div>}
      </div>
    </div>
  );
}

// Size choice: 54 high, corner 14; the chosen one has a 2 px black line.
export function SizeChoice({ options, value, onPick }) {
  return (
    <div style={{ display: 'flex', gap: 10 }}>
      {options.map((v) => {
        const on = v.name === value;
        return (
          <button key={v.name} type="button" aria-pressed={on} onClick={() => onPick(v.name)} style={{ ...bare, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flex: 1, minWidth: 0, gap: 8, fontWeight: 600, minHeight: 54, borderRadius: 14, padding: '0 15px', background: on ? D.soft : '#FFFFFF', border: on ? `2px solid ${D.a}` : `1px solid ${D.bd}`, color: D.ink }}>
            <span>{v.name}</span>
            <span>{formatCurrency(v.price)}</span>
          </button>
        );
      })}
    </div>
  );
}

// Add-on: 24 tick box, price on the right.
export function AddOn({ name, price, checked, onToggle }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 44, cursor: 'pointer', color: D.ink }}>
      <input type="checkbox" checked={checked} onChange={onToggle} aria-label={name} style={{ width: 24, height: 24, margin: 0, accentColor: '#1B1A17' }} />
      <span style={{ flex: 1, minWidth: 0, fontWeight: 500 }}>{name}</span>
      {price ? `+${formatCurrency(price)}` : 'Free'}
    </label>
  );
}

// Photo category: 50 round photo, yellow line under the open one.
export function PhotoCategory({ label, photo, on, onClick }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} style={{ ...bare, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '4px 0 9px', width: 72, flexShrink: 0, fontSize: 13, fontWeight: on ? 600 : 500, color: on ? D.ink : D.mut, boxShadow: on ? `inset 0 -2.5px 0 ${D.brass}` : 'none' }}>
      <span style={{ width: 50, height: 50, borderRadius: 25, overflow: 'hidden', background: D.soft, display: 'flex', alignItems: 'center', justifyContent: 'center', color: D.mut, fontWeight: 600 }}>
        {photo ? <img src={thumb(photo)} alt="" onError={(e) => { e.currentTarget.replaceWith(label[0]); }} style={{ width: 50, height: 50, objectFit: 'cover', display: 'block' }} /> : label[0]}
      </span>
      <span style={{ maxWidth: 72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
    </button>
  );
}

// Browse button: 58 high, corner 16, floats over the menu.
export function BrowseButton({ onClick, style }) {
  return (
    <button type="button" onClick={onClick} style={{ ...bare, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 600, gap: 2, minHeight: 58, padding: '0 16px', border: `1px solid ${D.bd}`, borderRadius: 16, background: '#FFFFFF', color: D.ink, boxShadow: '0 4px 16px rgba(27,26,23,.12)', ...style }}>
      <TmcIcon name="menu" size={21} stroke={1.7} />
      Browse
    </button>
  );
}

// Browse row: 58 photo, name, what is inside, count.
export function BrowseRow({ photo, name, inside, count, onClick }) {
  return (
    <button type="button" onClick={onClick} style={{ ...bare, display: 'flex', alignItems: 'center', gap: 14, width: '100%', padding: '8px 0', textAlign: 'left', color: D.ink }}>
      <span style={{ width: 58, height: 58, borderRadius: 12, overflow: 'hidden', background: D.soft, flexShrink: 0 }}>
        {photo && <img src={thumb(photo)} alt="" style={{ width: 58, height: 58, objectFit: 'cover', display: 'block' }} />}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontWeight: 600, fontSize: 16 }}>{name}</span>
        {inside && <span style={{ display: 'block', color: D.mut, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inside}</span>}
      </span>
      <span style={{ color: D.mut }}>{count}</span>
    </button>
  );
}

// People picker: 48 square, corner 12.
export function PeoplePicker({ value, onPick, max = 12 }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => {
        const on = Number(value) === n;
        return (
          <button key={n} type="button" aria-pressed={on} onClick={() => onPick(n)} style={{ ...bare, fontWeight: 600, fontSize: 16, width: 48, height: 48, borderRadius: 12, background: on ? D.a : '#FFFFFF', color: on ? '#FFFFFF' : D.ink, border: on ? 0 : `1px solid ${D.bd}` }}>
            {n}
          </button>
        );
      })}
    </div>
  );
}

// Choose size and add-ons sheet: size choice, add-ons, quantity and the main button with the price.
export function OptionSheet({ item, lang, onAdd, onClose, initial, buttonLabel = 'Add' }) {
  const variants = item.variants || [];
  const addons = item.addons || [];
  const [variant, setVariant] = useState(initial?.variant ?? variants[variants.length - 1]?.name);
  const [picked, setPicked] = useState(initial?.addons || []);
  const [qty, setQty] = useState(1);
  const base = variants.length ? variants.find((v) => v.name === variant)?.price || 0 : item.price;
  const each = base + addons.filter((a) => picked.includes(a.name)).reduce((s, a) => s + a.price, 0);
  const toggle = (name) => setPicked((p) => (p.includes(name) ? p.filter((n) => n !== name) : [...p, name]));
  const head = { fontWeight: 600, fontSize: 16, margin: '18px 0 10px' };
  return (
    <Sheet
      title={(lang === 'hi' && item.nameHi) || item.name}
      onClose={onClose}
      footer={
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {!initial && <Qty value={qty} onLess={() => setQty((q) => Math.max(1, q - 1))} onMore={() => setQty((q) => q + 1)} />}
          <MainButton price={each * (initial ? 1 : qty)} onClick={() => onAdd(item, { variant, addons: picked }, qty)}>{buttonLabel}</MainButton>
        </div>
      }
    >
      <div style={{ display: 'flex', gap: 14 }}>
        {item.imageUrl && <img src={thumb(item.imageUrl)} alt="" style={{ width: 76, height: 76, borderRadius: 12, objectFit: 'cover', flexShrink: 0 }} />}
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: D.mut }}>
            <VegMarkNew isVeg={item.isVeg} />
            {item.isVeg === true ? 'Veg' : item.isVeg === false ? 'Non-veg' : ''}
          </div>
          {item.description && <div style={{ color: D.mut, marginTop: 4 }}>{(lang === 'hi' && item.descriptionHi) || item.description}</div>}
        </div>
      </div>
      {variants.length > 0 && (
        <>
          <div style={head}>Choose size</div>
          <SizeChoice options={variants} value={variant} onPick={setVariant} />
        </>
      )}
      {addons.length > 0 && (
        <>
          <div style={head}>Add-ons</div>
          {addons.map((a) => (
            <AddOn key={a.name} name={a.name} price={a.price} checked={picked.includes(a.name)} onToggle={() => toggle(a.name)} />
          ))}
        </>
      )}
    </Sheet>
  );
}

// Header: restaurant logo square with the yellow line, name, table; or back + title on inner screens.
export function HeaderNew({ tableNumber, restaurantName, title, onBack, right }) {
  const name = restaurantName || 'Menu';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px 10px', background: 'var(--bg, #FAF9F6)', flexShrink: 0, color: D.ink }}>
      {onBack ? (
        <>
          <RoundButton icon="back" label="Back" onClick={onBack} />
          <div style={{ flex: 1, minWidth: 0, fontFamily: 'var(--font-head, inherit)', fontWeight: 500, fontSize: 24, lineHeight: 1.2 }}>{title}</div>
          {tableNumber ? <span style={{ color: D.mut, whiteSpace: 'nowrap' }}>Table {tableNumber}</span> : null}
        </>
      ) : (
        <>
          <span style={{ width: 42, height: 42, borderRadius: 10, background: '#1B1A17', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-head, serif)', fontSize: 16, boxShadow: `inset 0 -3px 0 ${D.brass}`, flexShrink: 0 }}>
            {name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: 'var(--font-head, inherit)', fontWeight: 500, fontSize: 22, lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
            {tableNumber && <div style={{ color: D.mut, fontSize: 14 }}>Table {tableNumber}</div>}
          </div>
          {right}
        </>
      )}
    </div>
  );
}

// Call waiter: 44 high, full round, on linen.
export function CallWaiterButton({ onClick }) {
  return (
    <button type="button" onClick={onClick} style={{ ...bare, display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: 14, background: D.soft, color: D.ink, borderRadius: 99, minHeight: 44, padding: '0 16px 0 12px', flexShrink: 0 }}>
      <TmcIcon name="call-waiter" size={20} stroke={1.7} />
      Waiter
    </button>
  );
}
