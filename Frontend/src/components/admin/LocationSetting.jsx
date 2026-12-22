import { useEffect, useState } from 'react';
import tableService from '../../services/tableService';

// Admin sets the restaurant's spot once; then customer QR orders are taken only near it.
export function LocationSetting() {
  const [loc, setLoc] = useState(null);
  const [radius, setRadius] = useState(100);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    tableService
      .getLocation()
      .then((l) => {
        setLoc(l);
        setRadius(l.radius || 100);
      })
      .catch(() => {});
  }, []);
  if (!loc) return null;
  const on = loc.lat != null;

  async function save(body) {
    setBusy(true);
    try {
      const l = await tableService.setLocation(body);
      setLoc(l);
      setRadius(l.radius || 100);
    } catch (err) {
      setMsg(err.response?.data?.message || 'Could not save');
    }
    setBusy(false);
  }

  function useHere() {
    setMsg('');
    if (!navigator.geolocation) return setMsg('This browser cannot share location.');
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        await save({ lat: p.coords.latitude, lng: p.coords.longitude, radius: Number(radius) });
        setMsg(p.coords.accuracy > 100 ? `Saved, but the phone's GPS was rough (±${Math.round(p.coords.accuracy)} m). Try again near a window or outside the door for a better spot.` : `Saved (±${Math.round(p.coords.accuracy)} m).`);
      },
      () => {
        setBusy(false);
        setMsg('Location permission was refused. Allow location for this site and try again.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  const btn = { padding: '8px 12px', borderRadius: 10, border: '1px solid #E7DCCC', background: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' };
  return (
    <div style={{ background: '#fff', border: '1px solid #E7DCCC', borderRadius: 14, padding: '14px 18px', marginBottom: 20 }}>
      <div style={{ fontWeight: 700, fontSize: 14, color: '#2B2420' }}>Location check: {on ? `ON, within ${loc.radius} m` : 'OFF'}</div>
      <div style={{ fontSize: 12.5, color: '#8C8073', margin: '2px 0 10px' }}>
        {on
          ? 'Customers can order from the QR only when their phone is near the restaurant. Staff are never checked.'
          : 'Stop orders from people who are not in the restaurant. Stand inside the restaurant with your phone and press the button.'}
        {on && (
          <>
            {' '}
            <a href={`https://maps.google.com/?q=${loc.lat},${loc.lng}`} target="_blank" rel="noreferrer" style={{ color: '#DE5B33' }}>
              See saved spot on map
            </a>
          </>
        )}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={{ fontSize: 13, color: '#5C524A' }}>
          Allowed distance{' '}
          <input type="number" min={30} max={1000} step={10} value={radius} onChange={(e) => setRadius(e.target.value)} style={{ ...btn, width: 80, fontWeight: 400 }} /> m
        </label>
        <button disabled={busy} onClick={useHere} style={{ ...btn, background: '#2B2420', color: '#fff', border: 0 }}>
          {busy ? 'Getting location…' : on ? 'Update to my current spot' : 'Use my current spot'}
        </button>
        {on && (
          <>
            <button disabled={busy || Number(radius) === loc.radius} onClick={() => save({ lat: loc.lat, lng: loc.lng, radius: Number(radius) })} style={btn}>
              Save distance
            </button>
            <button disabled={busy} onClick={() => save({ off: true })} style={btn}>
              Turn off
            </button>
          </>
        )}
      </div>
      {msg && <div style={{ fontSize: 12.5, color: '#5C524A', marginTop: 8 }}>{msg}</div>}
    </div>
  );
}
