// Shown on live staff screens when the last load failed (internet down, server
// waking up), so an empty screen is never mistaken for "no orders".
export function ServerNote({ show, children }) {
  if (!show) return null;
  return (
    <div style={{ background: 'var(--accent-light, #FEECEC)', color: 'var(--accent-dark, #B91C1C)', border: '1px solid var(--border, #FCA5A5)', borderRadius: 10, padding: '10px 14px', marginBottom: 16, fontSize: 13.5, fontWeight: 700 }}>
      {children || "Can't reach the server. What you see may be old. Retrying every few seconds…"}
    </div>
  );
}
