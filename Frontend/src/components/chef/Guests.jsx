const box = { font: 'inherit', width: 84, height: 44, boxSizing: 'border-box', padding: '0 10px', borderRadius: 10, border: '1px solid var(--border-strong, #C9C4B8)', background: '#FFFFFF', color: 'inherit' };

// How many people ate, for the bill record. Optional: empty never stops a payment.
export function Guests({ value, onChange }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      Guests (optional)
      <input type="text" inputMode="numeric" maxLength={3} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} style={box} />
    </label>
  );
}
export const guestCount = (value) => Number(value) || undefined;
