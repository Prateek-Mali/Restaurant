import { THEMES } from '../../utils/theme';

// New / Classic / Chilli. Lives in a sidebar, so it uses the sidebar colours.
export function ThemeSwitch({ value, onPick }) {
  return (
    <>
      <div style={{ fontSize: 12.5, color: 'var(--side-muted, var(--muted, #6B7280))', margin: '0 2px 6px' }}>Look</div>
      <div style={{ display: 'flex', gap: 4, padding: 3, borderRadius: 10, background: 'var(--side-soft, var(--soft, #F3F4F6))', marginBottom: 10 }}>
        {THEMES.map(([key, label]) => {
          const on = value === key;
          return (
            <button key={key} onClick={() => onPick(key)} aria-pressed={on} style={{ flex: 1, padding: '7px 0', border: 0, borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13.5, fontWeight: on ? 600 : 400, background: on ? 'var(--side-on-bg, #FFFFFF)' : 'transparent', color: on ? 'var(--side-on-text, var(--text, #1F2937))' : 'var(--side-muted, var(--muted, #6B7280))', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none' }}>
              {label}
            </button>
          );
        })}
      </div>
    </>
  );
}
