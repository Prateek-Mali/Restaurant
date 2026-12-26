import { createContext, useEffect, useState } from 'react';
import authService from '../services/authService';
import { sessionOf } from '../utils/session';
import { applyTheme } from '../utils/theme';
import { setDayEnd } from '../utils/businessDay';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  setDayEnd(user?.restaurant?.dayEndsAt); // before any screen below counts days

  // Another tab signed in, signed out or opened another outlet: reload, so this tab never
  // shows one restaurant while saving to another.
  useEffect(() => {
    const onStorage = (e) => e.key === 'token' && sessionOf(e.newValue) !== sessionOf(e.oldValue) && window.location.reload(); // not when it was only renewed
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      return;
    }

    authService
      .getMe()
      .then((me) => {
        // Staff screens use their restaurant's colours (super admin: always classic).
        if (me.restaurant) applyTheme(me.restaurant.theme);
        setUser(me);
        localStorage.setItem('user', JSON.stringify(me));
      })
      .catch((err) => {
        // No internet (no reply at all): stay signed in as the last known user, so the
        // Quick bill screen works offline. A real "not allowed" reply signs out.
        const last = localStorage.getItem('user');
        if (!err.response && last) setUser(JSON.parse(last));
        else localStorage.removeItem('token');
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const { token, user: loggedInUser } = await authService.login(email, password);
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(loggedInUser));
    if (loggedInUser.restaurant) applyTheme(loggedInUser.restaurant.theme);
    setUser(loggedInUser);
    return loggedInUser;
  }

  // An owner opens another outlet. A full page load, so nothing of the old one stays on screen.
  async function openOutlet(id) {
    const { token, user: next } = await authService.openOutlet(id);
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(next));
    localStorage.removeItem('kdsStation'); // the other outlet may not have this kitchen station
    window.location.assign('/sonnet');
  }

  function logout() {
    const token = localStorage.getItem('token');
    if (token) authService.logout(token).catch(() => {}); // without internet it ends by itself within 12 hours
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, logout, openOutlet }}>
      {children}
    </AuthContext.Provider>
  );
}
