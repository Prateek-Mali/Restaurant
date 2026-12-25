import axios from 'axios';
import { askBox } from '../utils/askBox';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// A staff session ends the moment the super admin suspends the restaurant (or the
// plan expires, or the login is turned off): sign out and show why on the login
// page, instead of leaving screens that silently fail. Customer pages handle the
// same response themselves, so they are left alone.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { status, data } = error.response || {};
    // Money is confirmed with the staff member's payment PIN (backend/src/utils/payPin.js): ask, and send the same request again.
    if (data?.code === 'PIN_NEEDED' || data?.code === 'PIN_WRONG') {
      const [pin] = (await askBox({
        title: 'Your payment PIN',
        text: /"(payMode|mode)":"upi"/.test(error.config.data || '') || error.config.url.startsWith('/collect') ? "First see the money in the restaurant's own UPI app. A screenshot is not proof." : '',
        error: data.code === 'PIN_WRONG' ? 'That PIN is not right.' : '',
        ok: 'Confirm',
        fields: [{ label: 'PIN', digits: true }],
      })) || [];
      if (!pin) throw error;
      error.config.headers['X-Pay-Pin'] = pin;
      const reply = await api(error.config);
      error.config.onPin?.(pin);
      return reply;
    }
    const onStaffScreen = !window.location.pathname.startsWith('/menu');
    if (status === 403 && onStaffScreen && localStorage.getItem('token') && data?.code === 'RESTAURANT_UNAVAILABLE') {
      localStorage.removeItem('token');
      sessionStorage.setItem('loginNotice', data.message);
      window.location.assign('/login');
    }
    return Promise.reject(error);
  }
);

// The PIN was not given, was wrong or is locked: what to show. Otherwise ''.
export const pinRefused = (err) => (err.response?.data?.code?.startsWith('PIN_') ? err.response.data.message : '');

export default api;
