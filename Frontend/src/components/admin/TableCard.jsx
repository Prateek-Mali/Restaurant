import { useState } from 'react';

// Prints one table's QR as a standee: restaurant name, table number, big QR, "Scan to order".
export function printQr(table, restaurantName = '') {
  const w = window.open('', '_blank', 'width=420,height=600');
  if (!w) return alert('Allow pop-ups to print the QR.');
  w.document.write(`<!doctype html><title>Table ${table.tableNumber} QR</title>
<body style="font-family:Inter,system-ui,sans-serif;text-align:center;margin:24px;color:var(--text, #1F2937)">
<div style="font-size:18px;font-weight:600">${restaurantName.replace(/</g, '&lt;')}</div>
<div style="font-size:34px;font-weight:700;margin:6px 0 10px">Table ${table.tableNumber}</div>
<img src="${table.qrCodeUrl}" style="width:260px;height:260px">
<div style="font-size:16px;margin-top:8px">Scan to see the menu and order</div></body>`);
  w.document.close();
  const print = () => setTimeout(() => { w.print(); w.close(); }, 200);
  const img = w.document.querySelector('img');
  if (img.complete) print();
  else img.onload = print;
}

const iconBtn = { width: 40, height: 40, flexShrink: 0, display: 'grid', placeItems: 'center', border: '1px solid var(--border, #E5E7EB)', borderRadius: 10, background: '#FFFFFF', cursor: 'pointer' };
const svg = (d, color) => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

export function TableCard({ table, restaurantName, onView, onRegenerate, onArea, onDelete }) {
  const [confirmingRegen, setConfirmingRegen] = useState(false);
  const busy = table.status === 'occupied';

  return (
    <div style={{ background: '#FFFFFF', border: '1px solid var(--border, #E5E7EB)', borderRadius: 14, padding: 18, boxShadow: '0 1px 2px rgba(0,0,0,0.04)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
        <div style={{ fontWeight: 600, fontSize: 18, color: 'var(--text, #1F2937)' }}>
          Table {table.tableNumber}
          {busy && <span style={{ marginLeft: 8, fontSize: 'var(--fs-12, 12px)', fontWeight: 500, color: 'var(--amber, #B45309)', background: 'var(--amber-bg, #FEF3C7)', borderRadius: 999, padding: '2px 8px', verticalAlign: 'middle' }}>In use</span>}
        </div>
        <div onClick={() => onArea(table)} title="Change area" style={{ fontSize: 'var(--fs-13, 13px)', color: table.area ? 'var(--muted, #4B5563)' : 'var(--faint, #9CA3AF)', cursor: 'pointer' }}>
          {table.area || '+ Area'}
        </div>
      </div>

      <div onClick={() => onView(table)} title="Open bigger / download" style={{ alignSelf: 'center', border: '1px solid var(--border, #EEEEEE)', borderRadius: 12, padding: 10, cursor: 'pointer', marginBottom: 14 }}>
        <img src={table.qrCodeUrl} alt={`QR for table ${table.tableNumber}`} style={{ width: 128, height: 128, display: 'block' }} />
      </div>

      {confirmingRegen ? (
        <div style={{ background: 'var(--accent-light, #FEF2F2)', borderRadius: 10, padding: '10px 12px', fontSize: 'var(--fs-13, 13px)', color: 'var(--accent-dark, #991B1B)' }}>
          The old printed QR will stop working.
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button onClick={() => { onRegenerate(table._id); setConfirmingRegen(false); }} style={{ flex: 1, padding: 8, border: 0, borderRadius: 8, background: 'var(--accent, #DC2626)', color: '#fff', fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit' }}>
              Make new QR
            </button>
            <button onClick={() => setConfirmingRegen(false)} style={{ flex: 1, padding: 8, border: '1px solid var(--border, #E5E7EB)', borderRadius: 8, background: '#fff', color: 'var(--muted, #374151)', cursor: 'pointer', fontFamily: 'inherit' }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
          <button onClick={() => printQr(table, restaurantName)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 40, border: '1px solid var(--border, #E5E7EB)', borderRadius: 10, background: '#FFFFFF', color: 'var(--muted, #374151)', fontWeight: 500, fontSize: 'var(--fs-14, 14px)', cursor: 'pointer', fontFamily: 'inherit' }}>
            {svg('M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z', 'var(--muted, #374151)')}
            Print
          </button>
          <button onClick={() => setConfirmingRegen(true)} title="New QR (old one stops working)" style={iconBtn}>
            {svg('M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5', 'var(--muted, #6B7280)')}
          </button>
          <button onClick={() => onDelete(table)} title="Delete table" style={iconBtn}>
            {svg('M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6', 'var(--accent, #DC2626)')}
          </button>
        </div>
      )}
    </div>
  );
}
