export function QRCodeModal({ table, onClose }) {
  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(43,36,32,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: '#FFFFFF', borderRadius: 16, padding: 28, width: 320, textAlign: 'center' }}
      >
        <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 700, fontSize: 17, color: 'var(--text, #1F2937)', marginBottom: 16 }}>
          Table {table.tableNumber} QR code
        </div>
        <img src={table.qrCodeUrl} alt={`QR code for table ${table.tableNumber}`} style={{ width: 220, height: 220, marginBottom: 16 }} />
        <div style={{ display: 'flex', gap: 10 }}>
          <a
            href={table.qrCodeUrl}
            download={`table-${table.tableNumber}-qr.png`}
            style={{ flex: 1, textAlign: 'center', padding: 12, borderRadius: 10, background: 'var(--accent, #DC2626)', color: '#fff', fontWeight: 600, fontSize: 'var(--fs-13-5, 13.5px)', cursor: 'pointer', textDecoration: 'none' }}
          >
            Download
          </a>
          <div
            onClick={onClose}
            style={{ flex: 1, textAlign: 'center', padding: 12, borderRadius: 10, border: '1px solid var(--border, #E5E7EB)', fontWeight: 600, fontSize: 'var(--fs-13-5, 13.5px)', color: 'var(--text, #1F2937)', cursor: 'pointer' }}
          >
            Close
          </div>
        </div>
      </div>
    </div>
  );
}
