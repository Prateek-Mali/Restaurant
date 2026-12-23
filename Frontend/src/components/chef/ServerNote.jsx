import { Problem } from '../Problem';

// Shown on live staff screens when the last load failed (internet down, server
// waking up), so an empty screen is never mistaken for "no orders".
export function ServerNote({ show, children }) {
  return show ? <Problem>{children || "Can't reach the server. What you see may be old. Retrying every few seconds…"}</Problem> : null;
}
