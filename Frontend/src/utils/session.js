// Safari blocks cookies between two sites (website on Vercel, server on Render), so the login token stays in this browser.
// It works for 12 hours and is renewed while someone uses the app (backend/src/utils/token.js).

// Which sign-in and outlet a token belongs to: the same after a renewal.
export function sessionOf(token) {
  try {
    const { id, sid, iat, outlet } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return `${id}|${sid || iat}|${outlet || ''}`;
  } catch {
    return token || '';
  }
}

// Saves the renewed token, unless this browser signed out or in as someone else meanwhile.
export function keepNewToken(fresh, sentWith) {
  if (fresh && sentWith && localStorage.getItem('token') === sentWith) localStorage.setItem('token', fresh);
}
