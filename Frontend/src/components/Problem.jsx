const button = { font: 'inherit', minHeight: 44, padding: '0 16px', borderRadius: 10, border: '1px solid currentColor', background: '#FFFFFF', color: 'inherit', cursor: 'pointer' };
const floating = { position: 'fixed', left: '50%', bottom: 20, transform: 'translateX(-50%)', width: 'min(480px, calc(100vw - 32px))', boxSizing: 'border-box', zIndex: 90, margin: 0, boxShadow: '0 8px 30px rgba(0,0,0,0.25)' };

// Red box that says what failed. Its colours come from the look (Ink, Chilli, Classic).
// onRetry: something did not load, adds "Try again". onClose: something did not save, floats over the page.
export function Problem({ children, onRetry, onClose, style }) {
  return (
    <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', background: 'var(--accent-light, #FEECEC)', color: 'var(--accent-dark, #B91C1C)', border: '1px solid var(--border, #FCA5A5)', borderRadius: 10, padding: '10px 14px', marginBottom: 16, fontFamily: 'var(--font, Inter), system-ui, sans-serif', fontSize: 'var(--fs-13-5, 13.5px)', fontWeight: 700, ...(onClose && floating), ...style }}>
      <span style={{ flex: '1 1 200px' }}>{children}</span>
      {onRetry && <button type="button" onClick={() => onRetry()} style={button}>Try again</button>}
      {onClose && <button type="button" onClick={onClose} style={button}>OK</button>}
    </div>
  );
}
