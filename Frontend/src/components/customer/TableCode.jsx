// The table code: shown on phones that are on the bill, asked from the others (backend/src/utils/tableGuard.js).
export function ShowCode({ code }) {
  if (!code) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', borderRadius: 14, background: 'var(--soft, #F5EFE7)', color: 'var(--text, #1F1A17)' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 16 }}>Table code</div>
        <div style={{ fontSize: 14.5, lineHeight: 1.4, color: 'var(--muted, #57534E)' }}>Friends at your table need it to order from their phone. Don't share it with others.</div>
      </div>
      <strong style={{ fontSize: 28, letterSpacing: 4, fontVariantNumeric: 'tabular-nums' }}>{code}</strong>
    </div>
  );
}

export function AskCode({ value, onChange }) {
  return (
    <label style={{ display: 'block', marginTop: 14, padding: 16, borderRadius: 14, background: 'var(--soft, #F5EFE7)', color: 'var(--text, #1F1A17)' }}>
      <span style={{ display: 'block', fontWeight: 600, fontSize: 16 }}>Table code</span>
      <span style={{ display: 'block', margin: '3px 0 10px', fontSize: 14.5, lineHeight: 1.4, color: 'var(--muted, #57534E)' }}>Someone at this table has already ordered. Ask them for the 4 numbers on their order screen, or call a waiter.</span>
      <input value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="off" placeholder="0000" style={{ width: 130, minHeight: 48, boxSizing: 'border-box', padding: '0 14px', borderRadius: 12, border: '1px solid var(--border-strong, #D6CCBF)', background: '#FFFFFF', color: 'inherit', fontFamily: 'inherit', fontSize: 24, fontWeight: 700, letterSpacing: 5 }} />
    </label>
  );
}
