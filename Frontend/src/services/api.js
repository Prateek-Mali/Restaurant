import axios from 'axios';
import { keepNewToken } from '../utils/session';
import { askBox } from '../utils/askBox';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// A staff session ends the moment the super admin suspends the restaurant (or the
// plan expires, or the login is turned off): sign out and show why on the login
// page, instead of leaving screens that silently fail. Customer pages handle the
// same response themselves, so they are left alone.
api.interceptors.response.use(
  (response) => {
    keepNewToken(response.headers['x-new-token'], response.config.headers.Authorization?.slice(7));
    return response;
  },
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
    // A discount above the admin's limit: ask why, and for the admin's PIN when it is not the admin (approveDiscount in the same file).
    if (data?.code === 'APPROVAL_NEEDED' || data?.code === 'APPROVAL_WRONG') {
      const [reason, pin] = (await askBox({
        title: 'Big discount',
        text: data.pin ? 'This discount is above the limit. The admin writes why, and types their payment PIN.' : 'This discount is above your limit. Write why you give it.',
        error: data.code === 'APPROVAL_WRONG' ? "That is not the admin's PIN." : '',
        ok: 'Approve',
        fields: [{ label: 'Reason', input: { type: 'text', required: true, minLength: 3, maxLength: 200, value: decodeURIComponent(error.config.headers['X-Discount-Reason'] || '') } }, ...(data.pin ? [{ label: "Admin's PIN", digits: true }] : [])],
      })) || [];
      if (!reason) throw error;
      error.config.headers['X-Discount-Reason'] = encodeURIComponent(reason);
      if (pin) error.config.headers['X-Admin-Pin'] = pin;
      return api(error.config);
    }
    const onStaffScreen = !window.location.pathname.startsWith('/menu');
    if (status === 403 && onStaffScreen && localStorage.getItem('token') && data?.code === 'RESTAURANT_UNAVAILABLE') {
      localStorage.removeItem('token');
      sessionStorage.setItem('loginNotice', data.message);
      window.location.assign('/login');
    }
    // The login ran out (12 hours without use) or was ended elsewhere: the login page, not screens that quietly fail.
    if (data?.code === 'SIGNED_OUT' && localStorage.getItem('token') && /^\/(haiku|sonnet|oracle|tokens)/.test(window.location.pathname)) {
      localStorage.removeItem('token');
      sessionStorage.setItem('loginNotice', 'Please sign in again.');
      window.location.assign('/login');
    }
    return Promise.reject(error);
  }
);

// The PIN or the approval of a discount was not given, was wrong or is locked: what to show. Otherwise ''.
export const pinRefused = (err) => (/^(PIN|APPROVAL)_/.test(err.response?.data?.code) ? err.response.data.message : '');

export default api;
