// Parts shared by the Classic admin screens.
export const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '11px 12px',
  borderRadius: 10,
  border: '1px solid var(--border, #E5E7EB)',
  fontSize: 'var(--fs-14, 14px)',
  fontFamily: "'Public Sans', sans-serif",
  color: 'var(--text, #1F2937)',
};

// Page name with a line under it, and a button on the right.
export function ClassicHead({ title, sub, action, onAction }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
      <div>
        <div style={{ fontFamily: 'var(--font-head, Inter), system-ui, sans-serif', fontWeight: 'var(--head-weight, 800)', fontSize: 32, letterSpacing: '-0.02em', color: 'var(--text, #1F2937)' }}>{title}</div>
        <div style={{ fontSize: 'var(--fs-13, 13px)', color: 'var(--muted, #6B7280)', marginTop: 4 }}>{sub}</div>
      </div>
      <div onClick={onAction} style={{ padding: '11px 18px', background: 'var(--accent, #DC2626)', color: '#fff', borderRadius: 12, fontWeight: 600, fontSize: 'var(--fs-13-5, 13.5px)', cursor: 'pointer' }}>
        {action}
      </div>
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <div>
      <div style={{ fontSize: 'var(--fs-12, 12px)', fontWeight: 600, color: 'var(--muted, #6B7280)', marginBottom: 6 }}>{label}</div>
      {children}
    </div>
  );
}

// Green on/off switch. size: width of the switch (38 in tables, 44 in cards).
export function OnOff({ on, onClick, size = 38, disabled, ...rest }) {
  const knob = size === 38 ? 18 : 20;
  return (
    <div
      onClick={disabled ? undefined : onClick}
      role="switch"
      aria-checked={on}
      aria-disabled={disabled}
      {...rest}
      style={{ opacity: disabled ? 0.55 : 1, width: size, height: knob + 4, borderRadius: 999, background: on ? 'var(--green, #15803D)' : 'var(--border, #E5E7EB)', display: 'flex', alignItems: 'center', justifyContent: on ? 'flex-end' : 'flex-start', padding: 2, cursor: 'pointer', boxSizing: 'border-box', flexShrink: 0 }}
    >
      <div style={{ width: knob, height: knob, borderRadius: 999, background: '#fff' }} />
    </div>
  );
}

// Form that slides in on the right, with Cancel and Save under it.
export function Drawer({ title, width, error, saving, saveLabel, onCancel, onSave, children }) {
  const button = { flex: 1, textAlign: 'center', padding: 13, borderRadius: 12, fontSize: 'var(--fs-14, 14px)' };
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(43,36,32,0.35)', display: 'flex', justifyContent: 'flex-end', zIndex: 50 }}>
      <div style={{ background: '#FFFFFF', height: '100vh', width, maxWidth: '92vw', padding: 28, boxSizing: 'border-box', overflowY: 'auto', boxShadow: '-8px 0 30px rgba(0,0,0,0.12)' }}>
        <div style={{ fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontWeight: 700, fontSize: 18, color: 'var(--text, #1F2937)', marginBottom: 18 }}>{title}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{children}</div>
        {error && <div style={{ marginTop: 14, fontSize: 'var(--fs-13, 13px)', color: 'var(--accent-dark, #B91C1C)', fontWeight: 600 }}>{error}</div>}
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          <div onClick={onCancel} style={{ ...button, border: '1px solid var(--border, #E5E7EB)', fontWeight: 600, color: 'var(--text, #1F2937)', cursor: 'pointer' }}>
            Cancel
          </div>
          <div
            onClick={saving ? undefined : onSave}
            style={{ ...button, background: saving ? 'var(--border, #E5E7EB)' : 'var(--accent, #DC2626)', color: saving ? 'var(--muted, #6B7280)' : '#fff', fontWeight: 700, cursor: saving ? 'default' : 'pointer' }}
          >
            {saving ? 'Saving…' : saveLabel}
          </div>
        </div>
      </div>
    </div>
  );
}

const link = { fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' };

// Last column of a table: one normal action, and a red one that asks first. No danger = only the normal action.
export function RowActions({ action, onAction, second, onSecond, danger, confirming, onAsk, onCancel, onDanger }) {
  if (confirming)
    return (
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div onClick={onDanger} style={{ fontSize: 'var(--fs-12, 12px)', fontWeight: 700, color: '#fff', background: 'var(--accent, #DC2626)', padding: '5px 9px', borderRadius: 7, cursor: 'pointer' }}>{danger}</div>
        <div onClick={onCancel} style={{ fontSize: 'var(--fs-12, 12px)', fontWeight: 600, color: 'var(--muted, #6B7280)', cursor: 'pointer' }}>Cancel</div>
      </div>
    );
  return (
    <div style={{ display: 'flex', gap: 14 }}>
      <div onClick={onAction} style={{ ...link, color: 'var(--text, #1F2937)' }}>{action}</div>
      {second && <div onClick={onSecond} style={{ ...link, color: 'var(--text, #1F2937)' }}>{second}</div>}
      {danger && <div onClick={onAsk} style={{ ...link, color: 'var(--faint, #9CA3AF)' }}>{danger}</div>}
    </div>
  );
}
