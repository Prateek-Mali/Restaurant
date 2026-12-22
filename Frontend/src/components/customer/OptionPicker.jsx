import { useState } from 'react';
import { formatCurrency } from '../../utils/formatCurrency';
import { VegMark, thumb } from './MenuItemCard';
import { useIsNew } from '../../hooks/useLook';
import { OptionSheet } from '../tmc/Customer';

// Bottom sheet for a dish with sizes and/or add-ons: pick one size, tick any add-ons.
// From the menu it also has a quantity stepper; editing a cart line (initial given) doesn't.
function OldOptionPicker({ item, lang, onAdd, onClose, initial, buttonLabel = 'Add' }) {
  const variants = item.variants || [];
  const addons = item.addons || [];
  const [variant, setVariant] = useState(initial?.variant ?? variants[variants.length - 1]?.name);
  const [picked, setPicked] = useState(initial?.addons || []);
  const [qty, setQty] = useState(1);

  const base = variants.length ? variants.find((v) => v.name === variant)?.price || 0 : item.price;
  const each = base + addons.filter((a) => picked.includes(a.name)).reduce((s, a) => s + a.price, 0);
  const toggle = (name) => setPicked((p) => (p.includes(name) ? p.filter((n) => n !== name) : [...p, name]));
  const heading = { fontSize: 15, fontWeight: 600, color: 'var(--text, #1F1A17)', margin: '20px 0 10px' };
  const step = { width: 44, height: 50, border: 0, background: 'transparent', fontSize: 22, color: 'var(--text, #1F1A17)', cursor: 'pointer', fontFamily: 'inherit' };

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(31,26,23,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 50 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: '88vh', display: 'flex', flexDirection: 'column', background: 'var(--bg, #FFFBF5)', borderRadius: '22px 22px 0 0', boxSizing: 'border-box', fontFamily: 'var(--font, Inter), system-ui, sans-serif' }}>
        <div style={{ width: 40, height: 4, borderRadius: 4, background: 'var(--border-strong, #D6CCBF)', margin: '10px auto 0' }} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px' }}>
          <div style={{ fontWeight: 600, fontSize: 19, color: 'var(--text, #1F1A17)' }}>Customise</div>
          <button onClick={onClose} aria-label="Close" style={{ width: 40, height: 40, border: 0, background: 'transparent', fontSize: 22, color: 'var(--muted, #57534E)', cursor: 'pointer' }}>✕</button>
        </div>

        <div style={{ overflowY: 'auto', padding: '0 20px 8px' }}>
          <div style={{ display: 'flex', gap: 14, paddingBottom: 16, borderBottom: '1px solid var(--border, #EDE6DC)' }}>
            {item.imageUrl && <img src={thumb(item.imageUrl)} alt="" style={{ width: 80, height: 80, borderRadius: 12, objectFit: 'cover', flexShrink: 0 }} />}
            <div style={{ minWidth: 0 }}>
              {(item.isVeg === true || item.isVeg === false) && (
                <div style={{ fontSize: 12.5, color: item.isVeg ? 'var(--green, #15803D)' : 'var(--accent-dark, #B91C1C)', marginBottom: 2 }}>
                  <VegMark isVeg={item.isVeg} />
                  {item.isVeg ? 'Veg' : 'Non-veg'}
                </div>
              )}
              <div style={{ fontWeight: 600, fontSize: 20, color: 'var(--text, #1F1A17)' }}>{(lang === 'hi' && item.nameHi) || item.name}</div>
              {item.description && <div style={{ fontSize: 13.5, color: 'var(--muted, #6B6259)', lineHeight: 1.45, marginTop: 4 }}>{(lang === 'hi' && item.descriptionHi) || item.description}</div>}
            </div>
          </div>

          {variants.length > 0 && (
            <>
              <div style={heading}>Choose size</div>
              <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 12, background: 'var(--soft, #F5EFE7)' }}>
                {variants.map((v) => {
                  const on = variant === v.name;
                  return (
                    <button key={v.name} onClick={() => setVariant(v.name)} style={{ flex: 1, padding: '10px 6px', border: 0, borderRadius: 9, cursor: 'pointer', fontFamily: 'inherit', background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 3px rgba(0,0,0,0.1)' : 'none', color: on ? 'var(--text, #1F1A17)' : 'var(--muted, #6B6259)', fontWeight: on ? 600 : 400, fontSize: 15, lineHeight: 1.4 }}>
                      {v.name}
                      <div style={{ fontSize: 14 }}>{formatCurrency(v.price)}</div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {addons.length > 0 && (
            <>
              <div style={heading}>Add-ons</div>
              <div style={{ border: '1px solid var(--border, #EDE6DC)', borderRadius: 12, background: '#FFFFFF', overflow: 'hidden' }}>
                {addons.map((a, i) => (
                  <label key={a.name} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '15px 14px', borderTop: i ? '1px solid var(--border, #EDE6DC)' : 0, cursor: 'pointer', fontSize: 15, color: 'var(--text, #1F1A17)' }}>
                    <input type="checkbox" checked={picked.includes(a.name)} onChange={() => toggle(a.name)} style={{ width: 20, height: 20, accentColor: 'var(--accent, #DC2626)', margin: 0 }} />
                    <span style={{ flex: 1 }}>{a.name}</span>
                    <span style={{ color: 'var(--muted, #57534E)' }}>{a.price ? `+${formatCurrency(a.price)}` : 'Free'}</span>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        <div style={{ display: 'flex', gap: 12, padding: '14px 20px 20px', borderTop: '1px solid var(--border, #EDE6DC)' }}>
          {!initial && (
            <div style={{ display: 'flex', alignItems: 'center', border: '1px solid var(--border-strong, #D6CCBF)', borderRadius: 12, background: '#FFFFFF', flexShrink: 0 }}>
              <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Less" style={step}>−</button>
              <div style={{ minWidth: 20, textAlign: 'center', fontWeight: 600, fontSize: 17 }}>{qty}</div>
              <button onClick={() => setQty((q) => q + 1)} aria-label="More" style={step}>+</button>
            </div>
          )}
          <button onClick={() => onAdd(item, { variant, addons: picked }, qty)} style={{ flex: 1, height: 52, border: 0, borderRadius: 12, background: 'var(--accent, #DC2626)', color: '#fff', fontWeight: 600, fontSize: 17, cursor: 'pointer', fontFamily: 'inherit' }}>
            {buttonLabel} · {formatCurrency(each * (initial ? 1 : qty))}
          </button>
        </div>
      </div>
    </div>
  );
}


export function OptionPicker(props) {
  return useIsNew() ? <OptionSheet {...props} /> : <OldOptionPicker {...props} />;
}
