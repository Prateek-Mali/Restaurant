import { useEffect, useState } from 'react';
import tableService from '../../services/tableService';
import { getBestLocation } from '../../utils/location';
import { useIsNew } from '../../hooks/useLook';
import { LocationTmc } from './LocationTmc';
import { OnOff } from './Classic';
import { Problem } from '../Problem';
import { apiMessage } from '../../utils/apiMessage';

// Admin sets the restaurant's spot once; then customer QR orders are taken only near it.
// children: other cards the 2nd design shows beside the map.
export function LocationSetting({ children }) {
  const isNew = useIsNew();
  const [loc, setLoc] = useState(null);
  const [radius, setRadius] = useState(100);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const [failed, setFailed] = useState(false);
  function load() {
    setFailed(false);
    tableService
      .getLocation()
      .then((l) => {
        setLoc(l);
        setRadius(l.radius || 100);
      })
      .catch(() => setFailed(true));
  }
  useEffect(load, []);
  const problem = failed && <Problem onRetry={load}>Could not load the location check. Check the internet and try again.</Problem>;
  if (!loc && !isNew) return problem || null;
  const hasSpot = loc?.lat != null;
  const on = Boolean(loc?.on);

  // Gives back true when it was saved.
  async function save(body) {
    setBusy(true);
    let ok = false;
    try {
      const l = await tableService.setLocation(body);
      setLoc(l);
      setRadius(l.radius || 100);
      ok = true;
    } catch (err) {
      setMsg(apiMessage(err, 'Could not save the location check. Check the internet and try again.'));
    }
    setBusy(false);
    return ok;
  }

  // Off keeps the saved spot, so turning it on again needs no phone and no GPS.
  function flip() {
    setMsg('');
    if (on) save({ off: true });
    else if (hasSpot) save({ on: true });
    else useHere();
  }

  function useHere() {
    setMsg('');
    setBusy(true);
    setMsg('Getting an exact location… (up to 20 seconds)');
    getBestLocation({ goodEnough: 25, maxWait: 20000 }).then(
      async (p) => {
        if (p.accuracy > 150) {
          setBusy(false);
          return setMsg(`Not saved: this device's location is too rough (±${Math.round(p.accuracy)} m), so the spot would be wrong. Do this from a phone with location/GPS on, standing inside the restaurant.`);
        }
        if (await save({ lat: p.lat, lng: p.lng, radius: Number(radius) })) setMsg(`Saved (±${Math.round(p.accuracy)} m).`);
      },
      (err) => {
        setBusy(false);
        setMsg(
          err.code === 1
            ? 'Location permission was refused. Allow location for this site (lock icon next to the address) and try again.'
            : "Couldn't get your location. Turn on location on this device and try again. In Brave, also turn on Settings → Privacy → \"Use Google services for location\", or do this from your phone."
        );
      }
    );
  }

  if (isNew)
    return (
      <>
      {problem}
      <LocationTmc {...{ loc, on, hasSpot, setRadius, busy, msg }} radius={Number(radius) || 100} onHere={useHere} onSave={() => save({ lat: loc.lat, lng: loc.lng, radius: Number(radius) })} onFlip={flip}>
        {children}
      </LocationTmc>
      </>
    );

  const btn = { padding: '9px 14px', borderRadius: 10, border: '1px solid var(--border-strong, #D1D5DB)', background: '#fff', color: 'var(--muted, #374151)', fontWeight: 500, fontSize: 'var(--fs-14, 14px)', cursor: 'pointer', fontFamily: 'inherit' };
  const r = Number(radius) || 100;
  const circle = 60 + (Math.min(1000, Math.max(30, r)) / 1000) * 120; // 60–180 px, grows with the distance
  return (
    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', background: '#fff', border: '1px solid var(--border, #E5E7EB)', borderRadius: 14, padding: 20, marginBottom: 26, boxShadow: '0 1px 2px rgba(0,0,0,0.04)' }}>
      <div style={{ flex: '1 1 300px', minHeight: 190, borderRadius: 12, border: '1px solid var(--border, #E5E7EB)', background: 'var(--soft, #F1F5F9)', backgroundImage: 'linear-gradient(var(--border, #E2E8F0) 1px, transparent 1px), linear-gradient(90deg, var(--border, #E2E8F0) 1px, transparent 1px)', backgroundSize: '32px 32px', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
        <div style={{ width: circle, height: circle, borderRadius: '50%', background: on ? 'rgba(220,38,38,0.12)' : 'rgba(107,114,128,0.10)', border: `2px solid ${on ? 'var(--accent, #DC2626)' : 'var(--faint, #9CA3AF)'}`, display: 'grid', placeItems: 'center', transition: 'width .2s, height .2s' }}>
          <div style={{ width: 34, height: 34, borderRadius: '50%', background: on ? 'var(--accent, #DC2626)' : 'var(--faint, #9CA3AF)', display: 'grid', placeItems: 'center' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
          </div>
        </div>
      </div>

      <div style={{ flex: '1 1 340px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ fontWeight: 600, fontSize: 19, color: 'var(--text, #1F2937)' }}>QR ordering location check</div>
          <span style={{ fontSize: 'var(--fs-12-5, 12.5px)', fontWeight: 500, borderRadius: 999, padding: '2px 9px', background: on ? 'var(--green-bg, #DCFCE7)' : 'var(--soft, #F3F4F6)', color: on ? 'var(--green, #15803D)' : 'var(--muted, #6B7280)' }}>{on ? 'ON' : 'OFF'}</span>
          <span style={{ marginLeft: 'auto' }}><OnOff on={on} onClick={flip} disabled={busy} size={44} aria-label="Location check" /></span>
        </div>
        <div style={{ fontSize: 'var(--fs-14-5, 14.5px)', color: 'var(--muted, #4B5563)', lineHeight: 1.55, margin: '6px 0 16px' }}>
          {on ? 'Customers can order from the QR only when their phone is within this distance. Signed-in staff are not checked, so test it on a phone that is not signed in (or a private window). ' : hasSpot ? 'People can order from anywhere. Your spot is saved, so you can turn this on any time. ' : 'Stop orders from people who are not in the restaurant. Stand inside the restaurant with your phone and press the button. '}
          {hasSpot && (
            <a href={`https://maps.google.com/?q=${loc.lat},${loc.lng}`} target="_blank" rel="noreferrer" style={{ color: 'var(--accent, #DC2626)' }}>
              See saved spot on map
            </a>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
          <input aria-label="Distance allowed in metres" type="range" min={30} max={1000} step={10} value={r} onChange={(e) => setRadius(e.target.value)} style={{ flex: 1, accentColor: 'var(--accent, #DC2626)' }} />
          <div style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 'var(--fs-15, 15px)', color: 'var(--text, #1F2937)', minWidth: 64, textAlign: 'right' }}>{r} m</div>
        </div>
        {r > 300 && <span role="note" style={{ color: 'var(--accent-dark, #B91C1C)', fontWeight: 600, display: 'block', marginBottom: 14, fontSize: 'var(--fs-14, 14px)' }}>Too far for a real check: people outside can order too. 100 to 200 m suits most restaurants.</span>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button disabled={busy} onClick={useHere} style={{ ...btn, background: 'var(--text, #1F2937)', color: '#fff', border: 0 }}>
            {busy ? 'Getting location…' : hasSpot ? 'Update to my current spot' : 'Use my current spot'}
          </button>
          {on && (
              <button disabled={busy || r === loc.radius} onClick={() => save({ lat: loc.lat, lng: loc.lng, radius: r })} style={btn}>
                Save distance
              </button>
          )}
        </div>
        {msg && <div style={{ fontSize: 'var(--fs-13-5, 13.5px)', color: 'var(--muted, #4B5563)', marginTop: 10 }}>{msg}</div>}
      </div>
    </div>
  );
}
