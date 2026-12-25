import { useIsNew } from '../../hooks/useLook';
import { HeaderNew } from '../tmc/Customer';

export const initials = (name = '') => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return (w.length > 1 ? w.map((x) => x[0]).join('') : name.slice(0, 3)).slice(0, 3).toUpperCase();
};
const pill = { padding: '6px 12px', borderRadius: 999, background: 'var(--soft, #F5EFE7)', color: 'var(--text, #1F1A17)', fontSize: 13, fontWeight: 500, flexShrink: 0 };

function OldCustomerHeader({ home, tableNumber, restaurantName, title, onBack }) {
  return (
    <div style={{ padding: '16px 18px 12px', boxSizing: 'border-box', background: 'var(--bg, #FFFBF5)', borderBottom: onBack ? '1px solid var(--border, #EDE6DC)' : 0, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
      {onBack ? (
        <>
          <button onClick={onBack} aria-label="Back" style={{ width: 40, height: 40, border: 0, background: 'transparent', cursor: 'pointer', display: 'grid', placeItems: 'center', marginLeft: -8 }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--text, #1F1A17)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
          </button>
          <div style={{ flex: 1, textAlign: 'center', fontWeight: 600, fontSize: 19, color: 'var(--text, #1F1A17)' }}>{title}</div>
          <div style={{ minWidth: 40, textAlign: 'right', fontSize: 14, color: 'var(--muted, #57534E)', whiteSpace: 'nowrap' }}>{tableNumber ? `Table ${tableNumber}` : ''}</div>
        </>
      ) : (
        <>
          <a className="home-link" title="Home" href={home} style={{ flex: 1, minWidth: 0, minHeight: 44, display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--accent, #DC2626)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{initials(restaurantName || 'Menu')}</div>
          <div style={{ flex: 1, minWidth: 0, fontWeight: 600, fontSize: 19, color: 'var(--text, #1F1A17)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{restaurantName || 'Menu'}</div>
          </a>
          {tableNumber && <div style={pill}>Table {tableNumber}</div>}
        </>
      )}
    </div>
  );
}

export function CustomerHeader(props) {
  return useIsNew() ? <HeaderNew {...props} /> : <OldCustomerHeader {...props} />;
}
