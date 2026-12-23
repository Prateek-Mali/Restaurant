import { thumb, VegMark } from '../customer/MenuItemCard';
import { useState } from 'react';
import { formatCurrency } from '../../utils/formatCurrency';

const stripeOn = 'repeating-linear-gradient(135deg,var(--soft, #F3F4F6) 0px,var(--soft, #F3F4F6) 8px,var(--border, #E5E7EB) 8px,var(--border, #E5E7EB) 16px)';
const stripeOff = 'repeating-linear-gradient(135deg,#ECECEC 0px,#ECECEC 8px,#E0E0E0 8px,#E0E0E0 16px)';

export function MenuItemTable({ items, onToggle, onEdit, onDelete }) {
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  return (
    <div className="admin-table" style={{ background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 16, overflow: 'hidden' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '2.2fr 1.5fr 0.8fr 0.9fr 1fr', padding: '12px 20px', background: 'var(--soft, #F3F4F6)', fontSize: 'var(--fs-12, 12px)', fontWeight: 600, color: 'var(--muted, #6B7280)', textTransform: 'uppercase', letterSpacing: 0.3 }}>
        <div>Item</div>
        <div>Category</div>
        <div>Price</div>
        <div>Available</div>
        <div>Actions</div>
      </div>

      {items.map((m) => {
        const confirming = confirmDeleteId === m._id;
        return (
          <div
            key={m._id}
            style={{ display: 'grid', gridTemplateColumns: '2.2fr 1.5fr 0.8fr 0.9fr 1fr', padding: '14px 20px', borderTop: '1px solid var(--border, #E5E7EB)', alignItems: 'center', opacity: m.isAvailable ? 1 : 0.6 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  flexShrink: 0,
                  background: m.imageUrl ? `url(${thumb(m.imageUrl)}) center/cover` : m.isAvailable ? stripeOn : stripeOff,
                }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 600, fontSize: 'var(--fs-14, 14px)', color: 'var(--text, #1F2937)' }}>
                  <VegMark isVeg={m.isVeg} />
                  {m.name}
                </div>
                <div style={{ fontSize: 'var(--fs-12, 12px)', color: 'var(--muted, #6B7280)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {m.description}
                </div>
              </div>
            </div>
            {/* categoryPath is built server-side from the taxonomy, e.g. "Main Menu · Veg · Rajasthani" */}
            <div style={{ fontSize: 'var(--fs-12, 12px)', color: 'var(--muted, #6B7280)', lineHeight: 1.35 }}>{m.categoryPath}</div>
            <div style={{ fontSize: 'var(--fs-13-5, 13.5px)', fontWeight: 600, color: 'var(--text, #1F2937)' }}>
              {formatCurrency(m.price)}
              {m.stock != null && (
                <div style={{ fontSize: 'var(--fs-11-5, 11.5px)', fontWeight: 600, marginTop: 3, color: m.stock <= 5 ? 'var(--accent-dark, #B91C1C)' : 'var(--green, #15803D)' }}>
                  {m.stock === 0 ? 'Sold out' : `${m.stock} left`}
                </div>
              )}
            </div>
            <div
              onClick={() => onToggle(m._id)}
              style={{
                width: 38,
                height: 22,
                borderRadius: 999,
                background: m.isAvailable ? 'var(--green, #15803D)' : 'var(--border, #E5E7EB)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: m.isAvailable ? 'flex-end' : 'flex-start',
                padding: 2,
                cursor: 'pointer',
                boxSizing: 'border-box',
              }}
            >
              <div style={{ width: 18, height: 18, borderRadius: 999, background: '#fff' }} />
            </div>

            {confirming ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <div
                  onClick={() => {
                    onDelete(m._id);
                    setConfirmDeleteId(null);
                  }}
                  style={{ fontSize: 'var(--fs-12, 12px)', fontWeight: 700, color: '#fff', background: 'var(--accent, #DC2626)', padding: '5px 9px', borderRadius: 7, cursor: 'pointer' }}
                >
                  Delete
                </div>
                <div onClick={() => setConfirmDeleteId(null)} style={{ fontSize: 'var(--fs-12, 12px)', fontWeight: 600, color: 'var(--muted, #6B7280)', cursor: 'pointer' }}>
                  Cancel
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 14 }}>
                <div onClick={() => onEdit(m)} style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: 'var(--text, #1F2937)', cursor: 'pointer', textDecoration: 'underline' }}>
                  Edit
                </div>
                <div onClick={() => setConfirmDeleteId(m._id)} style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: 'var(--faint, #9CA3AF)', cursor: 'pointer', textDecoration: 'underline' }}>
                  Delete
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
