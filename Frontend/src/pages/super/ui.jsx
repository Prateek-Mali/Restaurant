// Small building blocks for the super admin panel, in the app's existing palette.

export const C = {
  bg: 'var(--bg, #F7F7F7)',
  card: '#FFFFFF',
  line: 'var(--border, #E5E7EB)',
  ink: 'var(--text, #111111)',
  body: 'var(--muted, #374151)',
  muted: 'var(--muted, #6B7280)',
  accent: 'var(--accent, #DC2626)',
  accentSoft: 'var(--accent-light, #FEECEC)',
  accentInk: 'var(--accent-dark, #B91C1C)',
  good: 'var(--green, #15803D)',
  goodSoft: 'var(--green-bg, #DCFCE7)',
  warnSoft: 'var(--amber-bg, #FFF1D6)',
  warnInk: 'var(--amber, #9A6A00)',
};

export function PageTitle({ title, subtitle, action }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, gap: 16 }}>
      <div>
        <div style={{ fontFamily: 'var(--font-head, Inter), system-ui, sans-serif', fontWeight: 'var(--head-weight, 800)', fontSize: 24, color: C.ink }}>{title}</div>
        {subtitle && <div style={{ fontSize: 'var(--fs-13, 13px)', color: C.muted, marginTop: 4 }}>{subtitle}</div>}
      </div>
      {action}
    </div>
  );
}

export function Card({ children, style }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: 20, ...style }}>{children}</div>
  );
}

const BTN = {
  primary: { background: C.accent, color: '#fff', border: 'none' },
  dark: { background: C.ink, color: '#fff', border: 'none' },
  ghost: { background: '#fff', color: C.body, border: `1.5px solid ${C.line}` },
  danger: { background: '#fff', color: C.accentInk, border: `1.5px solid ${C.accentSoft}` },
};

export function Btn({ kind = 'ghost', disabled, onClick, children, type = 'button', style, ...rest }) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled}
      onClick={onClick}
      style={{
        padding: '9px 16px',
        borderRadius: 10,
        fontWeight: 700,
        fontSize: 'var(--fs-13, 13px)',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.55 : 1,
        fontFamily: 'inherit',
        ...BTN[kind],
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function Field({ label, hint, ...inputProps }) {
  return (
    <label style={{ display: 'block', marginBottom: 14 }}>
      <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: C.body, marginBottom: 6 }}>{label}</div>
      <input
        {...inputProps}
        style={{
          width: '100%',
          boxSizing: 'border-box',
          padding: '10px 12px',
          borderRadius: 10,
          border: `1.5px solid ${C.line}`,
          fontSize: 'var(--fs-14, 14px)',
          color: C.ink,
          outline: 'none',
          fontFamily: 'inherit',
        }}
      />
      {hint && <div style={{ fontSize: 'var(--fs-11-5, 11.5px)', color: C.muted, marginTop: 4 }}>{hint}</div>}
    </label>
  );
}

// Like Field, with a list to pick from. options: [[value, name]].
export function Choice({ label, hint, options, ...selectProps }) {
  return (
    <label style={{ display: 'block', marginBottom: 14 }}>
      <div style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, color: C.body, marginBottom: 6 }}>{label}</div>
      <select {...selectProps} style={{ width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '10px 12px', borderRadius: 10, border: `1.5px solid ${C.line}`, background: '#FFFFFF', fontSize: 'var(--fs-14, 14px)', color: C.ink, fontFamily: 'inherit' }}>
        {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
      {hint && <div style={{ fontSize: 'var(--fs-11-5, 11.5px)', color: C.muted, marginTop: 4 }}>{hint}</div>}
    </label>
  );
}

// Active / Suspended / Expired, from the server's blockReason.
export function StatusBadge({ blockReason }) {
  const look = {
    null: { label: 'Active', bg: C.goodSoft, fg: C.good },
    suspended: { label: 'Suspended', bg: C.accentSoft, fg: C.accentInk },
    expired: { label: 'Plan expired', bg: C.warnSoft, fg: C.warnInk },
  }[blockReason ?? null];
  return (
    <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 999, fontSize: 'var(--fs-12, 12px)', fontWeight: 700, background: look.bg, color: look.fg }}>
      {look.label}
    </span>
  );
}

export function Modal({ title, onClose, children, width = 460 }) {
  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(43,36,32,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 20 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: '#fff', borderRadius: 16, padding: 24, width, maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box' }}
      >
        <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 800, fontSize: 18, color: C.ink, marginBottom: 18 }}>{title}</div>
        {children}
      </div>
    </div>
  );
}

export function ErrorText({ children }) {
  if (!children) return null;
  return <div style={{ color: C.accentInk, fontSize: 'var(--fs-13, 13px)', fontWeight: 600, margin: '4px 0 12px' }}>{children}</div>;
}

export const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export function timeAgo(date) {
  if (!date) return 'Never';
  const mins = Math.round((Date.now() - new Date(date).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export const dateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
export const dateText = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No expiry');

// Last part of a pop-up form: the error, then Cancel and the main button.
export function FormEnd({ error, onCancel, children, disabled }) {
  return (
    <>
      <ErrorText>{error}</ErrorText>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <Btn onClick={onCancel}>Cancel</Btn>
        <Btn kind="primary" type="submit" disabled={disabled}>{children}</Btn>
      </div>
    </>
  );
}
