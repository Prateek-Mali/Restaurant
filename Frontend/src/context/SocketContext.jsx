import { createContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import authService from '../services/authService';

export const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    const instance = io(import.meta.env.VITE_SOCKET_URL || undefined, { autoConnect: true });
    setSocket(instance);

    // The server itself cut this screen off: the login was removed, turned off or got a new password.
    // Show the login page, not a kitchen screen that stays quiet.
    instance.on('disconnect', async (reason) => {
      if (reason !== 'io server disconnect') return;
      await new Promise((go) => setTimeout(go, 1500)); // I changed my own password: its new token is just being saved
      if (!localStorage.getItem('token')) return instance.connect(); // I tapped Sign out
      const refused = await authService.getMe().then(() => false, (err) => [401, 403].includes(err.response?.status));
      if (!refused || window.location.pathname.startsWith('/menu')) return instance.connect();
      localStorage.removeItem('token');
      sessionStorage.setItem('loginNotice', 'You were signed out because this login was changed. Please sign in again.');
      window.location.assign('/login');
    });

    return () => {
      instance.disconnect();
    };
  }, []);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}
