import { useState } from 'react';
import { formatCurrency } from '../../utils/formatCurrency';

// Bottom sheet for a dish with sizes and/or add-ons: pick one size, tick any add-ons.
export function OptionPicker({ item, lang, onAdd, onClose, initial, buttonLabel = 'Add to cart' }) {
  const variants = item.variants || [];
  const addons = item.addons || [];
  const [variant, setVariant] = useState(initial?.variant ?? variants[0]?.name);
  const [picked, setPicked] = useState(initial?.addons || []);

  const base = variants.length ? variants.find((v) => v.name === variant)?.price || 0 : item.price;
  const total = base + addons.filter((a) => picked.includes(a.name)).reduce((s, a) => s + a.price, 0);
  const toggle = (name) => setPicked((p) => (p.includes(name) ? p.filter((n) => n !== name) : [...p, name]));

  const row = (selected) => ({
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '12px 14px', borderRadius: 12, cursor: 'pointer',
    border: `1.5px solid ${selected ? '#DE5B33' : '#E7DCCC'}`, background: selected ? '#FCEDE6' : '#fff', fontSize: 14, color: '#2B2420',
  });
  const heading = { fontSize: 12, fontWeight: 700, color: '#8C8073', textTransform: 'uppercase', letterSpacing: 0.4, margin: '14px 0 8px' };

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(43,36,32,0.45)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 50 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: '85vh', overflowY: 'auto', background: '#FAF6F0', borderRadius: '20px 20px 0 0', padding: '20px 20px 24px', boxSizing: 'border-box', fontFamily: "'Public Sans', system-ui, sans-serif" }}>
        <div style={{ fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 17, color: '#2B2420' }}>{(lang === 'hi' && item.nameHi) || item.name}</div>

        {variants.length > 0 && (
          <>
            <div style={heading}>Size (pick one)</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {variants.map((v) => (
                <div key={v.name} onClick={() => setVariant(v.name)} style={row(variant === v.name)}>
                  <span>{variant === v.name ? '◉' : '○'} {v.name}</span>
                  <span style={{ fontWeight: 700 }}>{formatCurrency(v.price)}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {addons.length > 0 && (
          <>
            <div style={heading}>Add-ons (optional)</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {addons.map((a) => (
                <div key={a.name} onClick={() => toggle(a.name)} style={row(picked.includes(a.name))}>
                  <span>{picked.includes(a.name) ? '☑' : '☐'} {a.name}</span>
                  <span style={{ fontWeight: 700 }}>+ {formatCurrency(a.price)}</span>
                </div>
              ))}
            </div>
          </>
        )}

        <div
          onClick={() => onAdd(item, { variant, addons: picked })}
          style={{ marginTop: 18, background: '#DE5B33', color: '#fff', textAlign: 'center', padding: 15, borderRadius: 14, fontFamily: 'Manrope, sans-serif', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}
        >
          {buttonLabel} · {formatCurrency(total)}
        </div>
      </div>
    </div>
  );
}
