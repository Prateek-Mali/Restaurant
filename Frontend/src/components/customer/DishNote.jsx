import { useState } from 'react';

const text = { font: 'inherit', fontSize: 16, minHeight: 44, color: 'var(--text, #1B1A17)' };

// A note for the kitchen on one dish: "less spicy". A small button until it is needed.
export function DishNote({ dish, value = '', onChange }) {
  const [open, setOpen] = useState(false);
  if (!open && !value)
    return (
      <button type="button" aria-label={`Add a note for ${dish}`} onClick={() => setOpen(true)} style={{ ...text, alignSelf: 'flex-start', border: 0, padding: 0, background: 'transparent', color: 'var(--muted, #57534B)', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}>
        Add a note
      </button>
    );
  return (
    <input
      className="tmc-own"
      aria-label={`Note for ${dish}`}
      placeholder="Less spicy, no onion"
      maxLength={100}
      autoFocus={open}
      enterKeyHint="done"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      style={{ ...text, width: '100%', boxSizing: 'border-box', margin: '6px 0', padding: '0 12px', border: '1px solid var(--border-strong, #C9C4B8)', borderRadius: 10, background: '#FFFFFF' }}
    />
  );
}
