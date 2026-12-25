import { D } from '../tmc/Customer';
import { StaffButton, Switch } from '../tmc/Staff';
import { GREEN, Panel, RED, col, small } from '../tmc/Admin';

// Location card of the 2nd design: map circle on the left, distance and the page's other cards (children) on the right.
export function LocationTmc({ loc, on, hasSpot, radius, setRadius, busy, msg, onHere, onSave, onFlip, children }) {
  const size = 40 + Math.sqrt(radius / 1000) * 60; // 50 at 30 m, 100 at 1000 m
  const main = on ? 'var(--accent, #1B1A17)' : 'var(--faint, #8C877B)';
  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'stretch' }}>
      {loc && (
        <Panel title={`Location check is ${on ? 'on' : 'off'}`} icon="location" style={{ flex: '3 1 440px' }} right={<Switch on={on} label="Location check" onClick={onFlip} disabled={busy} />}>
          <span style={small}>
            {on ? 'Only people inside the circle can order. Signed-in staff are not checked. ' : hasSpot ? 'People can order from anywhere. Your spot is saved, so you can turn this on any time. ' : 'People can order from anywhere. Stand inside the restaurant with your phone and turn it on. '}
            {hasSpot && <a href={`https://maps.google.com/?q=${loc.lat},${loc.lng}`} target="_blank" rel="noreferrer" style={{ color: D.ink, fontWeight: 600 }}>See saved spot on map</a>}
          </span>
          <svg width="100%" height="310" viewBox="0 0 420 220" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Circle of ${radius} metres around the restaurant`} style={{ display: 'block', borderRadius: 14 }}>
            <rect width="420" height="220" fill="#E4ECE9" />
            <path d="M0 60 420 20M0 170l420 34M90 0l40 220M300 0l-20 220" stroke="#FFFFFF" strokeWidth="14" />
            <path d="M330 120c30-20 60-10 90 0v80h-70c-30-10-40-60-20-80Z" fill="#BFDDE6" />
            <rect x="150" y="30" width="44" height="30" rx="5" fill="#CFDAD6" />
            <rect x="20" y="96" width="52" height="38" rx="5" fill="#CFDAD6" />
            <g style={{ color: main }}>
              <circle cx="208" cy="112" r={size} fill="currentColor" opacity=".16" />
              <circle cx="208" cy="112" r={size} fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="7 6" />
              <path d="M208 128c-13-14-20-24-20-34a20 20 0 0 1 40 0c0 10-7 20-20 34Z" fill="currentColor" />
            </g>
            <circle cx="208" cy="94" r="7.5" fill="#F2A625" />
            <g fill="#1E6B41" stroke="#FFFFFF" strokeWidth="2"><circle cx="180" cy="132" r="7" /><circle cx="236" cy="140" r="7" /></g>
            <circle cx="342" cy="52" r="7" fill={on ? '#A3341F' : '#1E6B41'} stroke="#FFFFFF" strokeWidth="2" />
          </svg>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 16, fontWeight: 600 }}>
            {[[GREEN, 'Can order'], ...(on ? [[RED, 'Too far away']] : [])].map(([c, w]) => (
              <span key={w} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 12, height: 12, borderRadius: 6, background: c }} />{w}</span>
            ))}
          </div>
        </Panel>
      )}
      <div style={{ ...col, gap: 16, flex: '2 1 300px' }}>
        {loc && (
          <Panel>
            <label style={{ ...col, gap: 10, fontWeight: 600 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>Distance<span style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{radius} m</span></span>
              <input aria-label="Distance allowed in metres" type="range" min={30} max={1000} step={10} value={radius} onChange={(e) => setRadius(e.target.value)} style={{ width: '100%', height: 32, margin: 0 }} />
              <span style={{ ...small, display: 'flex', justifyContent: 'space-between', fontWeight: 500 }}><span>30 m</span><span>1000 m</span></span>
            </label>
            {radius > 300 && <span role="note" style={{ color: 'var(--accent-dark, #B91C1C)', fontWeight: 600, fontSize: 16 }}>Too far for a real check: people outside can order too. 100 to 200 m suits most restaurants.</span>}
            {on && <StaffButton icon="yes" disabled={busy || radius === loc.radius} onClick={onSave}>Save distance</StaffButton>}
            <StaffButton kind={on ? 'second' : 'main'} icon="my-spot" disabled={busy} onClick={onHere}>{busy ? 'Please wait…' : 'Use my current spot'}</StaffButton>
            {msg && <span role="status" style={small}>{msg}</span>}
          </Panel>
        )}
        {children}
      </div>
    </div>
  );
}
