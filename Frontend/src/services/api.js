import axios from 'axios';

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
  (error) => {
    const { status, data } = error.response || {};
    const onStaffScreen = !window.location.pathname.startsWith('/menu');
    if (status === 403 && onStaffScreen && localStorage.getItem('token') && data?.code === 'RESTAURANT_UNAVAILABLE') {
      localStorage.removeItem('token');
      sessionStorage.setItem('loginNotice', data.message);
      window.location.assign('/chef/login');
    }
    return Promise.reject(error);
  }
);

export default api;
