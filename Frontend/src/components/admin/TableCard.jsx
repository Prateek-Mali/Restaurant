import { useState } from 'react';

const qrStripe = 'repeating-linear-gradient(45deg,#111111 0px,#111111 3px,#F3F4F6 3px,#F3F4F6 6px)';

export function TableCard({ table, onView, onRegenerate, onArea, onDelete }) {
  const [confirmingRegen, setConfirmingRegen] = useState(false);
  const isAvailable = table.status === 'available';

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.4fr 2fr', padding: '14px 20px', borderTop: '1px solid #E5E7EB', alignItems: 'center' }}>
      <div>
        <div style={{ fontFamily: 'Inter, system-ui, sans-serif', fontWeight: 800, fontSize: 15, color: '#111111' }}>Table {table.tableNumber}</div>
        <div onClick={() => onArea(table)} title="Set area" style={{ fontSize: 11.5, color: table.area ? '#DC2626' : '#9CA3AF', fontWeight: 700, cursor: 'pointer', marginTop: 2 }}>
          {table.area || '+ Area'}
        </div>
      </div>
      <div
        style={{
          fontSize: 11.5,
          fontWeight: 700,
          padding: '3px 8px',
          borderRadius: 999,
          display: 'inline-block',
          background: isAvailable ? '#DCFCE7' : '#FDF0DC',
          color: isAvailable ? '#15803D' : '#B8862C',
          width: 'fit-content',
        }}
      >
        {isAvailable ? 'Available' : 'Occupied'}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 36, height: 36, borderRadius: 8, background: qrStripe, cursor: 'pointer' }} onClick={() => onView(table)} />
        <div style={{ fontFamily: 'monospace', fontSize: 11, color: '#6B7280' }}>{table.tableId.slice(0, 8)}</div>
      </div>

      {confirmingRegen ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#FEECEC', borderRadius: 10, padding: '8px 12px' }}>
          <div style={{ fontSize: 12, color: '#B91C1C', fontWeight: 600 }}>Old QR will stop working —</div>
          <div
            onClick={() => {
              onRegenerate(table._id);
              setConfirmingRegen(false);
            }}
            style={{ fontSize: 12, fontWeight: 800, color: '#fff', background: '#DC2626', padding: '5px 10px', borderRadius: 7, cursor: 'pointer' }}
          >
            Regenerate
          </div>
          <div onClick={() => setConfirmingRegen(false)} style={{ fontSize: 12, fontWeight: 700, color: '#6B7280', cursor: 'pointer' }}>
            Cancel
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 16 }}>
          <div onClick={() => onView(table)} style={{ fontSize: 12.5, fontWeight: 700, color: '#111111', cursor: 'pointer', textDecoration: 'underline' }}>
            View
          </div>
          <div onClick={() => setConfirmingRegen(true)} style={{ fontSize: 12.5, fontWeight: 700, color: '#9CA3AF', cursor: 'pointer', textDecoration: 'underline' }}>
            Regenerate
          </div>
          <div onClick={() => onDelete(table._id)} style={{ fontSize: 12.5, fontWeight: 700, color: '#9CA3AF', cursor: 'pointer', textDecoration: 'underline' }}>
            Delete
          </div>
        </div>
      )}
    </div>
  );
}
