// Shown on live staff screens when the last load failed (internet down, server
// waking up), so an empty screen is never mistaken for "no orders".
export function ServerNote({ show }) {
  if (!show) return null;
  return (
    <div style={{ background: '#FCE3D6', color: '#C24A26', border: '1px solid #F2B79F', borderRadius: 10, padding: '10px 14px', marginBottom: 16, fontSize: 13.5, fontWeight: 700 }}>
      Can't reach the server. What you see may be old. Retrying every few seconds…
    </div>
  );
}
