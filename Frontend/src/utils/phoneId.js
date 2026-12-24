// This phone's own secret id. The server uses it to know who is on a table's bill (backend/src/utils/tableGuard.js).
let id; // kept here too, for a browser that refuses to save
export function phoneId() {
  try {
    id = localStorage.getItem('phoneId') || id;
  } catch { /* not allowed to read */ }
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    try {
      localStorage.setItem('phoneId', id);
    } catch { /* not allowed to save */ }
  }
  return id;
}
